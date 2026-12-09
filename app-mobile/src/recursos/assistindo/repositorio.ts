import * as Crypto from "expo-crypto";

import { banco as bancoPadrao } from "@/dados/banco";
import { STREAMINGS, type Streaming, type Tipo } from "@/nucleo/assistindo";
import type { VinculoDeStreaming } from "@/nucleo/casarComEstante";
import {
  chaveDoEpisodio,
  type EpisodioVisto,
  type ProgressoSalvo,
} from "@/nucleo/episodioAssistido";
import type { EpisodioCatalogo } from "@/nucleo/casarPorCatalogo";
import { normalizar } from "@/nucleo/tipos";
import type { BancoLocal } from "@/sync/fila";

export const TTL_PROGRESSO_MS = 48 * 3_600_000;
export const TTL_VISTOS_RESOLVIDOS_MS = 7 * 86_400_000;
export const TTL_CATALOGO_MS = 7 * 86_400_000;
export const TTL_TMDB_OBRAS_MS = 30 * 86_400_000;
const JANELA_DEDUP_VISTO_MS = 6 * 3_600_000;

export const ESQUEMA_DE_ASSISTINDO = [
  `create table if not exists assistindo_progresso (
     chave text primary key,
     assistido_ms integer not null,
     contado integer not null default 0,
     atualizado_em integer not null
   )`,
  `create table if not exists assistindo_vistos (
     id text primary key,
     user_id text not null,
     streaming text not null,
     tipo text,
     filme text,
     serie text,
     temporada integer,
     episodio integer,
     titulo_episodio text,
     id_no_streaming text,
     duracao_ms integer not null,
     assistido_ms integer not null,
     status text not null default 'pendente',
     obra_id_marcada text,
     criado_em integer not null
   )`,
  `create index if not exists assistindo_vistos_por_conta
     on assistindo_vistos (user_id, status, criado_em desc)`,
  `create table if not exists assistindo_vinculos (
     user_id text not null,
     streaming text not null,
     chave_remota text not null,
     obra_id text not null,
     temporada integer,
     episodio integer,
     atualizado_em integer not null,
     primary key (user_id, streaming, chave_remota)
   )`,
  `create table if not exists midias_aliases (
     midia_id text primary key,
     titulo_alt_json text not null,
     tmdb_id text,
     atualizado_em integer not null
   )`,
  `create table if not exists catalogo_tmdb_obras (
     obra_id text primary key,
     user_id text not null,
     tmdb_id text,
     aliases text not null default '[]',
     atualizado_em integer not null
   )`,
  `create index if not exists catalogo_tmdb_obras_por_conta
     on catalogo_tmdb_obras (user_id)`,
  `create table if not exists catalogo_episodios (
     tmdb_id text not null,
     temporada integer not null,
     episodio integer not null,
     nome_pt text not null,
     nome_pt_norm text not null,
     nome_en text,
     nome_en_norm text,
     duracao_min integer,
     atualizado_em integer not null,
     primary key (tmdb_id, temporada, episodio)
   )`,
  `create index if not exists catalogo_episodios_por_nome
     on catalogo_episodios (nome_pt_norm, temporada, episodio)`,
  `create table if not exists assistindo_preferencias (
     user_id text primary key,
     marcar_automatico integer not null default 1,
     atualizado_em integer not null
   )`,
];

export type MidiaAliasLocal = {
  midiaId: string;
  aliases: string[];
  tmdbId: string | null;
  atualizadoEm: number;
};

export type TmdbObraLocal = {
  obraId: string;
  tmdbId: string | null;
  aliases: string[];
  atualizadoEm: number;
  // O nome pesquisado no TMDB (null quando o id veio da mídia, ou em linha
  // gravada antes de a coluna existir). Um "não achei" só vale para o
  // mesmo nome: se a busca muda, pesquisa de novo.
  termo?: string | null;
};

export type StatusDoVisto = "pendente" | "marcado" | "dispensado";

export type VistoPersistido = EpisodioVisto & {
  id: string;
  status: StatusDoVisto;
  obraIdMarcada: string | null;
  criadoEm: number;
};

type LinhaDeProgresso = {
  chave: string;
  assistido_ms: number;
  contado: number;
  atualizado_em: number;
};

type LinhaDeVisto = {
  id: string;
  user_id: string;
  streaming: string;
  tipo: string | null;
  filme: string | null;
  serie: string | null;
  temporada: number | null;
  episodio: number | null;
  titulo_episodio: string | null;
  id_no_streaming: string | null;
  duracao_ms: number;
  assistido_ms: number;
  status: string;
  obra_id_marcada: string | null;
  criado_em: number;
};

type LinhaDeVinculo = {
  streaming: string;
  chave_remota: string;
  obra_id: string;
  temporada: number | null;
  episodio: number | null;
  atualizado_em: number;
};

const STREAMINGS_VALIDOS = new Set<string>(Object.values(STREAMINGS));

function streamingDe(valor: string): Streaming | null {
  return STREAMINGS_VALIDOS.has(valor) ? (valor as Streaming) : null;
}

function tipoDe(valor: string | null): Tipo | null {
  return valor === "episodio" || valor === "filme" ? valor : null;
}

function statusDeVisto(valor: string): StatusDoVisto {
  return valor === "marcado" || valor === "dispensado" ? valor : "pendente";
}

function paraVisto(l: LinhaDeVisto): VistoPersistido | null {
  const streaming = streamingDe(l.streaming);
  if (!streaming) return null;
  return {
    id: l.id,
    streaming,
    tipo: tipoDe(l.tipo),
    filme: l.filme ?? null,
    serie: l.serie ?? null,
    temporada: l.temporada ?? null,
    episodio: l.episodio ?? null,
    tituloDoEpisodio: l.titulo_episodio ?? null,
    idNoStreaming: l.id_no_streaming ?? null,
    duracaoMs: l.duracao_ms,
    assistidoMs: l.assistido_ms,
    contadoEm: l.criado_em,
    status: statusDeVisto(l.status),
    obraIdMarcada: l.obra_id_marcada ?? null,
    criadoEm: l.criado_em,
  };
}

export function criarRepositorioDeAssistindo(
  banco: BancoLocal,
  agora: () => number = () => Date.now(),
  novoId: () => string = () => Crypto.randomUUID()
) {
  async function preparar(): Promise<void> {
    // Migração segura de bancos locais antigos: catalogo_episodios é cache puro
    // de 7 dias (sem dados do usuário), então recriamos se ainda tiver o esquema
    // antigo sem `nome_pt`.
    const colsEpisodios = await banco.todas<{ name: string }>(
      "pragma table_info(catalogo_episodios)"
    );
    if (colsEpisodios.length > 0 && !colsEpisodios.some((c) => c.name === "nome_pt")) {
      await banco.executar("drop table if exists catalogo_episodios");
    }
    for (const sql of ESQUEMA_DE_ASSISTINDO) await banco.executar(sql);
    const colsVinculos = await banco.todas<{ name: string }>(
      "pragma table_info(assistindo_vinculos)"
    );
    if (colsVinculos.length > 0 && !colsVinculos.some((c) => c.name === "episodio")) {
      await banco.executar("alter table assistindo_vinculos add column episodio integer");
    }
    const colsTmdbObras = await banco.todas<{ name: string }>(
      "pragma table_info(catalogo_tmdb_obras)"
    );
    if (!colsTmdbObras.some((c) => c.name === "termo")) {
      await banco.executar("alter table catalogo_tmdb_obras add column termo text");
    }
    await limparAntigos();
  }

  async function limparAntigos(momento = agora()): Promise<void> {
    await banco.executar("delete from assistindo_progresso where atualizado_em < ?", [
      momento - TTL_PROGRESSO_MS,
    ]);
    await banco.executar(
      `delete from assistindo_vistos
       where status in ('marcado', 'dispensado') and criado_em < ?`,
      [momento - TTL_VISTOS_RESOLVIDOS_MS]
    );
  }

  async function lerProgressos(momento = agora()): Promise<Map<string, ProgressoSalvo>> {
    const linhas = await banco.todas<LinhaDeProgresso>(
      "select chave, assistido_ms, contado, atualizado_em from assistindo_progresso where atualizado_em >= ?",
      [momento - TTL_PROGRESSO_MS]
    );
    const mapa = new Map<string, ProgressoSalvo>();
    for (const l of linhas) {
      mapa.set(l.chave, { assistidoMs: l.assistido_ms, contado: l.contado === 1 });
    }
    return mapa;
  }

  async function salvarProgresso(
    chave: string,
    assistidoMs: number,
    contado: boolean,
    momento = agora()
  ): Promise<void> {
    await banco.executar(
      `insert into assistindo_progresso (chave, assistido_ms, contado, atualizado_em)
       values (?, ?, ?, ?)
       on conflict(chave) do update set
         assistido_ms = max(assistindo_progresso.assistido_ms, excluded.assistido_ms),
         contado = max(assistindo_progresso.contado, excluded.contado),
         atualizado_em = excluded.atualizado_em`,
      [chave, Math.round(assistidoMs), contado ? 1 : 0, momento]
    );
  }

  async function listarVistos(userId: string): Promise<VistoPersistido[]> {
    const linhas = await banco.todas<LinhaDeVisto>(
      `select id, user_id, streaming, tipo, filme, serie, temporada, episodio,
              titulo_episodio, id_no_streaming, duracao_ms, assistido_ms, status,
              obra_id_marcada, criado_em
       from assistindo_vistos
       where user_id = ? and status in ('pendente', 'marcado')
       order by criado_em desc`,
      [userId]
    );
    return linhas.map(paraVisto).filter((v): v is VistoPersistido => v !== null);
  }

  async function registrarVisto(
    userId: string,
    visto: EpisodioVisto,
    momento = agora()
  ): Promise<VistoPersistido> {
    const chaveAlvo = chaveDoEpisodio(visto);
    const existentes = await banco.todas<LinhaDeVisto>(
      `select id, user_id, streaming, tipo, filme, serie, temporada, episodio,
              titulo_episodio, id_no_streaming, duracao_ms, assistido_ms, status,
              obra_id_marcada, criado_em
       from assistindo_vistos
       where user_id = ? and streaming = ? and (status = 'pendente' or criado_em >= ?)
       order by criado_em desc`,
      [userId, visto.streaming, momento - JANELA_DEDUP_VISTO_MS]
    );
    for (const l of existentes) {
      const convertido = paraVisto(l);
      if (convertido && chaveAlvo !== null && chaveDoEpisodio(convertido) === chaveAlvo) {
        return convertido;
      }
    }

    const id = novoId();
    await banco.executar(
      `insert into assistindo_vistos
         (id, user_id, streaming, tipo, filme, serie, temporada, episodio,
          titulo_episodio, id_no_streaming, duracao_ms, assistido_ms, status,
          obra_id_marcada, criado_em)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pendente', null, ?)`,
      [
        id,
        userId,
        visto.streaming,
        visto.tipo,
        visto.filme,
        visto.serie,
        visto.temporada,
        visto.episodio,
        visto.tituloDoEpisodio,
        visto.idNoStreaming,
        Math.round(visto.duracaoMs),
        Math.round(visto.assistidoMs),
        momento,
      ]
    );
    if (chaveAlvo) {
      await salvarProgresso(chaveAlvo, visto.assistidoMs, true, momento);
    }
    return {
      ...visto,
      id,
      contadoEm: momento,
      status: "pendente",
      obraIdMarcada: null,
      criadoEm: momento,
    };
  }

  async function marcarVisto(userId: string, id: string, obraId: string): Promise<void> {
    await banco.executar(
      `update assistindo_vistos
       set status = 'marcado', obra_id_marcada = ?
       where user_id = ? and id = ?`,
      [obraId, userId, id]
    );
  }

  async function reabrirVisto(userId: string, id: string): Promise<void> {
    await banco.executar(
      `update assistindo_vistos
       set status = 'pendente', obra_id_marcada = null
       where user_id = ? and id = ?`,
      [userId, id]
    );
  }

  async function dispensarVisto(userId: string, id: string): Promise<void> {
    await banco.executar(
      `update assistindo_vistos
       set status = 'dispensado'
       where user_id = ? and id = ?`,
      [userId, id]
    );
  }

  // Tirar da lista não mexe na estante: o episódio marcado continua
  // marcado lá. É o mesmo status do "Dispensar" — some da tela e a faxina
  // apaga a linha depois de TTL_VISTOS_RESOLVIDOS_MS.
  async function dispensarVistos(userId: string, ids: readonly string[]): Promise<void> {
    if (ids.length === 0) return;
    await banco.executar(
      `update assistindo_vistos
       set status = 'dispensado'
       where user_id = ? and id in (${ids.map(() => "?").join(", ")})`,
      [userId, ...ids]
    );
  }

  async function dispensarMarcados(userId: string): Promise<void> {
    await banco.executar(
      `update assistindo_vistos
       set status = 'dispensado'
       where user_id = ? and status = 'marcado'`,
      [userId]
    );
  }

  async function listarVinculos(userId: string): Promise<VinculoDeStreaming[]> {
    const linhas = await banco.todas<LinhaDeVinculo>(
      `select streaming, chave_remota, obra_id, temporada, episodio, atualizado_em
       from assistindo_vinculos
       where user_id = ?
       order by atualizado_em desc`,
      [userId]
    );
    const saida: VinculoDeStreaming[] = [];
    for (const l of linhas) {
      const streaming = streamingDe(l.streaming);
      if (!streaming) continue;
      saida.push({
        streaming,
        chaveRemota: l.chave_remota,
        obraId: l.obra_id,
        temporada: l.temporada ?? null,
        episodio: l.episodio ?? null,
        atualizadoEm: l.atualizado_em,
      });
    }
    return saida;
  }

  async function salvarVinculo(
    userId: string,
    vinculo: {
      streaming: Streaming;
      chaveRemota: string;
      obraId: string;
      temporada: number | null;
      episodio?: number | null;
    },
    momento = agora()
  ): Promise<VinculoDeStreaming> {
    const episodio = vinculo.episodio ?? null;
    await banco.executar(
      `insert into assistindo_vinculos
         (user_id, streaming, chave_remota, obra_id, temporada, episodio, atualizado_em)
       values (?, ?, ?, ?, ?, ?, ?)
       on conflict(user_id, streaming, chave_remota) do update set
         obra_id = excluded.obra_id,
         temporada = excluded.temporada,
         episodio = excluded.episodio,
         atualizado_em = excluded.atualizado_em`,
      [
        userId,
        vinculo.streaming,
        vinculo.chaveRemota,
        vinculo.obraId,
        vinculo.temporada,
        episodio,
        momento,
      ]
    );
    return { ...vinculo, episodio, atualizadoEm: momento };
  }

  async function lerAliases(): Promise<Map<string, MidiaAliasLocal>> {
    const linhas = await banco.todas<{
      midia_id: string;
      titulo_alt_json: string;
      tmdb_id: string | null;
      atualizado_em: number;
    }>("select midia_id, titulo_alt_json, tmdb_id, atualizado_em from midias_aliases");
    const mapa = new Map<string, MidiaAliasLocal>();
    for (const l of linhas) {
      let aliases: string[] = [];
      try {
        const bruto: unknown = JSON.parse(l.titulo_alt_json);
        if (Array.isArray(bruto)) {
          aliases = bruto.filter((x): x is string => typeof x === "string" && x.trim() !== "");
        }
      } catch {
        aliases = [];
      }
      mapa.set(l.midia_id, {
        midiaId: l.midia_id,
        aliases,
        tmdbId: l.tmdb_id ?? null,
        atualizadoEm: l.atualizado_em,
      });
    }
    return mapa;
  }

  async function salvarAliases(
    itens: readonly { midiaId: string; aliases: readonly string[]; tmdbId: string | null }[],
    momento = agora()
  ): Promise<void> {
    if (itens.length === 0) return;
    await banco.transacao(async () => {
      for (const item of itens) {
        await banco.executar(
          `insert into midias_aliases (midia_id, titulo_alt_json, tmdb_id, atualizado_em)
           values (?, ?, ?, ?)
           on conflict(midia_id) do update set
             titulo_alt_json = excluded.titulo_alt_json,
             tmdb_id = excluded.tmdb_id,
             atualizado_em = excluded.atualizado_em`,
          [item.midiaId, JSON.stringify(item.aliases), item.tmdbId, momento]
        );
      }
    });
  }

  async function lerTmdbObras(userId: string): Promise<Map<string, TmdbObraLocal>> {
    const linhas = await banco.todas<{
      obra_id: string;
      tmdb_id: string | null;
      aliases: string;
      atualizado_em: number;
      termo: string | null;
    }>(
      `select obra_id, tmdb_id, aliases, atualizado_em, termo
       from catalogo_tmdb_obras
       where user_id = ?`,
      [userId]
    );
    const mapa = new Map<string, TmdbObraLocal>();
    for (const l of linhas) {
      let aliases: string[] = [];
      try {
        const bruto: unknown = JSON.parse(l.aliases);
        if (Array.isArray(bruto)) {
          aliases = bruto.filter((x): x is string => typeof x === "string" && x.trim() !== "");
        }
      } catch {
        aliases = [];
      }
      mapa.set(l.obra_id, {
        obraId: l.obra_id,
        tmdbId: l.tmdb_id ?? null,
        aliases,
        atualizadoEm: l.atualizado_em,
        termo: l.termo ?? null,
      });
    }
    return mapa;
  }

  async function salvarTmdbObras(
    userId: string,
    itens: readonly {
      obraId: string;
      tmdbId: string | null;
      aliases: readonly string[];
      termo?: string | null;
    }[],
    momento = agora()
  ): Promise<void> {
    if (itens.length === 0) return;
    await banco.transacao(async () => {
      for (const item of itens) {
        await banco.executar(
          `insert into catalogo_tmdb_obras (obra_id, user_id, tmdb_id, aliases, atualizado_em, termo)
           values (?, ?, ?, ?, ?, ?)
           on conflict(obra_id) do update set
             user_id = excluded.user_id,
             tmdb_id = excluded.tmdb_id,
             aliases = excluded.aliases,
             atualizado_em = excluded.atualizado_em,
             termo = excluded.termo`,
          [
            item.obraId,
            userId,
            item.tmdbId,
            JSON.stringify(item.aliases),
            momento,
            item.termo ?? null,
          ]
        );
      }
    });
  }

  type LinhaDeEpisodio = {
    tmdb_id: string;
    temporada: number;
    episodio: number;
    nome_pt: string;
    nome_pt_norm: string;
    nome_en: string | null;
    nome_en_norm: string | null;
    duracao_min: number | null;
  };

  const COLUNAS_DE_EPISODIO = `select tmdb_id, temporada, episodio, nome_pt, nome_pt_norm, nome_en, nome_en_norm, duracao_min
       from catalogo_episodios`;

  async function lerEpisodiosCatalogo(): Promise<EpisodioCatalogo[]> {
    return paraEpisodios(await banco.todas<LinhaDeEpisodio>(COLUNAS_DE_EPISODIO));
  }

  // Só as séries que interessam ao laço sob demanda: ler a tabela inteira a
  // cada temporada baixada custava O(cache) por iteração.
  async function lerEpisodiosPorTmdb(tmdbIds: readonly string[]): Promise<EpisodioCatalogo[]> {
    const ids = [...new Set(tmdbIds.filter(Boolean))];
    if (ids.length === 0) return [];
    const marcas = ids.map(() => "?").join(", ");
    return paraEpisodios(
      await banco.todas<LinhaDeEpisodio>(`${COLUNAS_DE_EPISODIO} where tmdb_id in (${marcas})`, ids)
    );
  }

  function paraEpisodios(linhas: readonly LinhaDeEpisodio[]): EpisodioCatalogo[] {
    return linhas.map((l) => ({
      tmdbId: l.tmdb_id,
      temporada: l.temporada,
      episodio: l.episodio,
      nomePt: l.nome_pt,
      nomePtNorm: l.nome_pt_norm,
      nomeEn: l.nome_en ?? null,
      nomeEnNorm: l.nome_en_norm ?? null,
      duracaoMin: l.duracao_min ?? null,
    }));
  }

  async function temporadaFresca(
    tmdbId: string,
    temporada: number,
    momento = agora()
  ): Promise<boolean> {
    const linha = await banco.primeira<{ ultimo: number | null }>(
      `select max(atualizado_em) as ultimo
       from catalogo_episodios
       where tmdb_id = ? and temporada = ?`,
      [tmdbId, temporada]
    );
    return (
      linha?.ultimo !== null &&
      linha?.ultimo !== undefined &&
      momento - linha.ultimo < TTL_CATALOGO_MS
    );
  }

  async function salvarEpisodiosTemporada(
    tmdbId: string,
    temporada: number,
    episodios: readonly {
      numero: number;
      nomePt: string;
      nomeEn?: string | null;
      duracaoMin: number | null;
    }[],
    momento = agora()
  ): Promise<void> {
    await banco.transacao(async () => {
      for (const ep of episodios) {
        const nomePtNorm = normalizar(ep.nomePt);
        const nomeEn = ep.nomeEn && ep.nomeEn.trim() ? ep.nomeEn.trim() : null;
        const nomeEnNorm = nomeEn ? normalizar(nomeEn) || null : null;
        if (!nomePtNorm && !nomeEnNorm) continue;
        await banco.executar(
          `insert into catalogo_episodios
             (tmdb_id, temporada, episodio, nome_pt, nome_pt_norm, nome_en, nome_en_norm, duracao_min, atualizado_em)
           values (?, ?, ?, ?, ?, ?, ?, ?, ?)
           on conflict(tmdb_id, temporada, episodio) do update set
             nome_pt = excluded.nome_pt,
             nome_pt_norm = excluded.nome_pt_norm,
             nome_en = excluded.nome_en,
             nome_en_norm = excluded.nome_en_norm,
             duracao_min = excluded.duracao_min,
             atualizado_em = excluded.atualizado_em`,
          [
            tmdbId,
            temporada,
            ep.numero,
            ep.nomePt,
            nomePtNorm,
            nomeEn,
            nomeEnNorm,
            ep.duracaoMin,
            momento,
          ]
        );
      }
    });
  }

  async function lerMarcarAutomatico(userId: string): Promise<boolean> {
    const linha = await banco.primeira<{ marcar_automatico: number }>(
      `select marcar_automatico
       from assistindo_preferencias
       where user_id = ?`,
      [userId]
    );
    return linha ? linha.marcar_automatico === 1 : true;
  }

  async function salvarMarcarAutomatico(
    userId: string,
    ativado: boolean,
    momento = agora()
  ): Promise<void> {
    await banco.executar(
      `insert into assistindo_preferencias (user_id, marcar_automatico, atualizado_em)
       values (?, ?, ?)
       on conflict(user_id) do update set
         marcar_automatico = excluded.marcar_automatico,
         atualizado_em = excluded.atualizado_em`,
      [userId, ativado ? 1 : 0, momento]
    );
  }

  return {
    preparar,
    limparAntigos,
    lerProgressos,
    salvarProgresso,
    listarVistos,
    registrarVisto,
    marcarVisto,
    reabrirVisto,
    dispensarVisto,
    dispensarVistos,
    dispensarMarcados,
    listarVinculos,
    salvarVinculo,
    lerAliases,
    salvarAliases,
    lerTmdbObras,
    salvarTmdbObras,
    lerEpisodiosCatalogo,
    lerEpisodiosPorTmdb,
    temporadaFresca,
    salvarEpisodiosTemporada,
    lerMarcarAutomatico,
    salvarMarcarAutomatico,
  };
}

export type RepositorioDeAssistindo = ReturnType<typeof criarRepositorioDeAssistindo>;

let preparado: Promise<RepositorioDeAssistindo> | null = null;

export async function obterRepositorioDeAssistindo(): Promise<RepositorioDeAssistindo> {
  if (!preparado) {
    const repo = criarRepositorioDeAssistindo(bancoPadrao);
    preparado = repo
      .preparar()
      .then(() => repo)
      .catch((erro: unknown) => {
        preparado = null;
        throw erro;
      });
  }
  return preparado;
}

export function esquecerRepositorioDeAssistindo(): void {
  preparado = null;
}
