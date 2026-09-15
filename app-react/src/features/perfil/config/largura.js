// ---------- a largura em que índice e painel ficam lado a lado ----------
// A mesma do `@media (min-width: 1200px)` em que o Perfil vira grade de
// duas colunas (perfil.css): abaixo dela a aba é uma coluna e o painel
// SUBSTITUI o índice; a partir dela os dois convivem, índice à esquerda
// e painel à direita, como a tela de Configurações do X no computador.
//
// Num arquivo só porque três peças leem o número (`ConfiguracoesTab`,
// `CabecalhoPainel` e o CSS, que precisa do mesmo valor escrito à mão)
// — e um `1200` em cada uma divergiria na primeira mudança.
export const LARGURA_DUPLA = 1200;
