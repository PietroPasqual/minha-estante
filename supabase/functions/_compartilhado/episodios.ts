// ============================================================
//  Busca reversa de episódios — a parte pura das Edge Functions
//
//  O TMDB não tem `/search/episode`. Três peças preenchem esse buraco:
//
//    1. `buscar-tmdb` (modo temporada) grava cada temporada que baixa no
//       índice global `public.midias_episodios` — com a `service_role`,
//       e só com o que o TMDB respondeu (ver supabase/midias-episodios.sql);
//    2. `buscar-tmdb` (modo `reversa`) lê esse índice pelo título;
//    3. `buscar-trakt` (modo `episodio`) pergunta ao `/search/episode`
//       do Trakt quando o índice ainda não conhece o episódio.
//
//  Tudo o que decide formato, normalização e filtro mora aqui, sem
//  `Deno` e sem rede própria: o ambiente e o `fetch` chegam por
//  parâmetro, e é isso que deixa este arquivo rodar na suíte do projeto
//  (episodios.test.ts), como o `catalogo-verificado/atender.ts`.
//
//  A interpretação (aceitar, recusar, "fora da estante") NÃO mora aqui:
//  é do app, em `app-mobile/src/nucleo/casarPorCatalogo.ts`, para que
//  ajustar uma heurística não exija republicar função.
// ============================================================

export interface Ambiente {
  get(nome: string): string | undefined;
}

export type Rede = (entrada: string, init?: RequestInit) => Promise<Response>;

const ESPERA_MS = 4000;

// ---------- a MESMA normalização do app ----------
// `app-mobile/src/nucleo/tipos.ts` (`normalizar`): minúsculas, sem
// acento, só a-z0-9 e espaço. Se as duas divergirem, o índice grava uma
// chave que o app nunca pergunta — por isso há teste com os mesmos casos.
export function normalizarTitulo(s: unknown): string {
  return String(s ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export type TipoDeSerie = "serie" | "anime" | "dorama";

export type SerieDoIndice = {
  nomePt: string;
  nomeEn: string | null;
  tipo: TipoDeSerie;
};

export type EpisodioDaTemporada = {
  numero: number;
  nomePt: string;
  nomeEn?: string;
  duracaoMin: number | null;
};

const ANIMACAO_NO_TMDB = 16;
const PAISES_DE_DORAMA = new Set(["KR", "JP", "CN", "TW", "TH"]);
const LIMITE_TEXTO = 300;

const textoLimpo = (v: unknown): string | null =>
  typeof v === "string" && v.trim() ? v.trim().slice(0, LIMITE_TEXTO) : null;

// Mesma régua da descoberta da `buscar-tmdb`: dorama é live-action
// asiático; animação japonesa é anime; o resto é série.
export function tipoDaSerie(detalhe: unknown): TipoDeSerie {
  const d = (detalhe ?? {}) as Record<string, unknown>;
  const generos = Array.isArray(d.genres) ? d.genres : [];
  const animacao = generos.some(
    (g) =>
      Number((g as Record<string, unknown> | null)?.id) === ANIMACAO_NO_TMDB,
  );
  const paises = Array.isArray(d.origin_country)
    ? d.origin_country.filter((p): p is string => typeof p === "string")
    : [];
  if (animacao && (paises.includes("JP") || d.original_language === "ja"))
    return "anime";
  if (!animacao && paises.some((p) => PAISES_DE_DORAMA.has(p))) return "dorama";
  return "serie";
}

// `/tv/{id}?language=pt-BR&append_to_response=translations`: o nome em
// pt-BR vem solto; o em inglês, dentro das traduções.
export function serieDoDetalhe(detalhe: unknown): SerieDoIndice | null {
  if (!detalhe || typeof detalhe !== "object") return null;
  const d = detalhe as Record<string, unknown>;
  const nomePt = textoLimpo(d.name) ?? textoLimpo(d.original_name);
  if (!nomePt) return null;

  let nomeEn: string | null = null;
  const traducoes = (d.translations as { translations?: unknown } | null)
    ?.translations;
  if (Array.isArray(traducoes)) {
    for (const t of traducoes as Record<string, unknown>[]) {
      if (t?.iso_639_1 !== "en") continue;
      nomeEn = textoLimpo((t.data as Record<string, unknown> | null)?.name);
      if (nomeEn) break;
    }
  }
  if (!nomeEn && d.original_language === "en")
    nomeEn = textoLimpo(d.original_name);

  return {
    nomePt,
    nomeEn: nomeEn && nomeEn !== nomePt ? nomeEn : null,
    tipo: tipoDaSerie(d),
  };
}

// `/tv/{id}/season/{n}` em pt-BR e en-US -> os episódios da temporada, com o
// nome em inglês só quando difere. A `buscar-tmdb` (modo temporada) e a
// `semear-episodios` leem o TMDB do mesmo jeito: uma regra, um lugar.
export function episodiosDasRespostas(
  dadosPt: unknown,
  dadosEn: unknown,
): EpisodioDaTemporada[] {
  const lista = (d: unknown): Record<string, unknown>[] => {
    const eps = (d as { episodes?: unknown } | null)?.episodes;
    return Array.isArray(eps) ? (eps as Record<string, unknown>[]) : [];
  };
  const nomesEn = new Map<number, string>();
  for (const ep of lista(dadosEn)) {
    const numero = Number(ep?.episode_number);
    const nome = typeof ep?.name === "string" ? ep.name.trim() : "";
    if (Number.isInteger(numero) && numero >= 1 && nome)
      nomesEn.set(numero, nome);
  }
  const episodios: EpisodioDaTemporada[] = [];
  for (const ep of lista(dadosPt)) {
    const numero = Number(ep?.episode_number);
    const nomePt = typeof ep?.name === "string" ? ep.name.trim() : "";
    const duracao = Number(ep?.runtime);
    if (!Number.isInteger(numero) || numero < 1 || !nomePt) continue;
    const item: EpisodioDaTemporada = {
      numero,
      nomePt,
      duracaoMin:
        Number.isFinite(duracao) && duracao > 0 ? Math.round(duracao) : null,
    };
    const nomeEn = nomesEn.get(numero);
    if (nomeEn && nomeEn !== nomePt) item.nomeEn = nomeEn;
    episodios.push(item);
  }
  return episodios;
}

export type LinhaDoIndice = {
  tmdb_id: string;
  temporada: number;
  episodio: number;
  serie_nome_pt: string;
  serie_nome_en: string | null;
  serie_tipo: TipoDeSerie;
  nome_pt: string;
  nome_pt_norm: string;
  nome_en: string | null;
  nome_en_norm: string | null;
  duracao_min: number | null;
  atualizado_em: string;
};

export function linhasDoIndice(
  tmdbId: string,
  temporada: number,
  serie: SerieDoIndice,
  episodios: readonly EpisodioDaTemporada[],
  agora: Date,
): LinhaDoIndice[] {
  if (
    !/^\d{1,10}$/.test(tmdbId) ||
    !Number.isInteger(temporada) ||
    temporada < 1
  )
    return [];
  const linhas: LinhaDoIndice[] = [];
  for (const ep of episodios) {
    const nomePt = textoLimpo(ep.nomePt);
    if (!nomePt || !Number.isInteger(ep.numero) || ep.numero < 1) continue;
    const nomeEn = textoLimpo(ep.nomeEn);
    const nomePtNorm = normalizarTitulo(nomePt);
    const nomeEnNorm = nomeEn ? normalizarTitulo(nomeEn) || null : null;
    // Título só em coreano/japonês vira chave vazia: nada a procurar.
    if (!nomePtNorm && !nomeEnNorm) continue;
    linhas.push({
      tmdb_id: tmdbId,
      temporada,
      episodio: ep.numero,
      serie_nome_pt: serie.nomePt,
      serie_nome_en: serie.nomeEn,
      serie_tipo: serie.tipo,
      nome_pt: nomePt,
      nome_pt_norm: nomePtNorm,
      nome_en: nomeEn,
      nome_en_norm: nomeEnNorm,
      duracao_min:
        ep.duracaoMin !== null &&
        Number.isFinite(ep.duracaoMin) &&
        ep.duracaoMin > 0
          ? Math.round(ep.duracaoMin)
          : null,
      atualizado_em: agora.toISOString(),
    });
  }
  return linhas;
}

// ---------- o pedido da busca reversa ----------
export type PedidoReverso = {
  tituloNorm: string;
  temporada: number | null;
  episodio: number | null;
  duracaoMin: number | null;
};

function inteiroOpcional(v: unknown, max: number): number | null | undefined {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 && n <= max ? n : undefined;
}

// `undefined` nos números quer dizer "veio, mas inválido": o pedido
// inteiro é recusado, em vez de virar uma busca mais larga do que a
// pessoa pediu. Título curto demais não é erro: é lista vazia.
export function pedidoReverso(
  dados: Record<string, unknown>,
): PedidoReverso | { invalido: true } {
  const temporada = inteiroOpcional(dados.temporada, 99);
  const episodio = inteiroOpcional(dados.episodio, 9999);
  const duracaoMin = inteiroOpcional(dados.duracaoMin, 1000);
  if (
    temporada === undefined ||
    episodio === undefined ||
    duracaoMin === undefined
  ) {
    return { invalido: true };
  }
  const bruto =
    typeof dados.titulo === "string" ? dados.titulo.slice(0, LIMITE_TEXTO) : "";
  return {
    tituloNorm: normalizarTitulo(bruto),
    temporada,
    episodio,
    duracaoMin,
  };
}

export type CandidatoDoIndice = {
  tmdbId: string;
  serieNomePt: string;
  serieNomeEn: string | null;
  serieTipo: TipoDeSerie;
  temporada: number;
  episodio: number;
  nomePt: string;
  nomeEn: string | null;
  duracaoMin: number | null;
  // Só na busca aproximada: a semelhança de trigramas (0 a 1) do título
  // pedido com o do índice. Ausente = o título bateu exato.
  semelhanca?: number;
};

const TIPOS = new Set<TipoDeSerie>(["serie", "anime", "dorama"]);

export function candidatosDoIndice(linhas: unknown): CandidatoDoIndice[] {
  if (!Array.isArray(linhas)) return [];
  const saida: CandidatoDoIndice[] = [];
  for (const l of linhas.slice(0, 10) as Record<string, unknown>[]) {
    const tmdbId = typeof l?.tmdb_id === "string" ? l.tmdb_id : null;
    const serieNomePt = textoLimpo(l?.serie_nome_pt);
    const nomePt = textoLimpo(l?.nome_pt);
    const temporada = Number(l?.temporada);
    const episodio = Number(l?.episodio);
    if (!tmdbId || !serieNomePt || !nomePt) continue;
    if (!Number.isInteger(temporada) || !Number.isInteger(episodio)) continue;
    const duracao = Number(l.duracao_min);
    const semelhanca = Number(l.semelhanca);
    saida.push({
      tmdbId,
      serieNomePt,
      serieNomeEn: textoLimpo(l.serie_nome_en),
      serieTipo: TIPOS.has(l.serie_tipo as TipoDeSerie)
        ? (l.serie_tipo as TipoDeSerie)
        : "serie",
      temporada,
      episodio,
      nomePt,
      nomeEn: textoLimpo(l.nome_en),
      duracaoMin: Number.isInteger(duracao) && duracao > 0 ? duracao : null,
      ...(l.semelhanca !== undefined &&
      l.semelhanca !== null &&
      Number.isFinite(semelhanca)
        ? { semelhanca: Math.max(0, Math.min(1, semelhanca)) }
        : {}),
    });
  }
  return saida;
}

// ---------- o pedido de episódio ao Trakt ----------
export type PedidoDeEpisodio = {
  titulo: string;
  tituloNorm: string;
  temporada: number | null;
  episodio: number | null;
};

export function pedidoDeEpisodio(
  dados: Record<string, unknown>,
): PedidoDeEpisodio | { invalido: true } {
  const temporada = inteiroOpcional(dados.temporada, 99);
  const episodio = inteiroOpcional(dados.episodio, 9999);
  if (temporada === undefined || episodio === undefined)
    return { invalido: true };
  const titulo =
    typeof dados.titulo === "string" ? dados.titulo.trim().slice(0, 120) : "";
  return { titulo, tituloNorm: normalizarTitulo(titulo), temporada, episodio };
}

export const chaveDoPedidoDeEpisodio = (p: PedidoDeEpisodio) =>
  `ep:${p.tituloNorm}:${p.temporada ?? ""}:${p.episodio ?? ""}`;

export type CandidatoDoTrakt = {
  tmdbId: string;
  showTitle: string | null;
  showYear: number | null;
  season: number;
  number: number;
  episodeTitle: string | null;
  runtime: number | null;
};

// `/search/episode` devolve `{ type, score, episode, show }`. Sem o id do
// TMDB o candidato não serve para nada no app (não há como confirmar).
export function candidatosDoTrakt(
  lista: unknown,
  maximo = 5,
): CandidatoDoTrakt[] {
  if (!Array.isArray(lista)) return [];
  const saida: CandidatoDoTrakt[] = [];
  for (const item of lista as Record<string, any>[]) {
    if (saida.length >= maximo) break;
    const show = item?.show;
    const ep = item?.episode;
    const tmdb = show?.ids?.tmdb;
    const tmdbId =
      (typeof tmdb === "number" || typeof tmdb === "string") &&
      /^\d{1,10}$/.test(String(tmdb))
        ? String(tmdb)
        : null;
    const season = Number(ep?.season);
    const number = Number(ep?.number);
    if (!tmdbId || !Number.isInteger(season) || season < 1) continue;
    if (!Number.isInteger(number) || number < 1) continue;
    const ano = Number(show?.year);
    const runtime = Number(ep?.runtime);
    saida.push({
      tmdbId,
      showTitle: textoLimpo(show?.title),
      showYear: Number.isInteger(ano) && ano > 0 ? ano : null,
      season,
      number,
      episodeTitle: textoLimpo(ep?.title),
      runtime: Number.isInteger(runtime) && runtime > 0 ? runtime : null,
    });
  }
  return saida;
}

// ---------- o PostgREST do próprio projeto ----------
// As chaves novas (`SUPABASE_*_KEYS`, JSON com `default`) e, na falta
// delas, as legadas — o mesmo do `catalogo-verificado/atender.ts`.
export function chaveDoAmbiente(
  env: Ambiente,
  nomeNovo: string,
  nomeLegado: string,
): string | null {
  try {
    const chaves = JSON.parse(env.get(nomeNovo) || "{}");
    if (typeof chaves.default === "string" && chaves.default)
      return chaves.default;
  } catch {
    /* segue para a legada */
  }
  return env.get(nomeLegado) || null;
}

function cabecalhos(
  apikey: string,
  token: string | null,
): Record<string, string> {
  const h: Record<string, string> = {
    apikey,
    "Content-Type": "application/json",
  };
  // A chave nova (`sb_…`) vai só no `apikey`; a legada e a sessão são JWT.
  if (token) h.Authorization = `Bearer ${token}`;
  else if (!apikey.startsWith("sb_")) h.Authorization = `Bearer ${apikey}`;
  return h;
}

// Grava no índice global com a `service_role`. Sem a chave, não grava e
// não reclama: a resposta ao app nunca depende disto.
export async function gravarNoIndice(
  env: Ambiente,
  rede: Rede,
  linhas: readonly LinhaDoIndice[],
): Promise<boolean> {
  if (linhas.length === 0) return false;
  const url = env.get("SUPABASE_URL")?.replace(/\/$/, "");
  const segredo = chaveDoAmbiente(
    env,
    "SUPABASE_SECRET_KEYS",
    "SUPABASE_SERVICE_ROLE_KEY",
  );
  if (!url || !segredo) return false;
  try {
    const res = await rede(
      `${url}/rest/v1/midias_episodios?on_conflict=tmdb_id,temporada,episodio`,
      {
        method: "POST",
        headers: {
          ...cabecalhos(segredo, null),
          Prefer: "resolution=merge-duplicates,return=minimal",
        },
        body: JSON.stringify(linhas),
        signal: AbortSignal.timeout(ESPERA_MS),
        redirect: "error",
      },
    );
    return res.ok;
  } catch {
    return false;
  }
}

// Lê o índice com a SESSÃO de quem chamou (e a chave publicável): a RLS
// da tabela vale como valeria para o app. `null` = não deu para perguntar.
// `aproximado`: a mesma pergunta pela `buscar_episodio_reverso_aproximado`
// (supabase/midias-episodios-aproximada.sql), que só responde com
// temporada e episódio e devolve a `semelhanca` de cada candidato.
export async function consultarIndice(
  env: Ambiente,
  rede: Rede,
  tokenDaSessao: string | null,
  pedido: PedidoReverso,
  aproximado = false,
): Promise<CandidatoDoIndice[] | null> {
  if (aproximado && (pedido.temporada === null || pedido.episodio === null)) {
    return [];
  }
  const url = env.get("SUPABASE_URL")?.replace(/\/$/, "");
  const publicavel = chaveDoAmbiente(
    env,
    "SUPABASE_PUBLISHABLE_KEYS",
    "SUPABASE_ANON_KEY",
  );
  if (!url || !publicavel || !tokenDaSessao || tokenDaSessao.startsWith("sb_"))
    return null;
  try {
    const rpc = aproximado
      ? "buscar_episodio_reverso_aproximado"
      : "buscar_episodio_reverso";
    const res = await rede(`${url}/rest/v1/rpc/${rpc}`, {
      method: "POST",
      headers: cabecalhos(publicavel, tokenDaSessao),
      body: JSON.stringify({
        p_titulo_norm: pedido.tituloNorm,
        p_temporada: pedido.temporada,
        p_episodio: pedido.episodio,
        p_duracao_min: pedido.duracaoMin,
      }),
      signal: AbortSignal.timeout(ESPERA_MS),
      redirect: "error",
    });
    if (!res.ok) return null;
    return candidatosDoIndice(await res.json());
  } catch {
    return null;
  }
}

export function tokenDaRequisicao(req: Request): string | null {
  return (
    /^Bearer\s+(\S+)$/i.exec(req.headers.get("authorization") || "")?.[1] ??
    null
  );
}
