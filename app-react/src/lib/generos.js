// ---------- Gênero do catálogo, em português ----------
// AniList e MangaDex devolvem gênero em inglês, e o app é em português.
// Mostrar "Slice of Life" na lista de sugestões, e pior, oferecer isso
// como tag para alguém que escreve as próprias tags em português, deixa
// a estante bilíngue sem que ninguém tenha pedido.
//
// A lista dos dois catálogos é FECHADA e pequena (18 no AniList, ~23 no
// grupo "genre" do MangaDex), então um mapa dá conta. O que não estiver
// aqui passa como veio — é melhor um gênero em inglês do que nenhum.
//
// Alguns ficam como estão de propósito: "Mecha", "Isekai", "Ecchi" e
// "Wuxia" já são as palavras usadas em português por quem lê o gênero.
const MAPA = {
  // AniList
  action: "Ação",
  adventure: "Aventura",
  comedy: "Comédia",
  drama: "Drama",
  ecchi: "Ecchi",
  fantasy: "Fantasia",
  horror: "Terror",
  "mahou shoujo": "Garotas mágicas",
  mecha: "Mecha",
  music: "Música",
  mystery: "Mistério",
  psychological: "Psicológico",
  romance: "Romance",
  "sci-fi": "Ficção científica",
  "slice of life": "Cotidiano",
  sports: "Esportes",
  supernatural: "Sobrenatural",
  thriller: "Suspense",

  // MangaDex acrescenta estes ao grupo "genre"
  crime: "Crime",
  historical: "Histórico",
  isekai: "Isekai",
  "magical girls": "Garotas mágicas",
  medical: "Medicina",
  philosophical: "Filosófico",
  superhero: "Super-herói",
  tragedy: "Tragédia",
  wuxia: "Wuxia",
  "girls' love": "Girls' love",
  "boys' love": "Boys' love",

  // ---------- a Open Library escreve as MESMAS coisas com outras palavras ----------
  // Ela não tem lista fechada: `subject` é campo aberto de catalogação de
  // biblioteca, e um livro traz dezenas ("Fiction", "Accessible book",
  // "Protected DAISY"). O lib/openlibrary.js filtra por ESTE mapa
  // justamente para só passar o que o app entende como gênero.
  //
  // Então o que entra aqui são apenas GRAFIAS novas de gêneros que já
  // existem acima — nenhum gênero novo. Se "Science fiction" virasse uma
  // entrada própria em vez de apontar para "Ficção científica", a
  // estatística por gênero contaria o mesmo livro em duas fatias
  // conforme a fonte que o cadastrou.
  //
  // A cobertura é parcial por natureza, e isso não é defeito: vocabulário
  // aberto não se esgota em tabela. O que não for reconhecido é
  // descartado, que é melhor que virar tag de biblioteca na estante.
  "science fiction": "Ficção científica",
  "fantasy fiction": "Fantasia",
  "historical fiction": "Histórico",
  "detective and mystery stories": "Mistério",
  "adventure stories": "Aventura",
  humor: "Comédia",
  thrillers: "Suspense",
};

export const emPortugues = (g) =>
  MAPA[
    String(g || "")
      .trim()
      .toLowerCase()
  ] || g;

// ---------- A chave de comparação, uma só ----------
// "Ação", "ação", "  AÇÃO  " e "acao" são o mesmo gênero. O acento entra
// na conta porque tag é campo digitado à mão: quem escreve sem acento
// não deveria ganhar uma segunda oferta do que já tem, nem aparecer duas
// vezes na contagem por gênero.
//
// Fica aqui, e não repetida em cada função, porque "dois nomes são o
// mesmo gênero?" é UMA pergunta. Duas definições dela divergiriam no dia
// em que uma ganhasse o tratamento de acento e a outra não — que é
// exatamente o estado em que este arquivo estava.
export const chaveDeGenero = (s) =>
  String(s || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim()
    .toLowerCase();

// ---------- Nome canônico ----------
// Recebe qualquer forma (a tag da pessoa, o gênero em inglês do catálogo)
// e devolve como o app escreve, ou null se não for gênero conhecido.
//
// É isto que separa gênero de rótulo pessoal: a lista dos dois catálogos
// é FECHADA, então "reler depois" e "_arquivada" simplesmente não estão
// nela. Sem esse corte, a estatística por gênero contaria as anotações
// particulares de cada um como se fossem gênero.
const CANONICO = new Map();
for (const [ingles, portugues] of Object.entries(MAPA)) {
  CANONICO.set(chaveDeGenero(ingles), portugues);
  CANONICO.set(chaveDeGenero(portugues), portugues);
}

export const nomeDeGenero = (tag) => CANONICO.get(chaveDeGenero(tag)) || null;

// ---------- o caminho de volta: português → o nome que o AniList conhece ----------
// A recomendação parte de um gênero SEU ("você avalia bem Fantasia") e
// precisa pedir ao catálogo obras desse gênero. O AniList aceita `genre`
// como texto, mas só os DEZOITO nomes da lista fechada dele — qualquer
// outra grafia devolve zero resultado, em silêncio.
//
// Por isso a volta não é o `MAPA` invertido: metade das chaves de lá vem
// do MangaDex e da Open Library ("crime", "isekai", "science fiction"), e
// invertendo o mapa "Crime" viraria uma consulta que nunca acha nada. A
// tabela abaixo é o corte, e devolver `null` para o que está fora dela é
// o que impede a consulta inútil.
//
// A grafia vai ESCRITA, e não derivada por regra de maiúsculas: o AniList
// compara exato, e escreve "Slice of Life" com "of" minúsculo — uma regra
// de "maiúscula em toda palavra" erraria justamente nesse.
const DO_ANILIST = new Map([
  ["action", "Action"],
  ["adventure", "Adventure"],
  ["comedy", "Comedy"],
  ["drama", "Drama"],
  ["ecchi", "Ecchi"],
  ["fantasy", "Fantasy"],
  ["horror", "Horror"],
  ["mahou shoujo", "Mahou Shoujo"],
  ["mecha", "Mecha"],
  ["music", "Music"],
  ["mystery", "Mystery"],
  ["psychological", "Psychological"],
  ["romance", "Romance"],
  ["sci-fi", "Sci-Fi"],
  ["slice of life", "Slice of Life"],
  ["sports", "Sports"],
  ["supernatural", "Supernatural"],
  ["thriller", "Thriller"],
]);

export function generoDoAniList(portugues) {
  const chave = chaveDeGenero(portugues);
  if (!chave) return null;
  for (const [ingles, pt] of Object.entries(MAPA)) {
    if (DO_ANILIST.has(ingles) && chaveDeGenero(pt) === chave) return DO_ANILIST.get(ingles);
  }
  return null;
}

export const ehGenero = (tag) => nomeDeGenero(tag) !== null;

// Gêneros que ainda não estão nas tags da pessoa. Compara sem diferenciar
// maiúscula, acento nem espaço em volta, porque quem digitou "ação" à mão
// não deveria receber "Ação" de novo como novidade.
export function aOferecer(generos, tagsAtuais) {
  const jaTem = new Set((tagsAtuais || []).map(chaveDeGenero).filter(Boolean));
  const saida = [];
  for (const g of generos || []) {
    const pt = emPortugues(g);
    const chave = chaveDeGenero(pt);
    if (!chave || jaTem.has(chave)) continue;
    jaTem.add(chave); // dois gêneros que traduzem igual não repetem
    saida.push(pt);
  }
  return saida;
}
