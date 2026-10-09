import { estaArquivada } from "./arquivo";
import { VAZIO } from "./helpers";

// Descreve a saída do vazio sem alterar obras, filtros ou navegação.
// A estante e a demo conectam cada ação ao seu próprio estado.
export function descreverEstanteVazia({ obras, aba, filtrando, mostrarArquivadas }) {
  if (filtrando) return { variante: "busca", acao: "limpar" };
  if (!obras.length && !mostrarArquivadas)
    return {
      titulo: "Estante vazia.",
      linha: "Adicione uma história para começar a acompanhar seu progresso.",
      variante: "status",
      acao: "adicionar",
    };

  const temObrasNaVisao = obras.some((obra) => estaArquivada(obra) === mostrarArquivadas);
  if (!temObrasNaVisao) {
    if (mostrarArquivadas)
      return {
        titulo: VAZIO.arquivo[0],
        linha: VAZIO.arquivo[1],
        variante: "arquivo",
        acao: "estante",
      };
    return {
      titulo: "Suas histórias estão no arquivo.",
      linha:
        "Abra as obras arquivadas para consultar seu progresso ou trazê-las de volta à estante.",
      variante: "arquivo",
      acao: "arquivo",
    };
  }

  const [titulo, linha] = VAZIO[aba] || VAZIO.todos;
  return {
    titulo,
    linha,
    variante: aba === "favoritos" ? "favoritos" : "status",
    acao: "todos",
  };
}
