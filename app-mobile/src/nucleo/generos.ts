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
