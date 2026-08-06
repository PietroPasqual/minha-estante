// ---------- Arquivar obras ----------
// Obra abandonada que você não quer excluir nem ver na lista.
// Feito com uma tag reservada, para não precisar de coluna nova no banco.
// A tag é escondida da barra de tags e dos selos do card.

export const TAG_ARQUIVO = "_arquivada";

export const estaArquivada = (obra) => (obra.tags || []).includes(TAG_ARQUIVO);

// ---------- As obras que contam para o app ----------
// Tudo menos as arquivadas. Kanban, roleta, estatísticas, Wrapped e
// trilha usam esta lista; só a tela de Arquivo enxerga as arquivadas.
//
// Existia em DOIS lugares: `store.obrasAtivas()` e o hook
// `useObrasAtivas`. Só o teste usava a do store — nenhum componente —
// e ela recriava o array a cada chamada, então quem a usasse por engano
// perderia a memoização sem perceber. A regra mora aqui; o hook
// memoiza para a tela, o store chama direto.
export const soAtivas = (obras) => (obras || []).filter((o) => !estaArquivada(o));

// Tags visíveis: a reservada nunca aparece na interface.
export const tagsVisiveis = (obra) =>
  (obra.tags || []).filter((t) => t !== TAG_ARQUIVO);

export function alternarArquivo(obra) {
  const tags = obra.tags || [];
  return estaArquivada(obra)
    ? tags.filter((t) => t !== TAG_ARQUIVO)
    : [...tags, TAG_ARQUIVO];
}
