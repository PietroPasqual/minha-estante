// ---------- o link da obra: o que se abre, e o que só se mostra ----------
// O card põe o texto cru do campo no `href`. Na sessão de leitura isso
// não serve: "Abrir em <host> ↗" é uma PROMESSA de levar a pessoa ao
// lugar onde ela lê, e um link sem `https://` vira endereço relativo ao
// próprio Estanty ("estanty.app/mangadex.org/…"), enquanto um texto como
// "Netflix" ou "a banca da esquina" nem é endereço.
//
// A regra é a do app (app-mobile/src/nucleo/edicao.ts, `urlDoLink`), e
// as duas telas oferecem o botão nos mesmos casos:
//
// - http(s) abre como está;
// - um domínio sem esquema ("mangadex.org/title/…") abre com https://;
// - o resto é texto: não vira botão nenhum.
//
// Mora num arquivo próprio, e não no helpers.js, porque só a sessão usa:
// assim ele viaja no pedaço adiado dela, e não na entrada do site.
const DOMINIO = /^[a-z0-9-]+(\.[a-z0-9-]+)+(?::\d+)?(?:[/?#]|$)/i;

export function urlDoLink(link) {
  const limpo = String(link ?? "").trim();
  if (!limpo || /\s/.test(limpo)) return null;
  if (/^https?:\/\//i.test(limpo)) {
    try {
      new URL(limpo);
      return limpo;
    } catch {
      return null;
    }
  }
  return DOMINIO.test(limpo) ? `https://${limpo}` : null;
}
