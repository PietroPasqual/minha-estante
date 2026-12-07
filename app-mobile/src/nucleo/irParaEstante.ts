import { nomeDeGenero } from "@/nucleo/generos";

// ---------- o gráfico vira porta da estante (features/stats/irParaEstante.js) ----------
// Tocar numa barra de nota ou num gênero abre a Estante já filtrada, começando
// de filtros limpos: o resultado é exatamente o que o gráfico diz.
//
// As tags cruas que viram aquele gênero: "Ação", "acao" e "Action" são um
// gênero só na estatística, e o filtro precisa pegar todas as grafias que
// existem na estante. O filtro por tag do app compara em minúsculas, então a
// lista leva uma grafia por minúscula distinta.
export function tagsDoGenero(
  obras: readonly { tags?: readonly string[] | null }[],
  genero: string
): string[] {
  const vistas = new Set<string>();
  const saida: string[] = [];
  for (const o of obras) {
    for (const t of o.tags ?? []) {
      if (nomeDeGenero(t) !== genero) continue;
      const chave = t.trim().toLowerCase();
      if (vistas.has(chave)) continue;
      vistas.add(chave);
      saida.push(t.trim());
    }
  }
  return saida;
}

export type PedidoDaEstante = { tags?: readonly string[]; notaMin?: number };

// O pedido viaja como parâmetros de rota (texto). `vez` muda a cada pedido:
// sem ele, tocar duas vezes na mesma barra não mudaria nada para a Estante, que
// já estaria com aqueles parâmetros, e o filtro que a pessoa tirou à mão não
// voltaria.
export type ParamsDaEstante = { filtroTags?: string; filtroNota?: string; vez: string };

export function paramsParaEstante(p: PedidoDaEstante, agora: number = Date.now()): ParamsDaEstante {
  return {
    ...(p.tags?.length ? { filtroTags: JSON.stringify(p.tags) } : {}),
    ...(p.notaMin ? { filtroNota: String(p.notaMin) } : {}),
    vez: String(agora),
  };
}

export function pedidoDosParams(params: {
  filtroTags?: string | string[];
  filtroNota?: string | string[];
}): PedidoDaEstante | null {
  const um = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const tagsBrutas = um(params.filtroTags);
  const notaBruta = um(params.filtroNota);
  let tags: string[] = [];
  if (tagsBrutas) {
    try {
      const lido: unknown = JSON.parse(tagsBrutas);
      if (Array.isArray(lido)) tags = lido.filter((t): t is string => typeof t === "string");
    } catch {
      tags = [];
    }
  }
  const nota = Number(notaBruta);
  const notaMin = Number.isFinite(nota) && nota > 0 && nota <= 10 ? nota : 0;
  if (!tags.length && !notaMin) return null;
  return { ...(tags.length ? { tags } : {}), ...(notaMin ? { notaMin } : {}) };
}
