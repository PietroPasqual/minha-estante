import { selecao } from "@/dados/esquema";
import {
  temporadaFixaDe,
  type Casamento,
  type ObraParaCasar,
  type OQueTocou,
} from "@/nucleo/casarComEstante";
import {
  resolverEpisodioDaObra,
  resolverObraPorEpisodio,
  temporadasEmOrdemDeBusca,
  temporadasParaCache,
} from "@/nucleo/casarPorCatalogo";
import { ehUuid } from "@/nucleo/ids";
import {
  TTL_CATALOGO_MS,
  TTL_TMDB_OBRAS_MS,
  type MidiaAliasLocal,
  type RepositorioDeAssistindo,
  type TmdbObraLocal,
} from "@/recursos/assistindo/repositorio";
import type { FonteDaDescoberta } from "@/recursos/descobrir/servico";
import type { Obra } from "@/recursos/estante/repositorio";

const TIPOS_COM_EPISODIO = new Set(["serie", "anime", "dorama"]);
const LOTE_MIDIAS = 50;
// Limita quantas temporadas e buscas de tmdbId novas são feitas por ciclo.
const MAX_TEMPORADAS_POR_CICLO = 6;
// Na busca sob demanda (HBO Max sem T:E), varre no máximo 2 temporadas novas
// (atual + próxima) — ou 3 quando a obra ainda está no ep. 0 — evitando
// disparar até 12 chamadas ao TMDB por episódio com título divergente/especial.
const MAX_TEMPORADAS_SOB_DEMANDA_HBO = 2;
const MAX_TEMPORADAS_SOB_DEMANDA_HBO_INICIO = 3;
const MAX_BUSCAS_TMDB_POR_CICLO = 4;
const TTL_TEMPORADA_VAZIA_MS = 24 * 60 * 60_000;

// Deduplicação em voo por `tmdbId:temporada` (evita chamadas paralelas entre
// pré-aquecimento e Estágio 2) e cache negativo para temporadas vazias/404.
const temporadasEmVoo = new Map<string, Promise<boolean>>();
const temporadasVazias = new Map<string, number>();

export function limparCacheDeTemporadasEmMemoria(): void {
  temporadasEmVoo.clear();
  temporadasVazias.clear();
}

export function podeBuscarEpisodioNoCatalogo(
  a: OQueTocou,
  base: Casamento<ObraParaCasar>
): boolean {
  if (base.situacao === "casou" && base.avanco.tipo === "sem-numero") {
    if (base.avanco.razao === "temporada-fixa" || base.avanco.razao === "sem-mapa") {
      return false;
    }
    if (a.episodio !== null) return false;
    const temTitulo = Boolean(a.tituloDoEpisodio && a.tituloDoEpisodio.trim());
    const temDuracao = a.duracaoMs !== null && a.duracaoMs !== undefined && a.duracaoMs > 0;
    return temTitulo || temDuracao;
  }
  if (base.situacao === "sem-nome") {
    if (!a.serie && a.temporada !== null && a.episodio !== null) return true;
    if (!a.serie && a.tituloDoEpisodio && a.tituloDoEpisodio.trim()) return true;
  }
  return false;
}

type LinhaDeMidiaAlias = {
  id?: unknown;
  titulo?: unknown;
  titulo_alt?: unknown;
  ids_externos?: unknown;
};

type EpisodioRemoto = {
  numero: number;
  nomePt: string;
  nomeEn: string | null;
  duracaoMin: number | null;
};

function extrairTmdbId(idsExternos: unknown): string | null {
  if (!idsExternos || typeof idsExternos !== "object") return null;
  const bruto = (idsExternos as Record<string, unknown>).tmdb;
  if (typeof bruto !== "string" && typeof bruto !== "number") return null;
  const limpo = String(bruto).trim();
  return /^\d{1,10}$/.test(limpo) ? limpo : null;
}

function extrairAliases(titulo: unknown, tituloAlt: unknown): string[] {
  const conjunto = new Set<string>();
  if (typeof titulo === "string" && titulo.trim()) conjunto.add(titulo.trim());
  if (Array.isArray(tituloAlt)) {
    for (const item of tituloAlt) {
      if (typeof item === "string" && item.trim()) conjunto.add(item.trim());
    }
  }
  return [...conjunto];
}

function podeTerTemporada(
  obra: Pick<ObraParaCasar, "temporada" | "volumes">,
  temporada: number
): boolean {
  const fixa = temporadaFixaDe(obra);
  if (fixa !== null && fixa !== temporada) return false;
  if (obra.volumes.length > 0) {
    const maior = Math.max(...obra.volumes.map((f) => f.v));
    if (maior < temporada) return false;
  }
  return true;
}

function lerEpisodiosDaResposta(data: unknown): EpisodioRemoto[] {
  if (!data || typeof data !== "object") return [];
  const lista = (data as { episodios?: unknown }).episodios;
  if (!Array.isArray(lista) || lista.length === 0) return [];
  const saida: EpisodioRemoto[] = [];
  for (const ep of lista as Record<string, unknown>[]) {
    const numero = Number(ep?.numero);
    // Suporta o contrato novo (`nomePt` + `nomeEn`) e degrada graciosamente
    // para o campo antigo `nome` caso a Edge Function ainda não tenha sido republicada.
    const nomePt =
      typeof ep?.nomePt === "string"
        ? ep.nomePt.trim()
        : typeof ep?.nome === "string"
          ? ep.nome.trim()
          : "";
    const nomeEn = typeof ep?.nomeEn === "string" && ep.nomeEn.trim() ? ep.nomeEn.trim() : null;
    const dur =
      ep?.duracaoMin === null || ep?.duracaoMin === undefined ? null : Number(ep.duracaoMin);
    if (!Number.isInteger(numero) || numero < 1 || (!nomePt && !nomeEn)) continue;
    saida.push({
      numero,
      nomePt: nomePt || nomeEn || "",
      nomeEn,
      duracaoMin: dur !== null && Number.isFinite(dur) && dur > 0 ? Math.round(dur) : null,
    });
  }
  return saida;
}

async function buscarESalvarTemporada(
  tmdbId: string,
  temporada: number,
  repo: RepositorioDeAssistindo,
  fonte: FonteDaDescoberta,
  momento: number
): Promise<boolean> {
  const chave = `${tmdbId}:${temporada}`;
  const vaziaEm = temporadasVazias.get(chave);
  if (vaziaEm !== undefined && momento - vaziaEm < TTL_TEMPORADA_VAZIA_MS) return false;
  if (await repo.temporadaFresca(tmdbId, temporada, momento)) return false;

  const pendente = temporadasEmVoo.get(chave);
  if (pendente) return pendente;

  const promessa = (async () => {
    const { data, error } = await fonte.invocar("buscar-tmdb", { tmdbId, temporada });
    if (error) return false;
    const episodios = lerEpisodiosDaResposta(data);
    if (episodios.length === 0) {
      temporadasVazias.set(chave, momento);
      return false;
    }
    temporadasVazias.delete(chave);
    await repo.salvarEpisodiosTemporada(tmdbId, temporada, episodios, momento);
    return true;
  })().finally(() => {
    temporadasEmVoo.delete(chave);
  });

  temporadasEmVoo.set(chave, promessa);
  return promessa;
}

// Resolve `tmdb_id` + aliases para obras sem `tmdb_id` em `midias` (animes do
// AniList ou obras adicionadas manualmente), gravando o resultado em
// `catalogo_tmdb_obras` (inclusive `null` quando não encontrado, evitando retry).
async function resolverTmdbObras(
  userId: string,
  candidatas: readonly Obra[],
  aliasesPorMidia: Map<string, MidiaAliasLocal>,
  tmdbObras: Map<string, TmdbObraLocal>,
  repo: RepositorioDeAssistindo,
  fonte: FonteDaDescoberta,
  momento: number,
  limiteBuscas: number
): Promise<boolean> {
  let buscas = 0;
  let alterou = false;
  const paraSalvar: { obraId: string; tmdbId: string | null; aliases: string[] }[] = [];

  for (const obra of candidatas) {
    if (!TIPOS_COM_EPISODIO.has(obra.tipo)) continue;
    const salvo = tmdbObras.get(obra.id);
    if (salvo && momento - salvo.atualizadoEm < TTL_TMDB_OBRAS_MS) continue;

    const daMidia = obra.midiaId ? aliasesPorMidia.get(obra.midiaId) : undefined;
    if (daMidia?.tmdbId) {
      const registro = {
        obraId: obra.id,
        tmdbId: daMidia.tmdbId,
        aliases: daMidia.aliases,
      };
      paraSalvar.push(registro);
      tmdbObras.set(obra.id, { ...registro, atualizadoEm: momento });
      alterou = true;
      continue;
    }

    if (buscas >= limiteBuscas) continue;
    if (!obra.name || obra.name.trim().length < 2) continue;
    buscas += 1;

    const { data, error } = await fonte.invocar("buscar-tmdb", {
      nome: obra.name.trim(),
      tipo: "serie",
    });
    if (error || !data || typeof data !== "object") continue;

    const resp = data as {
      semChave?: unknown;
      vazio?: unknown;
      id?: unknown;
      name?: unknown;
      original_name?: unknown;
    };
    if (resp.semChave) break;

    const tmdbId =
      !resp.vazio && (typeof resp.id === "string" || typeof resp.id === "number")
        ? /^\d{1,10}$/.test(String(resp.id).trim())
          ? String(resp.id).trim()
          : null
        : null;

    const aliases = new Set<string>(daMidia?.aliases ?? []);
    if (typeof resp.name === "string" && resp.name.trim()) aliases.add(resp.name.trim());
    if (typeof resp.original_name === "string" && resp.original_name.trim()) {
      aliases.add(resp.original_name.trim());
    }

    const registro = {
      obraId: obra.id,
      tmdbId,
      aliases: [...aliases],
    };
    paraSalvar.push(registro);
    tmdbObras.set(obra.id, { ...registro, atualizadoEm: momento });
    alterou = true;
  }

  if (paraSalvar.length > 0) {
    await repo.salvarTmdbObras(userId, paraSalvar, momento);
  }
  return alterou;
}

function tmdbIdDe(
  obra: Pick<Obra, "id" | "midiaId">,
  aliasesPorMidia: Map<string, MidiaAliasLocal>,
  tmdbObras: Map<string, TmdbObraLocal>
): string | null {
  const daObra = tmdbObras.get(obra.id)?.tmdbId;
  if (daObra) return daObra;
  return obra.midiaId ? (aliasesPorMidia.get(obra.midiaId)?.tmdbId ?? null) : null;
}

// Sincroniza títulos alternativos (titulo_alt) + tmdb_id das obras vinculadas,
// resolve tmdb_id sob demanda para animes/obras manuais em "lendo" e popula o
// índice local de episódios apenas para obras em "lendo" (série/anime/dorama).
export async function sincronizarCatalogoLocal(
  userId: string,
  obras: readonly Obra[],
  repo: RepositorioDeAssistindo,
  fonte: FonteDaDescoberta,
  agora: () => number = () => Date.now()
): Promise<{
  aliases: Map<string, MidiaAliasLocal>;
  tmdbObras: Map<string, TmdbObraLocal>;
  atualizouEpisodios: boolean;
}> {
  const momento = agora();
  const atuais = await repo.lerAliases();
  const tmdbObras = await repo.lerTmdbObras(userId);

  const midiasFaltando = [
    ...new Set(
      obras
        .map((o) => o.midiaId)
        .filter((id): id is string => {
          if (!id || !ehUuid(id)) return false;
          const cacheado = atuais.get(id);
          return !cacheado || momento - cacheado.atualizadoEm >= TTL_CATALOGO_MS;
        })
    ),
  ];

  for (let i = 0; i < midiasFaltando.length; i += LOTE_MIDIAS) {
    const fatia = midiasFaltando.slice(i, i + LOTE_MIDIAS);
    const { data, error } = await fonte.midias(fatia, selecao("midias", "aliases"));
    if (error || !Array.isArray(data)) continue;

    const novos: { midiaId: string; aliases: string[]; tmdbId: string | null }[] = [];
    for (const linha of data as LinhaDeMidiaAlias[]) {
      if (!ehUuid(linha?.id)) continue;
      const midiaId = linha.id as string;
      const aliases = extrairAliases(linha.titulo, linha.titulo_alt);
      const tmdbId = extrairTmdbId(linha.ids_externos);
      novos.push({ midiaId, aliases, tmdbId });
      atuais.set(midiaId, { midiaId, aliases, tmdbId, atualizadoEm: momento });
    }
    await repo.salvarAliases(novos, momento);
  }

  const lendo = obras.filter((o) => o.status === "lendo" && TIPOS_COM_EPISODIO.has(o.tipo));
  await resolverTmdbObras(
    userId,
    lendo,
    atuais,
    tmdbObras,
    repo,
    fonte,
    momento,
    MAX_BUSCAS_TMDB_POR_CICLO
  );

  let buscadas = 0;
  let atualizouEpisodios = false;
  const visitadas = new Set<string>();

  for (const obra of lendo) {
    if (buscadas >= MAX_TEMPORADAS_POR_CICLO) break;
    const tmdbId = tmdbIdDe(obra, atuais, tmdbObras);
    if (!tmdbId) continue;

    for (const temporada of temporadasParaCache(obra)) {
      if (buscadas >= MAX_TEMPORADAS_POR_CICLO) break;
      const chave = `${tmdbId}:${temporada}`;
      if (visitadas.has(chave)) continue;
      visitadas.add(chave);

      if (await repo.temporadaFresca(tmdbId, temporada, momento)) continue;
      buscadas += 1;
      if (await buscarESalvarTemporada(tmdbId, temporada, repo, fonte, momento)) {
        atualizouEpisodios = true;
      }
    }
  }

  return { aliases: atuais, tmdbObras, atualizouEpisodios };
}

// Estágio 2 (sob demanda): disparado apenas quando o Estágio 1 síncrono
// retornou `sem-numero` (HBO Max) ou `sem-nome` (Netflix / Crunchyroll).
export async function buscarCatalogoSobDemanda(
  userId: string,
  a: OQueTocou,
  obras: readonly Obra[],
  base: Casamento<ObraParaCasar>,
  repo: RepositorioDeAssistindo,
  fonte: FonteDaDescoberta,
  agora: () => number = () => Date.now()
): Promise<{
  aliases: Map<string, MidiaAliasLocal>;
  tmdbObras: Map<string, TmdbObraLocal>;
  atualizouEpisodios: boolean;
}> {
  const momento = agora();
  const aliases = await repo.lerAliases();
  const tmdbObras = await repo.lerTmdbObras(userId);
  let atualizouEpisodios = false;

  if (!podeBuscarEpisodioNoCatalogo(a, base)) {
    return { aliases, tmdbObras, atualizouEpisodios };
  }

  // HBO Max / app com série sem T:E: busca progressiva em janela curta.
  if (base.situacao === "casou" && base.avanco.tipo === "sem-numero") {
    const obra = obras.find((o) => o.id === base.obra.id);
    if (!obra) return { aliases, tmdbObras, atualizouEpisodios };
    await resolverTmdbObras(userId, [obra], aliases, tmdbObras, repo, fonte, momento, 1);
    const tmdbId = tmdbIdDe(obra, aliases, tmdbObras);
    if (!tmdbId) return { aliases, tmdbObras, atualizouEpisodios };

    const obraEnriquecida: ObraParaCasar = { ...base.obra, tmdbId };
    const limiteTemporadas =
      obra.chapter === 0 ? MAX_TEMPORADAS_SOB_DEMANDA_HBO_INICIO : MAX_TEMPORADAS_SOB_DEMANDA_HBO;
    let buscadas = 0;
    for (const temporada of temporadasEmOrdemDeBusca(obra)) {
      if (buscadas >= limiteTemporadas) break;
      if (!(await repo.temporadaFresca(tmdbId, temporada, momento))) {
        buscadas += 1;
        if (await buscarESalvarTemporada(tmdbId, temporada, repo, fonte, momento)) {
          atualizouEpisodios = true;
        }
      }
      const eps = await repo.lerEpisodiosCatalogo();
      const res = resolverEpisodioDaObra(a, obraEnriquecida, eps);
      if (res.situacao === "resolvido") break;
    }
    return { aliases, tmdbObras, atualizouEpisodios };
  }

  if (base.situacao !== "sem-nome") {
    return { aliases, tmdbObras, atualizouEpisodios };
  }

  // Netflix / app com T:E sem série: busca apenas `a.temporada` nas candidatas.
  if (!a.serie && a.temporada !== null && a.episodio !== null) {
    const grupos = [
      obras.filter(
        (o) =>
          o.status === "lendo" &&
          TIPOS_COM_EPISODIO.has(o.tipo) &&
          podeTerTemporada(o, a.temporada!)
      ),
      obras.filter(
        (o) =>
          (o.status === "comecar" || o.status === "em_pausa") &&
          TIPOS_COM_EPISODIO.has(o.tipo) &&
          podeTerTemporada(o, a.temporada!)
      ),
    ];

    let buscadas = 0;
    for (const grupo of grupos) {
      if (grupo.length === 0) continue;
      await resolverTmdbObras(
        userId,
        grupo,
        aliases,
        tmdbObras,
        repo,
        fonte,
        momento,
        MAX_BUSCAS_TMDB_POR_CICLO
      );
      for (const obra of grupo) {
        if (buscadas >= MAX_TEMPORADAS_POR_CICLO) break;
        const tmdbId = tmdbIdDe(obra, aliases, tmdbObras);
        if (!tmdbId) continue;
        if (await repo.temporadaFresca(tmdbId, a.temporada, momento)) continue;
        buscadas += 1;
        if (await buscarESalvarTemporada(tmdbId, a.temporada, repo, fonte, momento)) {
          atualizouEpisodios = true;
        }
      }
      const eps = await repo.lerEpisodiosCatalogo();
      const enriquecidas = grupo.map((o) => ({
        ...o,
        tmdbId: tmdbIdDe(o, aliases, tmdbObras),
      }));
      const res = resolverObraPorEpisodio(a, enriquecidas, eps);
      if (res.situacao !== "nao-encontrado") break;
    }
    return { aliases, tmdbObras, atualizouEpisodios };
  }

  // Crunchyroll / app só com título do episódio: busca temporada atual dos animes em "lendo".
  if (!a.serie && a.tituloDoEpisodio) {
    const animesLendo = obras.filter((o) => o.status === "lendo" && o.tipo === "anime");
    await resolverTmdbObras(
      userId,
      animesLendo,
      aliases,
      tmdbObras,
      repo,
      fonte,
      momento,
      MAX_BUSCAS_TMDB_POR_CICLO
    );
    let buscadas = 0;
    for (const obra of animesLendo) {
      if (buscadas >= MAX_TEMPORADAS_POR_CICLO) break;
      const tmdbId = tmdbIdDe(obra, aliases, tmdbObras);
      if (!tmdbId) continue;
      for (const temporada of temporadasParaCache(obra)) {
        if (buscadas >= MAX_TEMPORADAS_POR_CICLO) break;
        if (await repo.temporadaFresca(tmdbId, temporada, momento)) continue;
        buscadas += 1;
        if (await buscarESalvarTemporada(tmdbId, temporada, repo, fonte, momento)) {
          atualizouEpisodios = true;
        }
      }
    }
  }

  return { aliases, tmdbObras, atualizouEpisodios };
}
