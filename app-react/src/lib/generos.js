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

  // ---------- o Trakt traz gênero de FILME, que faltava ----------
  // Os dois catálogos de cima são de quadrinho e animação, e a lista
  // deles reflete isso: "Mecha" e "Isekai" existem, "Documentário" e
  // "Faroeste" não. O Trakt (série, dorama e filme) fala de outra
  // prateleira, e sem estas linhas uma obra importada de lá chegaria com
  // as tags "documentary" e "western" em inglês — que é exatamente a
  // estante bilíngue que o comentário do topo deste arquivo existe para
  // evitar.
  //
  // O hífen do Trakt ("science-fiction") já virou espaço no
  // lib/trakt.js: a chave do mapa continua sendo a grafia com espaço,
  // que é a do AniList e a do MangaDex.
  animation: "Animação",
  biography: "Biografia",
  disaster: "Catástrofe",
  documentary: "Documentário",
  eastern: "Oriental",
  family: "Família",
  "fan film": "Fan film",
  "film noir": "Film noir",
  holiday: "Fim de ano",
  indie: "Indie",
  musical: "Musical",
  road: "Road movie",
  short: "Curta",
  "sporting event": "Evento esportivo",
  war: "Guerra",
  western: "Faroeste",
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

// ---------- e o caminho de volta para o TMDB, que fala por NÚMERO ----------
// Série, dorama e filme não vivem no AniList (ele é catálogo de animação
// japonesa), e por isso ficavam fora da recomendação inteira. Quem cobre
// os três é o TMDB — e lá o gênero não é texto: é um id numérico, e os
// ids de FILME e de SÉRIE são listas diferentes.
//
// "Ação" é 28 em filme; em série ela nem existe sozinha — o TMDB junta
// em "Action & Adventure" (10759). "Terror" tem 27 em filme e NADA em
// série: seriado de terror é catalogado em Mistério lá. Por isso o mapa
// tem duas colunas, e `null` onde o TMDB não tem equivalente honesto —
// devolver o id errado encheria a lista de coisa fora do gênero pedido.
//
// A lista é fechada e estável (o TMDB publica as duas em
// /genre/movie/list e /genre/tv/list) — por isso mora aqui, escrita, em
// vez de custar uma requisição por abertura da aba.
// As chaves passam pelo `chaveDeGenero` na construção, e não estão
// escritas sem acento aqui: a busca normaliza (tira acento, baixa a
// caixa), e um mapa com "ação" literal nunca seria encontrado por uma
// chave "acao". Escrever com acento e normalizar UMA vez mantém a
// tabela legível e a busca correta — foi assim que "Ação" voltava nula.
const DO_TMDB = new Map(
  [
    //                  filme  série
    ["ação", [28, 10759]],
    ["aventura", [12, 10759]],
    ["comédia", [35, 35]],
    ["drama", [18, 18]],
    ["fantasia", [14, 10765]],
    ["terror", [27, null]],
    ["mistério", [9648, 9648]],
    ["romance", [10749, null]],
    ["ficção científica", [878, 10765]],
    ["crime", [80, 80]],
    ["histórico", [36, null]],
    ["música", [10402, null]],
    ["suspense", [53, null]],
    ["família", [10751, 10751]],
    ["guerra", [10752, 10768]],
    ["faroeste", [37, 37]],
    ["animação", [16, 16]],
    ["documentário", [99, 99]],
  ].map(([nome, ids]) => [chaveDeGenero(nome), ids])
);

/**
 * O id do gênero no TMDB, ou `null` quando ele não tem equivalente
 * naquele catálogo — "Terror" em série é o caso: pedir o id errado
 * traria uma lista que não é do gênero pedido.
 *
 * @param {string} portugues  o gênero como o app escreve
 * @param {"filme"|"serie"|"dorama"} tipo
 * @returns {number|null}
 */
export function generoDoTmdb(portugues, tipo) {
  const chave = chaveDeGenero(portugues);
  // ---------- dorama não tem gênero "Animação" ----------
  // A descoberta de dorama pede live-action (ela exclui o gênero 16 do
  // TMDB — ver `buscar-tmdb`), então pedir Animação junto seria mandar
  // `with_genres=16` e `without_genres=16` na mesma consulta: uma
  // pergunta que não pode ter resposta. Vazio ali chega à tela como
  // "você já tem (ou já dispensou)", que é a frase errada — pergunta
  // impossível não é ausência de candidato.
  //
  // `null` é o que a tela já sabe tratar: o tipo entra em
  // `tiposSemPergunta` e ela diz que não houve o que perguntar.
  if (tipo === "dorama" && chave === chaveDeGenero("Animação")) return null;
  const par = DO_TMDB.get(chave);
  if (!par) return null;
  // Dorama é série no TMDB — o que o separa é o país de origem, e isso
  // é filtro de outra natureza (ver `descobrirNoTmdb`).
  return tipo === "filme" ? par[0] : par[1];
}
