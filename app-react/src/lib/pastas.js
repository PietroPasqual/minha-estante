// ---------- Pilhas de coleção ----------
// Duas ou mais obras com o mesmo nome de pasta viram uma pilha só na
// estante; obra sozinha na coleção continua aparecendo como obra.
// Estava dentro do componente da lista, onde só dava para conferir
// abrindo a tela — e é a regra que decide o que a pessoa vê.

export function agruparEmPastas(lista) {
  const porSerie = {};
  (lista || []).forEach((it) => {
    if (it.serie) (porSerie[it.serie] = porSerie[it.serie] || []).push(it);
  });

  const vistos = new Set();
  const saida = [];
  (lista || []).forEach((it) => {
    if (it.serie && porSerie[it.serie].length >= 2) {
      // a pilha entra na posição da primeira obra dela, para respeitar
      // a ordenação escolhida (recentes, A–Z…)
      if (vistos.has(it.serie)) return;
      vistos.add(it.serie);
      saida.push({ tipo: "pasta", serie: it.serie, membros: porSerie[it.serie] });
    } else {
      saida.push({ tipo: "obra", it });
    }
  });
  return saida;
}
