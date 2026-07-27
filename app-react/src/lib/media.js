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
