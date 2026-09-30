// ============================================================
//  O que a fonte respondeu, no formato da gravação
//
//  Só a RESPOSTA do provedor vira dado do catálogo. Do navegador, este
//  módulo aceita uma coisa: qual id foi escolhido e de que tipo. Título,
//  sinopse, capa, total e situação que o cliente mande são ignorados —
//  nem são lidos.
//
//  Sem Deno e sem rede, como o resto de `_compartilhado`: é o que deixa
//  testar a regra na suíte do projeto.
//
//  ---------- as regras de mapeamento são as do app ----------
//  O mesmo campo que o app lê em cada fonte, para a linha gravada aqui
//  ser a que o app gravaria:
//    - AniList: título `english || romaji || native` (lib/catalogo.js,
//      `doAniList`); total por tipo como no capitulosService (`FONTES`):
//      capítulos em mangá e livro, duração em minutos em filme,
//      episódios no resto;
//    - MangaDex: o título em inglês, procurado também nos alternativos
//      (lib/catalogo.js, `melhorTitulo` sem termo — "Lookism" e não
//      "Oemo Jisangjuui");
//    - TMDB: filme tem como total a DURAÇÃO em minutos (lib/tmdb.js,
//      `lerFilme`), série o `number_of_episodes`.
// ============================================================

export type Fonte = "anilist" | "mangadex" | "tmdb";

export interface Pedido {
  fonte: Fonte;
  tipo: string;
  id: string;
}

/** Os parâmetros de `registrar_catalogo_verificado`, menos `p_usuario`. */
export interface Verificado {
  p_fonte: Fonte;
  p_tipo: string;
  p_ids: Record<string, string>;
  p_titulo: string;
  p_titulo_alt: string[];
  p_sinopse: string | null;
  p_capa_url: string | null;
  p_generos: string[];
  p_ano: number | null;
  p_temporada: string | null;
  p_adulto: boolean;
  p_total: number | null;
  p_pub: string | null;
}

// Até nove dígitos: é o formato que o banco aceita (`interno.id_externo_ok`)
// e cabe no `Int!` do GraphQL do AniList, que é de 32 bits — um id de
// dez dígitos passaria daqui e voltaria como erro da fonte.
const ID_NUMERICO = /^[1-9][0-9]{0,8}$/;
const ID_MANGADEX = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const ID_IMDB = /^tt[0-9]{5,10}$/;
const ID_MANGAUPDATES = /^[0-9a-z]{1,20}$/i;

const TIPOS_LEITURA = ["manga", "livro"];
const TIPOS_TELA = ["anime", "serie", "dorama", "filme"];

const texto = (valor: unknown, maximo: number): string =>
  typeof valor === "string"
    ? valor
        .replace(/<[^>]*>/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, maximo)
    : "";

const lista = (valores: unknown, maximo: number, tamanho: number): string[] =>
  [
    ...new Set(
      (Array.isArray(valores) ? valores : [])
        .map((v) => texto(v, tamanho))
        .filter(Boolean),
    ),
  ].slice(0, maximo);

const numero = (valor: unknown): number | null =>
  Number.isInteger(valor) &&
  (valor as number) >= 1 &&
  (valor as number) <= 99999
    ? (valor as number)
    : null;

const ano = (valor: unknown): number | null =>
  Number.isInteger(valor) &&
  (valor as number) >= 1000 &&
  (valor as number) <= 2200
    ? (valor as number)
    : null;

const urlHttps = (valor: unknown): string | null => {
  if (typeof valor !== "string" || valor.length > 2000) return null;
  try {
    const url = new URL(valor);
    return url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
};

const semOTitulo = (alternativos: string[], titulo: string) =>
  alternativos
    .filter((s) => s.toLowerCase() !== titulo.toLowerCase())
    .slice(0, 10);

// deno-lint-ignore no-explicit-any
type Json = any;

// ---------- o pedido do navegador ----------
// Uma identidade, e a fonte que a confere. Quando a sugestão traz mais
// de um id, vale a fonte mais específica do tipo: MangaDex para mangá,
// TMDB para série, dorama e filme; o AniList cobre o resto (e é o que
// o app usa para anime e livro).
export function pedidoDoCliente(corpo: unknown): Pedido | null {
  if (!corpo || typeof corpo !== "object" || Array.isArray(corpo)) return null;
  const { tipo, ids } = corpo as { tipo?: unknown; ids?: unknown };
  if (
    typeof tipo !== "string" ||
    ![...TIPOS_LEITURA, ...TIPOS_TELA].includes(tipo)
  )
    return null;
  if (!ids || typeof ids !== "object" || Array.isArray(ids)) return null;
  const { mangadex, anilist, tmdb } = ids as Record<string, unknown>;

  if (
    tipo === "manga" &&
    typeof mangadex === "string" &&
    ID_MANGADEX.test(mangadex)
  ) {
    return { fonte: "mangadex", tipo, id: mangadex.toLowerCase() };
  }
  if (
    ["serie", "dorama", "filme"].includes(tipo) &&
    typeof tmdb === "string" &&
    ID_NUMERICO.test(tmdb)
  ) {
    return { fonte: "tmdb", tipo, id: tmdb };
  }
  if (typeof anilist === "string" && ID_NUMERICO.test(anilist)) {
    return { fonte: "anilist", tipo, id: anilist };
  }
  return null;
}

// ---------- AniList ----------
export const tipoNoAniList = (tipo: string) =>
  TIPOS_LEITURA.includes(tipo) ? "MANGA" : "ANIME";

const ESTADO_ANILIST: Record<string, string> = {
  RELEASING: "lancamento",
  NOT_YET_RELEASED: "lancamento",
  FINISHED: "finalizada",
  HIATUS: "pausada",
  CANCELLED: "pausada",
};

export function doAniListResposta(
  corpo: Json,
  pedido: Pedido,
): Verificado | null {
  const m = corpo?.data?.Media;
  if (pedido.fonte !== "anilist" || !m) return null;
  if (m.id !== Number(pedido.id) || m.type !== tipoNoAniList(pedido.tipo))
    return null;

  const titulo = texto(
    m.title?.english || m.title?.romaji || m.title?.native,
    300,
  );
  if (!titulo) return null;

  const ids: Record<string, string> = { anilist: pedido.id };
  if (ID_NUMERICO.test(String(m.idMal ?? ""))) ids.mal = String(m.idMal);

  const campoDoTotal = TIPOS_LEITURA.includes(pedido.tipo)
    ? "chapters"
    : pedido.tipo === "filme"
      ? "duration"
      : "episodes";

  return {
    p_fonte: "anilist",
    p_tipo: pedido.tipo,
    p_ids: ids,
    p_titulo: titulo,
    p_titulo_alt: semOTitulo(
      lista(
        [
          m.title?.english,
          m.title?.romaji,
          m.title?.native,
          ...(Array.isArray(m.synonyms) ? m.synonyms : []),
        ],
        11,
        300,
      ),
      titulo,
    ),
    p_sinopse: texto(m.description, 5000) || null,
    p_capa_url: urlHttps(m.coverImage?.large),
    p_generos: lista(m.genres, 12, 60),
    p_ano: ano(m.seasonYear) || ano(m.startDate?.year),
    p_temporada: ["WINTER", "SPRING", "SUMMER", "FALL"].includes(m.season)
      ? m.season
      : null,
    p_adulto: m.isAdult === true,
    p_total: numero(m[campoDoTotal]),
    p_pub: ESTADO_ANILIST[m.status] || null,
  };
}

// ---------- MangaDex ----------
const descricaoMangaDex = (d: Json): unknown =>
  d?.["pt-br"] ||
  d?.pt ||
  d?.en ||
  (d && typeof d === "object" && Object.values(d)[0]) ||
  null;

// Os títulos como o app os enxerga: o principal primeiro, depois os
// alternativos na ordem da API.
function titulosMangaDex(a: Json): { lang: string; texto: string }[] {
  const saida: { lang: string; texto: string }[] = [];
  for (const [lang, t] of Object.entries(a?.title || {})) {
    if (typeof t === "string" && t.trim())
      saida.push({ lang, texto: t.trim() });
  }
  for (const item of Array.isArray(a?.altTitles) ? a.altTitles : []) {
    for (const [lang, t] of Object.entries(item || {})) {
      if (typeof t === "string" && t.trim())
        saida.push({ lang, texto: t.trim() });
    }
  }
  return saida;
}

const ESTADO_MANGADEX: Record<string, string> = {
  ongoing: "lancamento",
  completed: "finalizada",
  hiatus: "pausada",
  cancelled: "pausada",
};

export function doMangaDexResposta(
  corpo: Json,
  pedido: Pedido,
): Verificado | null {
  const m = corpo?.data;
  const a = m?.attributes;
  if (pedido.fonte !== "mangadex" || typeof m?.id !== "string" || !a)
    return null;
  if (m.id.toLowerCase() !== pedido.id) return null;

  const titulos = titulosMangaDex(a);
  const escolhido = titulos.find((t) => t.lang === "en") || titulos[0];
  const titulo = texto(escolhido?.texto, 300);
  if (!titulo) return null;

  const links = a.links || {};
  const ids: Record<string, string> = { mangadex: pedido.id };
  if (ID_NUMERICO.test(String(links.al ?? ""))) ids.anilist = String(links.al);
  if (ID_NUMERICO.test(String(links.mal ?? ""))) ids.mal = String(links.mal);
  if (ID_MANGAUPDATES.test(String(links.mu ?? "")))
    ids.mangaupdates = String(links.mu);

  const generos = (Array.isArray(a.tags) ? a.tags : [])
    .filter((tag: Json) => tag?.attributes?.group === "genre")
    .map(
      (tag: Json) =>
        tag.attributes.name?.en || Object.values(tag.attributes.name || {})[0],
    );
  // ---------- a capa do MangaDex NÃO vem daqui ----------
  // O `uploads.mangadex.org` responde, fora do site dele, com um cartão
  // "You can read this at MangaDex" no lugar da imagem — status 200, e
  // nada no navegador acusa. O app antigo já não gravava essa capa
  // (`capaQueCarrega`, lib/sugestoes.js); esta função gravava, e em
  // 26/09 eram 32 obras do catálogo com o cartão, 25 delas dos três dias
  // desde que a gravação passou para cá.
  //
  // A capa de uma obra do MangaDex vem do AniList ligado a ela (o
  // `links.al` acima): quem busca é o `atender.ts`, com `capaDoAniList`.
  // Sem AniList, a obra fica sem capa — melhor que um aviso de outro site.
  // `lastChapter` é texto ("139", "139.5") e só vem preenchido quando a
  // obra tem fim. Número inteiro, ou nada.
  const ultimo =
    typeof a.lastChapter === "string" && /^[0-9]{1,5}$/.test(a.lastChapter);

  return {
    p_fonte: "mangadex",
    p_tipo: "manga",
    p_ids: ids,
    p_titulo: titulo,
    p_titulo_alt: semOTitulo(
      lista(
        titulos.map((t) => t.texto),
        11,
        300,
      ),
      titulo,
    ),
    p_sinopse: texto(descricaoMangaDex(a.description), 5000) || null,
    p_capa_url: null,
    p_generos: lista(generos, 12, 60),
    p_ano: ano(a.year),
    p_temporada: null,
    p_adulto:
      a.contentRating === "erotica" || a.contentRating === "pornographic",
    p_total: ultimo ? numero(Number(a.lastChapter)) : null,
    p_pub: ESTADO_MANGADEX[a.status] || null,
  };
}

// ---------- a capa do AniList de uma obra que veio do MangaDex ----------
// Só a capa, pelo id que o próprio MangaDex ligou à obra. A resposta só
// vale se o id bater e o host for o do AniList: é uma segunda fonte, e
// a mesma regra de "o id e o tipo batem" da primeira.
export const QUERY_CAPA_ANILIST =
  "query($id:Int!){Media(id:$id,type:MANGA){id coverImage{large}}}";

const HOST_ANILIST = /^(s[0-9]+\.anilist\.co|img\.anili\.st)$/i;

export function capaDoAniList(corpo: Json, idAniList: string): string | null {
  const m = corpo?.data?.Media;
  if (!m || m.id !== Number(idAniList)) return null;
  const url = urlHttps(m.coverImage?.large);
  if (!url) return null;
  return HOST_ANILIST.test(new URL(url).hostname) ? url : null;
}

// ---------- TMDB ----------
export function doTMDBResposta(corpo: Json, pedido: Pedido): Verificado | null {
  const m = corpo;
  if (pedido.fonte !== "tmdb" || !m || m.id !== Number(pedido.id)) return null;
  const filme = pedido.tipo === "filme";
  const titulo = texto(filme ? m.title : m.name, 300);
  if (!titulo) return null;

  const ids: Record<string, string> = { tmdb: pedido.id };
  const imdb = filme ? m.imdb_id : m.external_ids?.imdb_id;
  if (typeof imdb === "string" && ID_IMDB.test(imdb)) ids.imdb = imdb;

  const poster =
    typeof m.poster_path === "string" &&
    /^\/[A-Za-z0-9._-]{1,150}$/.test(m.poster_path)
      ? `https://image.tmdb.org/t/p/w500${m.poster_path}`
      : null;
  const data = filme ? m.release_date : m.first_air_date;
  const anoExtraido =
    typeof data === "string" && /^\d{4}-\d{2}-\d{2}$/.test(data)
      ? ano(Number(data.slice(0, 4)))
      : null;
  const estado = filme
    ? m.status === "Released"
      ? "finalizada"
      : ["Planned", "In Production", "Post Production"].includes(m.status)
        ? "lancamento"
        : null
    : ["Ended", "Canceled"].includes(m.status)
      ? "finalizada"
      : ["Returning Series", "In Production", "Planned"].includes(m.status)
        ? "lancamento"
        : null;

  return {
    p_fonte: "tmdb",
    p_tipo: pedido.tipo,
    p_ids: ids,
    p_titulo: titulo,
    p_titulo_alt: semOTitulo(
      lista([filme ? m.original_title : m.original_name], 10, 300),
      titulo,
    ),
    p_sinopse: texto(m.overview, 5000) || null,
    p_capa_url: poster,
    p_generos: lista(
      (Array.isArray(m.genres) ? m.genres : []).map((g: Json) => g?.name),
      12,
      60,
    ),
    p_ano: anoExtraido,
    p_temporada: null,
    p_adulto: m.adult === true,
    // filme: a duração em minutos, como o `lerFilme` do app
    p_total: numero(filme ? m.runtime : m.number_of_episodes),
    p_pub: estado,
  };
}

export function verificar(pedido: Pedido, corpo: Json): Verificado | null {
  if (pedido.fonte === "anilist") return doAniListResposta(corpo, pedido);
  if (pedido.fonte === "mangadex") return doMangaDexResposta(corpo, pedido);
  return doTMDBResposta(corpo, pedido);
}
