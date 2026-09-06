// ---------- o estado da mensagem da entrada, como dado ----------
// Arquivo separado do componente de propósito: o `react-refresh` avisa,
// com razão, que um módulo que exporta componente E função perde o
// recarregamento a quente. O porquê de a mensagem ter estado — e não ser
// uma string solta — está no `MensagemDaEntrada.jsx`, que é quem desenha.

/** Erro que impede: interrompe a leitura. */
export const erroDeEntrada = (texto) => ({ tipo: "err", texto });
/** Deu certo — e no cadastro é o fim do caminho dentro do app. */
export const okDeEntrada = (texto) => ({ tipo: "ok", texto });
/** "Estou trabalhando": anunciado sem interromper. */
export const trabalhandoNaEntrada = (texto) => ({ tipo: "trabalhando", texto });
