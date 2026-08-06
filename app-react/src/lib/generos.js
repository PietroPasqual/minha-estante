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
};

export const emPortugues = (g) =>
  MAPA[
    String(g || "")
      .trim()
      .toLowerCase()
  ] || g;

// Gêneros que ainda não estão nas tags da pessoa. Compara sem diferenciar
// maiúscula nem espaço em volta, porque quem digitou "ação" à mão não
// deveria receber "Ação" de novo como novidade.
export function aOferecer(generos, tagsAtuais) {
  const jaTem = new Set(
    (tagsAtuais || []).map((t) => String(t).trim().toLowerCase()).filter(Boolean)
  );
  const saida = [];
  for (const g of generos || []) {
    const pt = emPortugues(g);
    const chave = String(pt).trim().toLowerCase();
    if (!chave || jaTem.has(chave)) continue;
    jaTem.add(chave); // dois gêneros que traduzem igual não repetem
    saida.push(pt);
  }
  return saida;
}
