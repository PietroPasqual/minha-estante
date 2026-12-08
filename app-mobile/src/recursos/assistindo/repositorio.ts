import * as Crypto from "expo-crypto";

import { banco as bancoPadrao } from "@/dados/banco";
import { STREAMINGS, type Streaming, type Tipo } from "@/nucleo/assistindo";
import type { VinculoDeStreaming } from "@/nucleo/casarComEstante";
import {
  chaveDoEpisodio,
  type EpisodioVisto,
  type ProgressoSalvo,
} from "@/nucleo/episodioAssistido";
import type { BancoLocal } from "@/sync/fila";

export const TTL_PROGRESSO_MS = 48 * 3_600_000;
export const TTL_VISTOS_RESOLVIDOS_MS = 7 * 86_400_000;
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
     atualizado_em integer not null,
     primary key (user_id, streaming, chave_remota)
   )`,
];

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
    for (const sql of ESQUEMA_DE_ASSISTINDO) await banco.executar(sql);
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

  async function listarVinculos(userId: string): Promise<VinculoDeStreaming[]> {
    const linhas = await banco.todas<LinhaDeVinculo>(
      `select streaming, chave_remota, obra_id, temporada, atualizado_em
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
    },
    momento = agora()
  ): Promise<VinculoDeStreaming> {
    await banco.executar(
      `insert into assistindo_vinculos
         (user_id, streaming, chave_remota, obra_id, temporada, atualizado_em)
       values (?, ?, ?, ?, ?, ?)
       on conflict(user_id, streaming, chave_remota) do update set
         obra_id = excluded.obra_id,
         temporada = excluded.temporada,
         atualizado_em = excluded.atualizado_em`,
      [userId, vinculo.streaming, vinculo.chaveRemota, vinculo.obraId, vinculo.temporada, momento]
    );
    return { ...vinculo, atualizadoEm: momento };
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
    listarVinculos,
    salvarVinculo,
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
