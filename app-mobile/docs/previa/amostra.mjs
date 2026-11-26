// Dados de exemplo para as prévias (site e app). Nada aqui é de ninguém.
const CORES = [
  ["#1f3b73", "#55b0d6"], ["#5a1d2d", "#d6455b"], ["#2b4a2b", "#8bc34a"],
  ["#3b2a5a", "#a77bea"], ["#4a3412", "#f5b94a"], ["#123a3b", "#21b8be"],
  ["#40201a", "#ff7a59"], ["#202020", "#b9c0cc"],
];
export const capa = (_titulo, n) => `http://localhost:8092/${n}.svg`;
export function capaSvg(titulo, n) {
  const [a, b] = CORES[n % CORES.length];
  const palavras = titulo.split(" ").slice(0, 3);
  const linhas = palavras.map((p, i) => `<text x="16" y="${190 + i * 34}" font-family="Impact, Anton, sans-serif" font-size="30" fill="#fff">${p.replace(/&/g, "&amp;").replace(/</g, "")}</text>`).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="300" viewBox="0 0 200 300"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="200" height="300" fill="url(#g)"/><circle cx="150" cy="70" r="46" fill="rgba(255,255,255,0.18)"/>${linhas}</svg>`;
  return "data:image/svg+xml;utf8," + encodeURIComponent(svg);
}
// [nome, tipo, status, cap, total, favorita, comCapa, serie, temporada]
export const OBRAS = [
  ["Eleceed", "manga", "lendo", 26, 421, true, true, null, null],
  ["Bleach", "anime", "finalizado", 366, 366, false, true, "Bleach", null],
  ["BLEACH: Thousand-Year Blood War", "anime", "lendo", 6, 13, false, true, "Bleach", null],
  ["Bleach (mangá)", "manga", "finalizado", 686, 686, false, true, "Bleach", null],
  ["JoJo's Bizarre Adventure: Steel Ball Run", "manga", "finalizado", 95, 95, true, true, null, null],
  ["Gigantes de Aço", "filme", "finalizado", 127, 127, false, false, null, null],
  ["Gavião Arqueiro", "serie", "finalizado", 6, 6, false, false, null, 1],
  ["Tensei Shitara Slime datta Ken", "manga", "lendo", 2, 106, false, true, null, null],
  ["Lanternas", "serie", "em_pausa", 3, 8, false, false, null, 1],
  ["Secretly More Powerful than the Hero", "manga", "comecar", 0, null, false, false, null, null],
  ["The Warrior's Ballad", "manga", "lendo", 1, null, false, true, null, null],
  ["Reincarnation of the Veteran Soldier", "manga", "lendo", 6, null, false, true, null, null],
  ["Lord Hero of House Remes", "manga", "lendo", 3, null, false, false, null, null],
  ["Black Clover", "manga", "finalizado", 383, 383, false, true, null, null],
  ["Frieren: Beyond Journey's End", "anime", "finalizado", 28, 28, true, true, null, null],
  ["Chainsaw Man", "manga", "dropado", 50, null, false, true, null, null],
  ["Solo Leveling", "manga", "comecar", 0, 200, false, true, null, null],
];
