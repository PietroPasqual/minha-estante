import { contarFiltros, type Criterios } from "@/nucleo/filtros";
import type { Obra } from "@/recursos/estante/repositorio";

// ---------- o que a Estante diz quando não há nada a mostrar ----------
// A ordem importa: estante vazia de verdade ensina a adicionar; filtro
// que não acha nada diz que é o filtro; e a aba Favoritos ensina a marcar,
// porque até o Passo 9a não havia como (ADR 0027).
//
// Cada caso tem o título e a frase do `.empty` do site (Passo 16y, ADR
// 0074): o título diz o que está vazio, e a frase, o que fazer.
export type Vazio = { titulo: string; texto: string; rosto?: string };

// O "+" saiu do canto da lista e foi para o meio da barra de abas (ADR
// 0062); a frase dizia "no canto" desde então.
export const ESTANTE_VAZIA: Vazio = {
  titulo: "Estante vazia",
  texto: "Toque no + vermelho, no meio da barra de baixo, para pôr a primeira obra.",
};

export function mensagemDeVazio({
  carregando,
  visiveis,
  todas,
  criterios,
}: {
  carregando: boolean;
  visiveis: readonly Obra[];
  todas: readonly Obra[];
  criterios: Criterios;
}): Vazio | null {
  if (carregando || visiveis.length > 0) return null;
  if (todas.length === 0) return ESTANTE_VAZIA;
  if (criterios.mostrarArquivadas)
    return { titulo: "Arquivo vazio", texto: "Nenhuma obra arquivada com esses filtros." };
  if (contarFiltros(criterios) > 0)
    return {
      titulo: "Nada encontrado",
      texto: "Nenhuma obra com essa busca ou esses filtros.",
      rosto: "(・_・?)",
    };
  if (criterios.aba === "favoritos")
    return { titulo: "Nenhum favorito", texto: "Toque na estrela de uma obra para marcá-la." };
  return { titulo: "Nada por aqui", texto: "Nenhuma obra nesta aba ainda." };
}

export const PASTA_VAZIA: Vazio = {
  titulo: "Pasta vazia",
  texto: "Nenhuma obra nesta pasta por aqui.",
};
