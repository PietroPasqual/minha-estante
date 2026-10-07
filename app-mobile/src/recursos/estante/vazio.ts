import { contarFiltros, type Criterios } from "@/nucleo/filtros";
import type { Obra } from "@/recursos/estante/repositorio";

// ---------- o que a Estante diz quando não há nada a mostrar ----------
// A ordem importa: estante vazia de verdade ensina a adicionar; filtro
// que não acha nada diz que é o filtro; e a aba Favoritos ensina a marcar,
// porque até o Passo 9a não havia como (ADR 0027).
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
}): string | null {
  if (carregando || visiveis.length > 0) return null;
  if (todas.length === 0)
    return "Estante vazia. Toque no + vermelho, no canto, para pôr a primeira obra.";
  if (criterios.mostrarArquivadas) return "Nenhuma obra arquivada com esses filtros.";
  if (contarFiltros(criterios) > 0) return "Nada encontrado com esses filtros.";
  if (criterios.aba === "favoritos")
    return "Nenhum favorito ainda. Toque na estrela de uma obra para marcá-la.";
  return "Nada por aqui ainda.";
}
