import { selecao } from "@/dados/esquema";
import {
  temporadaFixaDe,
  type Casamento,
  type ObraParaCasar,
  type OQueTocou,
} from "@/nucleo/casarComEstante";
import {
  filtrarCandidatosExternos,
  resolverCrunchyroll,
  resolverEpisodioDaObra,
  resolverObraPorEpisodio,
  temporadasEmOrdemDeBusca,
  nomeBaseDaSerie,
  temporadasParaCache,
  type CandidatoExterno,
  type CandidatoGlobal,
  type TipoDeSerieGlobal,
} from "@/nucleo/casarPorCatalogo";
import { ehUuid } from "@/nucleo/ids";
import { normalizar } from "@/nucleo/tipos";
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
const TTL_TMDB_SEM_ID_MS = 24 * 60 * 60_000;
const TTL_TEMPORADA_VAZIA_MS = 24 * 60 * 60_000;
// Camada 3: no máximo 3 temporadas confirmadas no TMDB a partir do Trakt.
const MAX_CONFIRMACOES_TRAKT = 3;

// Deduplicação em voo por `tmdbId:temporada` (evita chamadas paralelas entre
// pré-aquecimento e Estágio 2) e cache negativo para temporadas vazias/404.
const temporadasEmVoo = new Map<string, Promise<"salvou" | "nada" | "erro">>();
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
    // Crunchyroll com "Episódio 11" e nada mais: só o número.
    if (!a.serie && a.temporada === null && a.episodio !== null) return true;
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

type ResultadoDaTemporada = "salvou" | "nada" | "erro";

async function buscarESalvarTemporada(
  tmdbId: string,
  temporada: number,
  repo: RepositorioDeAssistindo,
  fonte: FonteDaDescoberta,
  momento: number
): Promise<ResultadoDaTemporada> {
  const chave = `${tmdbId}:${temporada}`;
  const vaziaEm = temporadasVazias.get(chave);
  if (vaziaEm !== undefined && momento - vaziaEm < TTL_TEMPORADA_VAZIA_MS) return "nada";
  if (await repo.temporadaFresca(tmdbId, temporada, momento)) return "nada";

  const pendente = temporadasEmVoo.get(chave);
  if (pendente) return pendente;

  const promessa = (async (): Promise<ResultadoDaTemporada> => {
    const { data, error } = await fonte.invocar("buscar-tmdb", { tmdbId, temporada });
    if (error) return "erro";
    const episodios = lerEpisodiosDaResposta(data);
    if (episodios.length === 0) {
      temporadasVazias.set(chave, momento);
      return "nada";
    }
    temporadasVazias.delete(chave);
    await repo.salvarEpisodiosTemporada(tmdbId, temporada, episodios, momento);
    return "salvou";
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
  const paraSalvar: {
    obraId: string;
    tmdbId: string | null;
    aliases: string[];
    termo?: string;
  }[] = [];

  for (const obra of candidatas) {
    if (!TIPOS_COM_EPISODIO.has(obra.tipo)) continue;
    const salvo = tmdbObras.get(obra.id);
    const termo = obra.name ? nomeBaseDaSerie(obra.name) : "";
    // Quem ficou sem id tenta de novo em um dia, e não em 30 (o TMDB ganha
    // séries novas) — e na hora, se o nome pesquisado mudou: o "não achei"
    // de "Frieren: Beyond Journey’s End Season 2" não vale para "Frieren:
    // Beyond Journey’s End" (medido em dez/2026, o app novo herdava o
    // "não achei" do antigo).
    const validade = salvo?.tmdbId ? TTL_TMDB_OBRAS_MS : TTL_TMDB_SEM_ID_MS;
    const mesmaBusca = Boolean(salvo?.tmdbId) || salvo?.termo === termo;
    if (salvo && mesmaBusca && momento - salvo.atualizadoEm < validade) continue;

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

    const { data, error } = await fonte.invocar("buscar-tmdb", { nome: termo, tipo: "serie" });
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
      termo,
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
// resolve tmdb_id sob demanda para animes/obras manuais em "lendo" e "em pausa"
// e popula o índice local de episódios dessas obras (série/anime/dorama).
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

  // "Lendo" primeiro e depois "Em pausa": quem volta a uma série pausada (o
  // Frieren T2, dez/2026) precisa do catálogo dela tanto quanto da que está
  // vendo — sem ele o título do episódio não bate em nada. Os limites por
  // ciclo continuam valendo: as pausadas entram nos ciclos seguintes.
  const lendo = obras.filter((o) => o.status === "lendo" && TIPOS_COM_EPISODIO.has(o.tipo));
  const emPausa = obras.filter((o) => o.status === "em_pausa" && TIPOS_COM_EPISODIO.has(o.tipo));
  const acompanhadas = [...lendo, ...emPausa];
  await resolverTmdbObras(
    userId,
    acompanhadas,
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

  for (const obra of acompanhadas) {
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
      if ((await buscarESalvarTemporada(tmdbId, temporada, repo, fonte, momento)) === "salvou") {
        atualizouEpisodios = true;
      }
    }
  }

  return { aliases: atuais, tmdbObras, atualizouEpisodios };
}

// ---------- Camadas 2 e 3: busca reversa global ----------
// O contrato das Edge Functions é lido aqui, com a mesma tolerância do
// `lerEpisodiosDaResposta`: campo que falta ou vem torto descarta a linha.

const TIPOS_GLOBAIS = new Set<TipoDeSerieGlobal>(["serie", "anime", "dorama"]);

function texto(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v.trim() : null;
}

function inteiroPositivo(v: unknown): number | null {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN;
  return Number.isInteger(n) && n >= 1 ? n : null;
}

function idDoTmdb(v: unknown): string | null {
  if (typeof v !== "string" && typeof v !== "number") return null;
  const limpo = String(v).trim();
  return /^\d{1,10}$/.test(limpo) ? limpo : null;
}

function tipoGlobal(v: unknown): TipoDeSerieGlobal {
  return TIPOS_GLOBAIS.has(v as TipoDeSerieGlobal) ? (v as TipoDeSerieGlobal) : "serie";
}

export function lerCandidatosGlobais(data: unknown): CandidatoGlobal[] {
  if (!data || typeof data !== "object") return [];
  const lista = (data as { candidatos?: unknown }).candidatos;
  if (!Array.isArray(lista)) return [];
  const saida: CandidatoGlobal[] = [];
  for (const c of lista as Record<string, unknown>[]) {
    const tmdbId = idDoTmdb(c?.tmdbId);
    const serieNomePt = texto(c?.serieNomePt);
    const temporada = inteiroPositivo(c?.temporada);
    const episodio = inteiroPositivo(c?.episodio);
    const nomePt = texto(c?.nomePt);
    if (!tmdbId || !serieNomePt || !temporada || !episodio || !nomePt) continue;
    saida.push({
      tmdbId,
      serieNomePt,
      serieNomeEn: texto(c.serieNomeEn),
      serieTipo: tipoGlobal(c.serieTipo),
      temporada,
      episodio,
      nomePt,
      nomeEn: texto(c.nomeEn),
      duracaoMin: inteiroPositivo(c.duracaoMin),
      ...(typeof c.semelhanca === "number" && Number.isFinite(c.semelhanca)
        ? { semelhanca: Math.max(0, Math.min(1, c.semelhanca)) }
        : {}),
    });
  }
  return saida;
}

export function lerCandidatosExternos(data: unknown): CandidatoExterno[] {
  if (!data || typeof data !== "object") return [];
  const lista = (data as { candidatos?: unknown }).candidatos;
  if (!Array.isArray(lista)) return [];
  const saida: CandidatoExterno[] = [];
  for (const c of lista as Record<string, unknown>[]) {
    const tmdbId = idDoTmdb(c?.tmdbId);
    const season = inteiroPositivo(c?.season);
    const number = inteiroPositivo(c?.number);
    if (!tmdbId || !season || !number) continue;
    saida.push({
      tmdbId,
      showTitle: texto(c.showTitle),
      showYear: inteiroPositivo(c.showYear),
      season,
      number,
      episodeTitle: texto(c.episodeTitle),
      runtime: inteiroPositivo(c.runtime),
    });
  }
  return saida;
}

function lerSerieDaResposta(
  data: unknown
): { nomePt: string; nomeEn: string | null; tipo: TipoDeSerieGlobal } | null {
  if (!data || typeof data !== "object") return null;
  const serie = (data as { serie?: unknown }).serie;
  if (!serie || typeof serie !== "object") return null;
  const s = serie as Record<string, unknown>;
  const nomePt = texto(s.nomePt);
  return nomePt ? { nomePt, nomeEn: texto(s.nomeEn), tipo: tipoGlobal(s.tipo) } : null;
}

export type ResultadoGlobal = { candidatos: CandidatoGlobal[]; falhou: boolean };

// Camada 2 (`midias_episodios` pela `buscar-tmdb`, modo `reversa`) e, se ela
// não conhece o episódio, Camada 3 (Trakt `/search/episode`), com cada série
// sugerida pelo Trakt CONFIRMADA na temporada oficial do TMDB — o que, de
// quebra, grava a temporada no índice global para todo mundo.
export async function buscarCandidatosGlobais(
  a: OQueTocou,
  fonte: FonteDaDescoberta
): Promise<ResultadoGlobal> {
  const titulo = a.tituloDoEpisodio?.trim() ?? "";
  const alvo = normalizar(titulo);
  if (alvo.length < 2) return { candidatos: [], falhou: false };

  const duracaoMin =
    a.duracaoMs !== null && a.duracaoMs !== undefined && a.duracaoMs > 0
      ? Math.round(a.duracaoMs / 60_000)
      : null;
  const filtros: Record<string, unknown> = {};
  if (a.temporada !== null) filtros.temporada = a.temporada;
  if (a.episodio !== null) filtros.episodio = a.episodio;

  const reversa = await fonte.invocar("buscar-tmdb", {
    modo: "reversa",
    titulo,
    ...filtros,
    ...(duracaoMin !== null ? { duracaoMin } : {}),
  });
  if (reversa.error) return { candidatos: [], falhou: true };
  const doIndice = lerCandidatosGlobais(reversa.data);
  // Título exato no índice: pronto. Só PARECIDO (busca aproximada): fica
  // de reserva, e o Trakt ainda pode achar o exato — a decisão
  // (avaliarCandidatosGlobais) prefere o exato quando há os dois.
  if (doIndice.some((c) => c.semelhanca === undefined)) {
    return { candidatos: doIndice, falhou: false };
  }
  const aproximados = doIndice;
  if ((reversa.data as { semChave?: unknown } | null)?.semChave) {
    return { candidatos: aproximados, falhou: false };
  }

  const trakt = await fonte.invocar("buscar-trakt", { modo: "episodio", titulo, ...filtros });
  if (trakt.error) {
    return aproximados.length > 0
      ? { candidatos: aproximados, falhou: false }
      : { candidatos: [], falhou: true };
  }
  const externos = filtrarCandidatosExternos(a, lerCandidatosExternos(trakt.data));

  const paraConfirmar = [
    ...new Map(externos.map((c) => [`${c.tmdbId}:${c.season}`, c])).values(),
  ].slice(0, MAX_CONFIRMACOES_TRAKT);

  const confirmados: CandidatoGlobal[] = [];
  let falhou = false;
  for (const externo of paraConfirmar) {
    const { data, error } = await fonte.invocar("buscar-tmdb", {
      tmdbId: externo.tmdbId,
      temporada: externo.season,
    });
    if (error) {
      falhou = true;
      continue;
    }
    const serie = lerSerieDaResposta(data);
    const serieNomePt = serie?.nomePt ?? externo.showTitle;
    if (!serieNomePt) continue;
    for (const ep of lerEpisodiosDaResposta(data)) {
      if (normalizar(ep.nomePt) !== alvo && normalizar(ep.nomeEn) !== alvo) continue;
      if (a.episodio !== null && ep.numero !== a.episodio) continue;
      confirmados.push({
        tmdbId: externo.tmdbId,
        serieNomePt,
        serieNomeEn: serie?.nomeEn ?? externo.showTitle,
        serieTipo: serie?.tipo ?? "serie",
        temporada: externo.season,
        episodio: ep.numero,
        nomePt: ep.nomePt,
        nomeEn: ep.nomeEn,
        duracaoMin: ep.duracaoMin,
      });
    }
  }
  const todos = [...confirmados, ...aproximados];
  return { candidatos: todos, falhou: falhou && todos.length === 0 };
}

export type ResultadoSobDemanda = {
  aliases: Map<string, MidiaAliasLocal>;
  tmdbObras: Map<string, TmdbObraLocal>;
  atualizouEpisodios: boolean;
  // Camadas 2/3: só quando a estante não resolveu um episódio sem série.
  candidatosGlobais: CandidatoGlobal[] | null;
  // Alguma consulta caiu por rede: quem chamou pode tentar de novo depois.
  falhou: boolean;
};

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
): Promise<ResultadoSobDemanda> {
  const momento = agora();
  const aliases = await repo.lerAliases();
  const tmdbObras = await repo.lerTmdbObras(userId);
  let atualizouEpisodios = false;
  let falhou = false;
  const resultado = (candidatosGlobais: CandidatoGlobal[] | null = null): ResultadoSobDemanda => ({
    aliases,
    tmdbObras,
    atualizouEpisodios,
    candidatosGlobais,
    falhou,
  });
  const baixar = async (tmdbId: string, temporada: number) => {
    const r = await buscarESalvarTemporada(tmdbId, temporada, repo, fonte, momento);
    if (r === "salvou") atualizouEpisodios = true;
    if (r === "erro") falhou = true;
  };
  const enriquecer = (lista: readonly Obra[]) =>
    lista.map((o) => ({ ...o, tmdbId: tmdbIdDe(o, aliases, tmdbObras) }));
  const idsDe = (lista: readonly { tmdbId: string | null }[]) =>
    lista.map((o) => o.tmdbId).filter((id): id is string => Boolean(id));

  if (!podeBuscarEpisodioNoCatalogo(a, base)) return resultado();

  // HBO Max / app com série sem T:E: busca progressiva em janela curta.
  if (base.situacao === "casou" && base.avanco.tipo === "sem-numero") {
    const obra = obras.find((o) => o.id === base.obra.id);
    if (!obra) return resultado();
    await resolverTmdbObras(userId, [obra], aliases, tmdbObras, repo, fonte, momento, 1);
    const tmdbId = tmdbIdDe(obra, aliases, tmdbObras);
    if (!tmdbId) return resultado();

    const obraEnriquecida: ObraParaCasar = { ...base.obra, tmdbId };
    const limiteTemporadas =
      obra.chapter === 0 ? MAX_TEMPORADAS_SOB_DEMANDA_HBO_INICIO : MAX_TEMPORADAS_SOB_DEMANDA_HBO;
    let buscadas = 0;
    for (const temporada of temporadasEmOrdemDeBusca(obra)) {
      if (buscadas >= limiteTemporadas) break;
      if (!(await repo.temporadaFresca(tmdbId, temporada, momento))) {
        buscadas += 1;
        await baixar(tmdbId, temporada);
      }
      const eps = await repo.lerEpisodiosPorTmdb([tmdbId]);
      const res = resolverEpisodioDaObra(a, obraEnriquecida, eps);
      if (res.situacao === "resolvido") break;
    }
    return resultado();
  }

  if (base.situacao !== "sem-nome") return resultado();

  let resolveuNaEstante = false;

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
        await baixar(tmdbId, a.temporada);
      }
      const enriquecidas = enriquecer(grupo);
      const eps = await repo.lerEpisodiosPorTmdb(idsDe(enriquecidas));
      const res = resolverObraPorEpisodio(a, enriquecidas, eps);
      if (res.situacao !== "nao-encontrado") {
        resolveuNaEstante = true;
        break;
      }
    }
  } else if (!a.serie && (a.tituloDoEpisodio || a.episodio !== null)) {
    // Crunchyroll / app só com título do episódio: temporada atual dos animes
    // em "lendo"; se eles não resolverem, os da fila e os em pausa.
    const grupos = [
      obras.filter((o) => o.status === "lendo" && o.tipo === "anime"),
      obras.filter(
        (o) => (o.status === "comecar" || o.status === "em_pausa") && o.tipo === "anime"
      ),
    ];
    const vistos: Obra[] = [];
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
        for (const temporada of temporadasParaCache(obra)) {
          if (buscadas >= MAX_TEMPORADAS_POR_CICLO) break;
          if (await repo.temporadaFresca(tmdbId, temporada, momento)) continue;
          buscadas += 1;
          await baixar(tmdbId, temporada);
        }
      }
      vistos.push(...grupo);
      const enriquecidas = enriquecer(vistos);
      const eps = await repo.lerEpisodiosPorTmdb(idsDe(enriquecidas));
      if (resolverCrunchyroll(a, enriquecidas, eps).situacao !== "nao-encontrado") {
        resolveuNaEstante = true;
        break;
      }
    }
  }

  if (resolveuNaEstante) return resultado();

  // A estante não conhece o episódio: Camadas 2 e 3.
  const global = await buscarCandidatosGlobais(a, fonte);
  if (global.falhou) falhou = true;
  return resultado(global.candidatos);
}
