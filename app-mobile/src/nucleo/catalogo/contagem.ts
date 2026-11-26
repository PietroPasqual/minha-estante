import { ESTADO_ANILIST } from "@/nucleo/catalogo/anilist";
import type { EstadoDePublicacao } from "@/nucleo/catalogo/tipos";
import { normalizar } from "@/nucleo/tipos";

// ---------- quantos capítulos a obra tem (Passo 9f, ADR 0032) ----------
// A contagem que a conferida diária pede às fontes. As regras de
// `lib/buscaCache.js` (o título confiável, a linha do catálogo) e de
// `lib/mangaupdates.js` vêm por vetor; os leitores do MangaDex e do AniList
// e o cruzamento das três fontes vivem, na web, dentro do
// `capitulosService.js` (que faz a rede junto) e têm aqui teste próprio.
export type Contagem = {
  titulo: string;
  total: number;
  aprox: boolean;
  pub: EstadoDePublicacao;
  incerto?: boolean;
  opcoes?: number[];
};

// O termo com que o catálogo compartilhado é indexado. Título só em
// coreano vira nulo: o `normalizar` só deixa a-z0-9.
export const termoDeBusca = (nome: string | null | undefined): string | null =>
  normalizar(nome) || null;

// ---------- o título que voltou é a obra que se procurou? ----------
// Igual, ou um começo do outro que cobre ao menos 60% dele. "Kingdom" não
// é "Kingdom Hearts", e "Solo Leveling" não é "Solo Leveling: Ragnarok" —
// a contagem do spin-off gravada como da obra seria pior que nenhuma.
export function tituloConfiavel(
  buscado: string | null | undefined,
  encontrado: string | null | undefined
): boolean {
  const a = normalizar(buscado);
  const b = normalizar(encontrado);
  if (!a || !b) return false;
  if (a === b) return true;
  const [menor, maior] = a.length <= b.length ? [a, b] : [b, a];
  return maior.startsWith(menor) && menor.length / maior.length >= 0.6;
}

// O catálogo é escrito por qualquer conta: a linha só vale se o título (ou
// um alternativo) for o que se procurou. Conferido no aparelho de quem lê.
export function linhaDoCatalogoConfere(
  buscado: string,
  linha: { titulo?: unknown; titulo_alt?: unknown } | null | undefined
): boolean {
  if (!linha) return false;
  if (tituloConfiavel(buscado, typeof linha.titulo === "string" ? linha.titulo : null)) return true;
  const alternativos = Array.isArray(linha.titulo_alt) ? linha.titulo_alt : [];
  return alternativos.some((t) => typeof t === "string" && tituloConfiavel(buscado, t));
}

// Uma linha de `midias` no formato de um resultado.
export function resultadoDeMidia(linha: Record<string, unknown> | null | undefined) {
  if (!linha || !linha.titulo) return null;
  const total = Number(linha.total);
  return {
    titulo: linha.titulo as string,
    total: Number.isFinite(total) && total > 0 ? total : 0,
    aprox: false,
    pub: (linha.pub || "lancamento") as EstadoDePublicacao,
    capa: (linha.capa_url as string | null) || null,
    generos: Array.isArray(linha.generos) ? (linha.generos as unknown[]).filter(Boolean) : [],
    doCatalogo: true,
  };
}

// ---------- o MangaUpdates ----------
// O status vem em texto ("374 Chapters (Ongoing)"); o maior número seguido
// de "chapter(s)" é o total.
const CAPITULOS = /(\d+(?:\.\d+)?)\s*chapters?\b/gi;

export function totalDoStatus(texto: unknown): number {
  if (!texto || typeof texto !== "string") return 0;
  let maior = 0;
  for (const [, n] of texto.matchAll(CAPITULOS)) {
    const v = parseFloat(n ?? "");
    if (!Number.isNaN(v) && v > maior) maior = v;
  }
  return maior;
}

export function estadoDoStatus(texto: unknown, completo: unknown): EstadoDePublicacao {
  const t = String(texto || "").toLowerCase();
  if (t.includes("hiatus")) return "pausada";
  if (t.includes("cancel")) return "pausada";
  if (t.includes("complete")) return "finalizada";
  if (t.includes("ongoing")) return "lancamento";
  return completo ? "finalizada" : "lancamento";
}

// Novel, artbook, doujinshi e drama CD não são quadrinho: a contagem deles
// não é a do mangá de mesmo nome.
const NAO_E_QUADRINHO = ["novel", "artbook", "doujinshi", "drama cd"];
const ehQuadrinho = (tipo: unknown): boolean => {
  const t = String(tipo || "")
    .toLowerCase()
    .trim();
  return t !== "" && !NAO_E_QUADRINHO.includes(t);
};

export function lerSerieMangaUpdates(detalhe: Record<string, unknown> | null | undefined) {
  if (!detalhe) return null;
  if (!ehQuadrinho(detalhe.type)) return null;
  const doTexto = totalDoStatus(detalhe.status);
  const doCampo = Number(detalhe.latest_chapter) || 0;
  return {
    titulo: (detalhe.title as string) || "",
    total: Math.max(doTexto, doCampo),
    aprox: !detalhe.completed,
    pub: estadoDoStatus(detalhe.status, detalhe.completed),
  };
}

// ---------- o MangaDex ----------
// A primeira obra da busca por relevância. O total é o `lastChapter`; sem
// ele, quem chama pergunta o capítulo mais alto do feed (`totalDoFeed`), e
// aí o número é aproximado.
const ESTADO_MANGADEX: Record<string, EstadoDePublicacao> = {
  completed: "finalizada",
  ongoing: "lancamento",
  hiatus: "pausada",
  cancelled: "pausada",
};

export function contagemDoMangaDex(
  resposta: unknown,
  nome: string
): (Contagem & { id: string }) | null {
  const lista = (resposta as { data?: unknown[] } | null)?.data;
  const manga = Array.isArray(lista)
    ? (lista[0] as Record<string, unknown> | undefined)
    : undefined;
  if (!manga) return null;
  const atributos = (manga.attributes ?? {}) as Record<string, unknown>;
  const titulos = (atributos.title ?? {}) as Record<string, unknown>;
  const titulo = (titulos.en || Object.values(titulos)[0] || nome) as string;
  let total = atributos.lastChapter ? parseFloat(String(atributos.lastChapter)) : 0;
  if (Number.isNaN(total)) total = 0;
  return {
    id: String(manga.id ?? ""),
    titulo,
    total,
    aprox: false,
    pub: ESTADO_MANGADEX[String(atributos.status)] ?? "lancamento",
  };
}

export function totalDoFeed(feed: unknown): number {
  const capitulo = (feed as { data?: { attributes?: { chapter?: unknown } }[] } | null)?.data?.[0]
    ?.attributes?.chapter;
  return capitulo ? parseFloat(String(capitulo)) || 0 : 0;
}

// ---------- o AniList ----------
// `Media(search:)` devolve UMA obra; o total é o campo do tipo (capítulos
// ou episódios). O AniList deixa `chapters` vazio enquanto a obra não
// termina — por isso ele perde para o MangaUpdates.
export function contagemDoAniList(
  media: Record<string, unknown> | null | undefined,
  campo: string,
  nome: string
): Contagem | null {
  if (!media) return null;
  const titulos = (media.title ?? {}) as Record<string, unknown>;
  return {
    titulo: (titulos.english || titulos.romaji || nome) as string,
    total: Number(media[campo]) || 0,
    aprox: false,
    pub: ESTADO_ANILIST[String(media.status)] ?? "lancamento",
  };
}

// ---------- quem ganha, quando as três respondem ----------
// O `buscarCapitulosNaRede` da web, sem a rede:
//
// - o MangaUpdates ganha quando acha a obra certa: é catálogo, e saber em
//   que capítulo a obra está é o trabalho dele; as outras duas erram por
//   motivo estrutural (o MangaDex só conhece o que subiram, o AniList cala
//   enquanto a obra não termina);
// - sem ele, só vale fonte cujo título confere; com uma só, é ela;
// - as duas conferem e DISCORDAM, cada uma com número: incerto, total 0 —
//   a conferida não grava nada (o formulário da web oferece as duas);
// - concordam, ou uma não tem número: a de maior total.
export function escolherContagem(
  nome: string,
  md: Contagem | null,
  al: Contagem | null,
  mu: Contagem | null
): Contagem | null {
  if (mu && tituloConfiavel(nome, mu.titulo)) return mu;
  const mdOk = md != null && tituloConfiavel(nome, md.titulo);
  const alOk = al != null && tituloConfiavel(nome, al.titulo);
  if (!mdOk || !alOk) {
    if (mdOk) return md;
    if (alOk) return al;
    return null;
  }
  if (md.total > 0 && al.total > 0 && md.total !== al.total) {
    return {
      titulo: md.titulo,
      total: 0,
      aprox: md.aprox,
      pub: md.pub,
      incerto: true,
      opcoes: [md.total, al.total],
    };
  }
  return md.total >= al.total ? md : al;
}
