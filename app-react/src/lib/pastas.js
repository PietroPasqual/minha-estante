import { estaArquivada } from "./arquivo";

// A união inclui as pastas antigas, inclusive as usadas só no arquivo.
// O nome continua sendo a chave exata de obras.serie e colecoes.nome.
export function nomesDasPastas(obras, colecoes) {
  return [
    ...new Set(
      [...(colecoes || []).map((c) => c.nome), ...(obras || []).map((o) => o.serie)].filter(
        (nome) => typeof nome === "string" && nome.trim()
      )
    ),
  ].sort((a, b) => a.localeCompare(b));
}

// IDs removidos são ignorados; obras que chegaram depois ficam no fim,
// em A–Z. Sem ordem salva, conserva o comportamento das pastas antigas.
export function ordenarObrasDaPasta(obras, ordem = []) {
  const posicoes = new Map();
  (Array.isArray(ordem) ? ordem : []).forEach((id, i) => {
    if (!posicoes.has(id)) posicoes.set(id, i);
  });
  return [...obras].sort(
    (a, b) =>
      (posicoes.get(a.id) ?? Infinity) - (posicoes.get(b.id) ?? Infinity) ||
      a.name.localeCompare(b.name) ||
      String(a.id).localeCompare(String(b.id))
  );
}

export function obrasDaPasta(obras, serie, mostrarArquivadas = false, ordem = []) {
  return ordenarObrasDaPasta(
    obras.filter((obra) => obra.serie === serie && estaArquivada(obra) === mostrarArquivadas),
    ordem
  );
}

// A preferência muda somente as capas visíveis; a ordem de leitura é independente.
// Completa o leque com as demais obras e ignora IDs removidos ou filtrados.
export function capasDaPasta(membros, preferidas = []) {
  const porId = new Map(membros.map((o) => [o.id, o]));
  const ids = [
    ...new Set([...(Array.isArray(preferidas) ? preferidas : []), ...membros.map((o) => o.id)]),
  ];
  return ids
    .filter((id) => porId.has(id))
    .slice(0, 3)
    .map((id) => porId.get(id));
}

// ---------- Pilhas de coleção ----------
// Duas ou mais obras com o mesmo nome de pasta viram uma pilha só na
// estante; obra sozinha na coleção continua aparecendo como obra.
// Com os nomes cadastrados, a pasta existe com qualquer quantidade.
// Vazias aparecem somente quando a tela pede, sem mascarar filtros.
// Estava dentro do componente da lista, onde só dava para conferir
// abrindo a tela — e é a regra que decide o que a pessoa vê.

export function agruparEmPastas(lista, nomes = [], exibirVazias = false) {
  const cadastradas = new Set(nomes);
  const porSerie = new Map();
  (lista || []).forEach((it) => {
    if (!it.serie) return;
    if (!porSerie.has(it.serie)) porSerie.set(it.serie, []);
    porSerie.get(it.serie).push(it);
  });

  const vistos = new Set();
  const saida = [];
  (lista || []).forEach((it) => {
    if (it.serie && (cadastradas.has(it.serie) || porSerie.get(it.serie).length >= 2)) {
      // a pilha entra na posição da primeira obra dela, para respeitar
      // a ordenação escolhida (recentes, A–Z…)
      if (vistos.has(it.serie)) return;
      vistos.add(it.serie);
      saida.push({ tipo: "pasta", serie: it.serie, membros: porSerie.get(it.serie) });
    } else {
      saida.push({ tipo: "obra", it });
    }
  });
  if (exibirVazias) {
    nomes.forEach((serie) => {
      if (!vistos.has(serie) && !porSerie.has(serie)) {
        vistos.add(serie);
        saida.push({ tipo: "pasta", serie, membros: [] });
      }
    });
  }
  return saida;
}
