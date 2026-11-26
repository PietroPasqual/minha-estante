import tabela from "@/nucleo/vetores/generos.json";

const CANONICO = tabela.canonico as Record<string, string>;

// ---------- uma pergunta, uma definição ----------
// "Ação", "ação", "  AÇÃO  " e "acao" são o mesmo gênero. O acento entra na
// conta porque tag é campo digitado à mão. Uma segunda definição disto
// divergiria da primeira no dia em que só uma ganhasse o tratamento de
// acento — que é o estado em que o arquivo da web já esteve.
export const chaveDeGenero = (s: string | null | undefined): string =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim()
    .toLowerCase();

// A lista é FECHADA, e é isso que separa gênero de rótulo pessoal: "reler
// depois" e "_arquivada" não estão nela. Sem esse corte, a estatística por
// gênero contaria as anotações particulares de cada um.
export const nomeDeGenero = (tag: string | null | undefined): string | null =>
  CANONICO[chaveDeGenero(tag)] ?? null;

export function generosConhecidos(brutos: readonly unknown[] | null | undefined): string[] {
  const saida: string[] = [];
  const vistos = new Set<string>();
  for (const bruto of brutos ?? []) {
    const nome = nomeDeGenero(typeof bruto === "string" ? bruto : null);
    if (!nome || vistos.has(nome)) continue;
    vistos.add(nome);
    saida.push(nome);
  }
  return saida;
}

// ---------- o gênero do catálogo, em português (Passo 9e, ADR 0031) ----------
// O `emPortugues` da web: o catálogo guarda o gênero como a fonte o
// escreveu ("Action", "Slice of Life"), e a ficha o mostra traduzido. O
// que a tabela não conhece passa como veio — na ficha é informação, e não
// tag que vai morar na estante.
export const emPortugues = <T extends string | null | undefined>(g: T): T | string =>
  (g ? nomeDeGenero(g) : null) ?? g;

// ---------- o caminho de volta: o nome que o AniList compara (Passo 9g, ADR 0033) ----------
// O `generoDoAniList` da web, conferido por vetor em todo gênero que a
// tabela conhece. A recomendação parte de um gênero SEU ("Fantasia") e
// pergunta ao catálogo por ele. O AniList só aceita os dezoito nomes da
// lista dele, escritos exatamente assim ("Slice of Life", com "of"
// minúsculo); qualquer outra grafia volta vazia, em silêncio. Por isso a
// volta é esta tabela, e não a tabela de ida invertida: "Crime" e "Isekai"
// vêm do MangaDex e não existem lá. A chave é o nome em português — quem
// pergunta é o ranking da estante, que só fala o canônico.
const DO_ANILIST = new Map(
  [
    ["Ação", "Action"],
    ["Aventura", "Adventure"],
    ["Comédia", "Comedy"],
    ["Drama", "Drama"],
    ["Ecchi", "Ecchi"],
    ["Fantasia", "Fantasy"],
    ["Terror", "Horror"],
    ["Garotas mágicas", "Mahou Shoujo"],
    ["Mecha", "Mecha"],
    ["Música", "Music"],
    ["Mistério", "Mystery"],
    ["Psicológico", "Psychological"],
    ["Romance", "Romance"],
    ["Ficção científica", "Sci-Fi"],
    ["Cotidiano", "Slice of Life"],
    ["Esportes", "Sports"],
    ["Sobrenatural", "Supernatural"],
    ["Suspense", "Thriller"],
  ].map(([portugues, anilist]) => [chaveDeGenero(portugues), anilist] as const)
);

export const generoDoAniList = (portugues: string | null | undefined): string | null =>
  DO_ANILIST.get(chaveDeGenero(portugues)) ?? null;

// ---------- e o TMDB, que fala por NÚMERO ----------
// Filme e série são duas listas no TMDB: "Ação" é 28 em filme e, em série,
// só existe junto com Aventura (10759). `null` onde não há equivalente
// honesto — "Terror" em série não existe lá, e o id de outro gênero traria
// uma lista que não é a pedida. Dorama é série (o que o separa é o país, e
// isso é filtro da Edge Function).
// prettier-ignore
const DO_TMDB = new Map(
  ([
    //                       filme  série
    ["ação",                [28,    10759]],
    ["aventura",            [12,    10759]],
    ["comédia",             [35,    35]],
    ["drama",               [18,    18]],
    ["fantasia",            [14,    10765]],
    ["terror",              [27,    null]],
    ["mistério",            [9648,  9648]],
    ["romance",             [10749, null]],
    ["ficção científica",   [878,   10765]],
    ["crime",               [80,    80]],
    ["histórico",           [36,    null]],
    ["música",              [10402, null]],
    ["suspense",            [53,    null]],
    ["família",             [10751, 10751]],
    ["guerra",              [10752, 10768]],
    ["faroeste",            [37,    37]],
    ["animação",            [16,    16]],
    ["documentário",        [99,    99]],
  ] as const).map(([nome, ids]) => [chaveDeGenero(nome), ids] as const)
);

export function generoDoTmdb(portugues: string | null | undefined, tipo: string): number | null {
  const chave = chaveDeGenero(portugues);
  // A descoberta de dorama já exclui animação (ver `buscar-tmdb`): pedir
  // Animação ali seria `with_genres=16` e `without_genres=16` na mesma
  // pergunta, que não tem resposta.
  if (tipo === "dorama" && chave === chaveDeGenero("Animação")) return null;
  const par = DO_TMDB.get(chave);
  if (!par) return null;
  return tipo === "filme" ? par[0] : par[1];
}

// ---------- os gêneros do catálogo oferecidos como tag (Passo 9h, ADR 0034) ----------
// O `aOferecer` da web, conferido por vetor: o que a fonte devolveu, em
// português, menos o que a pessoa já tem nas tags — sem diferenciar
// maiúscula, acento nem espaço (quem digitou "ação" não recebe "Ação" de
// novo) — e sem repetir dois que traduzem igual.
export function aOferecer(
  generos: readonly (string | null | undefined)[] | null | undefined,
  tagsAtuais: readonly (string | null | undefined)[] | null | undefined
): string[] {
  const jaTem = new Set((tagsAtuais ?? []).map(chaveDeGenero).filter(Boolean));
  const saida: string[] = [];
  for (const g of generos ?? []) {
    const pt = emPortugues(g);
    const chave = chaveDeGenero(pt);
    if (!pt || !chave || jaTem.has(chave)) continue;
    jaTem.add(chave);
    saida.push(pt);
  }
  return saida;
}
