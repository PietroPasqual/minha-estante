// ---------- Consultas de mídia ----------
// Wrapper seguro em volta do matchMedia. Centraliza as três consultas
// que o app usa e nunca lança: se o ambiente não tiver matchMedia, cai
// no padrão em vez de derrubar o componente que está renderizando.

const consultar = (query, padrao = false) => {
  try {
    return window.matchMedia(query).matches;
  } catch (e) {
    return padrao;
  }
};

export const ehCelular = () => consultar("(max-width: 559px)");

export const prefereMenosMovimento = () => consultar("(prefers-reduced-motion: reduce)");

export const prefereTemaEscuro = () => consultar("(prefers-color-scheme: dark)");

// Aparelho de toque — o que importa aqui é ter TECLADO NA TELA, não o
// tamanho. Um tablet deitado passa dos 559px do `ehCelular` e mesmo
// assim abre teclado por cima de metade da página.
export const ehToque = () => consultar("(pointer: coarse)");

// ---------- autoFocus que não abre o teclado sem ser chamado ----------
// Espalhado no JSX como `{...focoAutomatico()}`.
//
// No computador, focar o primeiro campo de um formulário longo é gentil:
// dá para sair digitando. No celular é o contrário — o teclado sobe junto
// com a folha e come metade da tela, e no formulário de Nova obra ele
// cobre justamente os chips de tipo de mídia, que é a PRIMEIRA escolha a
// fazer. A pessoa tem de fechar o teclado antes de começar.
//
// Devolve um objeto para espalhar, e não um booleano, porque
// `autoFocus={false}` e a ausência do atributo não são a mesma coisa em
// todo navegador.
export const focoAutomatico = () => (ehToque() ? {} : { autoFocus: true });

// ---------- Ainda há conteúdo para o lado? ----------
// Pura, e recebe os três números em vez do elemento, para poder ser
// testada sem DOM — em jsdom toda medida de rolagem é zero, e um teste
// que perguntasse ao elemento passaria vazio.
//
// A folga de 1px não é preciosismo: com zoom do navegador, `scrollLeft`
// vira fracionário e `esquerda + visível` fica um triz abaixo do total
// mesmo com a faixa no fim. Sem ela, o esmaecido nunca sumiria.
export const haMaisAoLado = ({ scrollLeft = 0, clientWidth = 0, scrollWidth = 0 } = {}) =>
  scrollWidth - clientWidth - scrollLeft > 1;
