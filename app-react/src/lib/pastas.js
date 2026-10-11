import { estaArquivada } from "./arquivo";

// A pasta aberta mostra suas obras em A–Z e respeita o arquivo.
// A seleção da barra precisa escolher dentro dessa mesma lista.
export function obrasDaPasta(obras, serie, mostrarArquivadas = false) {
  return obras
    .filter((obra) => obra.serie === serie && estaArquivada(obra) === mostrarArquivadas)
    .sort((a, b) => a.name.localeCompare(b.name));
}

// ---------- Pilhas de coleção ----------
// Duas ou mais obras com o mesmo nome de pasta viram uma pilha só na
// estante; obra sozinha na coleção continua aparecendo como obra.
// Estava dentro do componente da lista, onde só dava para conferir
// abrindo a tela — e é a regra que decide o que a pessoa vê.

export function agruparEmPastas(lista) {
  const porSerie = new Map();
  (lista || []).forEach((it) => {
    if (!it.serie) return;
    if (!porSerie.has(it.serie)) porSerie.set(it.serie, []);
    porSerie.get(it.serie).push(it);
  });

  const vistos = new Set();
  const saida = [];
  (lista || []).forEach((it) => {
    if (it.serie && porSerie.get(it.serie).length >= 2) {
      // a pilha entra na posição da primeira obra dela, para respeitar
      // a ordenação escolhida (recentes, A–Z…)
      if (vistos.has(it.serie)) return;
      vistos.add(it.serie);
      saida.push({ tipo: "pasta", serie: it.serie, membros: porSerie.get(it.serie) });
    } else {
      saida.push({ tipo: "obra", it });
    }
  });
  return saida;
}
