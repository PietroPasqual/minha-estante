// ---------- Arquivar obras ----------
// Obra abandonada que você não quer excluir nem ver na lista.
// Feito com uma tag reservada, para não precisar de coluna nova no banco.
// A tag é escondida da barra de tags e dos selos do card.

export const TAG_ARQUIVO = "_arquivada";

export const estaArquivada = (obra) => (obra.tags || []).includes(TAG_ARQUIVO);

// Tags visíveis: a reservada nunca aparece na interface.
export const tagsVisiveis = (obra) =>
  (obra.tags || []).filter((t) => t !== TAG_ARQUIVO);

export function alternarArquivo(obra) {
  const tags = obra.tags || [];
  return estaArquivada(obra)
    ? tags.filter((t) => t !== TAG_ARQUIVO)
    : [...tags, TAG_ARQUIVO];
}
