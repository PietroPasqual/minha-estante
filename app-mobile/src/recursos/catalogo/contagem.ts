import {
  contagemDoAniList,
  contagemDoMangaDex,
  escolherContagem,
  lerSerieMangaUpdates,
  linhaDoCatalogoConfere,
  resultadoDeMidia,
  termoDeBusca,
  tituloConfiavel,
  totalDoFeed,
  type Contagem,
} from "@/nucleo/catalogo/contagem";
import type { NomeDeTipo } from "@/nucleo/tipos";
import {
  TEMPO_LIMITE_MS,
  buscarComPrazo,
  fonteDe,
  porteiroAniList,
  type Ambiente,
} from "@/recursos/catalogo/buscar";

// ---------- quantos capítulos a obra tem, perguntando (Passo 9f, ADR 0032) ----------
// O `buscarCapitulos` da web, para a conferida diária. Duas camadas, nesta
// ordem:
//
// 1. o CATÁLOGO compartilhado (`busca_em_cache`): o mesmo mangá popular
//    está na estante de várias pessoas, e é ele que evita centenas de
//    consultas por dia às fontes. A linha só vale se o título conferir —
//    o cache é escrito por qualquer conta, e conferir aqui é o lado que um
//    atacante não controla;
// 2. a REDE: no mangá, MangaDex, AniList e MangaUpdates juntos, e quem ganha
//    é o `escolherContagem`; no anime, só o AniList.
//
// Nada aqui lança: fonte fora do ar é "não sei", e a conferida segue para a
// próxima obra.
export type AmbienteDaContagem = Ambiente & {
  lerCatalogo?: (termo: string, tipo: NomeDeTipo) => Promise<unknown[]>;
};

// ---------- acompanhar não é descobrir ----------
// A busca de sugestões estreita a classificação do MangaDex (ninguém pediu
// capa pornográfica ao digitar três letras). Aqui a obra já está na
// estante: estreitar não protege ninguém, e esconderia a contagem dela.
const CLASSIFICACAO_COMPLETA =
  "&contentRating[]=safe&contentRating[]=suggestive&contentRating[]=erotica&contentRating[]=pornographic";

async function doCatalogo(
  nome: string,
  tipo: NomeDeTipo,
  ambiente: AmbienteDaContagem
): Promise<Contagem | null> {
  const termo = termoDeBusca(nome);
  if (!termo || !ambiente.lerCatalogo) return null;
  let linhas: unknown[] = [];
  try {
    linhas = await ambiente.lerCatalogo(termo, tipo);
  } catch {
    return null;
  }
  const util = linhas.find(
    (l) =>
      l !== null &&
      typeof l === "object" &&
      Number((l as Record<string, unknown>).total) > 0 &&
      linhaDoCatalogoConfere(nome, l as Record<string, unknown>)
  );
  const r = util ? resultadoDeMidia(util as Record<string, unknown>) : null;
  return r ? { titulo: r.titulo, total: r.total, aprox: r.aprox, pub: r.pub } : null;
}

async function viaMangaDex(nome: string, ambiente: AmbienteDaContagem): Promise<Contagem | null> {
  const path =
    "/manga?limit=5&order[relevance]=desc" +
    CLASSIFICACAO_COMPLETA +
    "&includes[]=cover_art&title=" +
    encodeURIComponent(nome);
  const { data, error } = await ambiente.invocar("buscar-mangadex", { path });
  if (error || !data) throw new Error("mangadex");
  const r = contagemDoMangaDex(data, nome);
  if (!r) return null;
  // Sem `lastChapter`, o capítulo mais alto do feed — e aí o número é
  // aproximado (pode faltar o que ninguém subiu).
  if (!r.total && r.id) {
    try {
      const feed =
        `/manga/${r.id}/feed?limit=1&order[chapter]=desc` +
        "&translatedLanguage[]=pt-br&translatedLanguage[]=en" +
        "&contentRating[]=safe&contentRating[]=suggestive&contentRating[]=erotica";
      const f = await ambiente.invocar("buscar-mangadex", { path: feed });
      const total = f.error ? 0 : totalDoFeed(f.data);
      if (total > 0) return { titulo: r.titulo, total, aprox: true, pub: r.pub };
    } catch {
      // sem feed, segue com zero
    }
  }
  return { titulo: r.titulo, total: r.total, aprox: r.aprox, pub: r.pub };
}

async function viaAniList(
  nome: string,
  tipo: NomeDeTipo,
  ambiente: AmbienteDaContagem
): Promise<Contagem | null> {
  const fonte = fonteDe(tipo);
  const agora = ambiente.agora ?? Date.now;
  if (porteiroAniList.barrado(agora())) throw new Error("anilist em pausa");
  const r = await buscarComPrazo(
    "https://graphql.anilist.co",
    TEMPO_LIMITE_MS,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        query: `query ($q: String, $t: MediaType) { Media(search: $q, type: $t) {
          title { english romaji } chapters episodes duration status } }`,
        variables: { q: nome, t: fonte.anilist },
      }),
    },
    ambiente.buscar ?? fetch
  );
  if (r.status === 429) {
    porteiroAniList.barrar(r.headers?.get?.("Retry-After") ?? null, agora());
    throw new Error("anilist pediu pausa");
  }
  if (!r.ok) throw new Error("anilist");
  const j = (await r.json()) as { data?: { Media?: Record<string, unknown> | null } };
  return contagemDoAniList(j?.data?.Media ?? null, fonte.campo, nome);
}

async function viaMangaUpdates(
  nome: string,
  ambiente: AmbienteDaContagem
): Promise<Contagem | null> {
  try {
    const { data, error } = await ambiente.invocar("buscar-mangaupdates", { nome });
    const corpo = data as Record<string, unknown> | null;
    if (error || !corpo || corpo.erro || corpo.vazio) return null;
    const r = lerSerieMangaUpdates(corpo);
    return r && r.total ? r : null;
  } catch {
    return null;
  }
}

const valor = <T>(r: PromiseSettledResult<T | null>): T | null =>
  r.status === "fulfilled" ? r.value : null;

async function naRede(
  nome: string,
  tipo: NomeDeTipo,
  ambiente: AmbienteDaContagem
): Promise<Contagem | null> {
  // Fora do mangá só o AniList: sem segunda fonte para cruzar, a proteção é
  // o título confiável — sem ele, uma série qualquer traria o anime de nome
  // parecido.
  if (!fonteDe(tipo).mangadex) {
    try {
      const al = await viaAniList(nome, tipo, ambiente);
      return al && tituloConfiavel(nome, al.titulo) ? al : null;
    } catch {
      return null;
    }
  }
  const [md, al, mu] = await Promise.allSettled([
    viaMangaDex(nome, ambiente),
    viaAniList(nome, tipo, ambiente),
    viaMangaUpdates(nome, ambiente),
  ]);
  return escolherContagem(nome, valor(md), valor(al), valor(mu));
}

export async function contarCapitulos(
  nome: string,
  tipo: NomeDeTipo,
  ambiente: AmbienteDaContagem
): Promise<Contagem | null> {
  const doCatalogoCompartilhado = await doCatalogo(nome, tipo, ambiente);
  if (doCatalogoCompartilhado) return doCatalogoCompartilhado;
  return naRede(nome, tipo, ambiente);
}
