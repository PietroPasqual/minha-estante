// ---------- Rótulos de lista, sem empate ----------
// Em arquivo próprio e não dentro do `Escolha.jsx`: aquele arquivo
// exporta um COMPONENTE, e misturar função e componente no mesmo módulo
// quebra o recarregamento rápido do Vite (o lint avisa).

/**
 * Rótulos únicos para uma lista de nomes.
 *
 * ---------- por que isto existe ----------
 * O `Escolha` conversa por TEXTO: ele devolve a string escolhida, e quem
 * chama converte de volta em id. Dois títulos iguais na estante — e eles
 * existem: "Frieren" e a segunda temporada dela, um mangá e o anime do
 * mesmo nome — fariam o `indexOf` achar sempre o primeiro, e escolher o
 * segundo gravaria o primeiro em silêncio.
 *
 * O sufixo é feio de propósito: ele só aparece quando há empate, e aí
 * ele é a única coisa que distingue as duas linhas.
 *
 * @param {string[]} nomes
 * @returns {string[]}
 */
export function rotulosUnicos(nomes) {
  const vistos = new Map();
  return nomes.map((n) => {
    const nome = String(n ?? "");
    const vez = (vistos.get(nome) || 0) + 1;
    vistos.set(nome, vez);
    return vez === 1 ? nome : `${nome} (${vez})`;
  });
}
