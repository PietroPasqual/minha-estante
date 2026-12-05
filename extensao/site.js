// ---------- o endereço do Estanty ----------
// Dividido entre o `fundo.js` e a página de opções: os dois precisam da
// mesma resposta para "que endereço a extensão abre?".
//
// O padrão é o site público. As opções deixam trocar — para quem hospeda
// o próprio Estanty, ou para testar o site em `localhost` —, mas só por
// um endereço https, ou http na própria máquina. A extensão manda o
// título da aba para esse endereço: http de verdade na rede o entregaria
// em texto puro para quem estiver no caminho.

// `var` e `function`, e não `const`/`export`: este arquivo entra como
// script comum (importScripts no service worker do Chrome, `scripts` no
// fundo do Firefox, `<script>` nas opções), e o que ele define precisa
// ficar visível para o arquivo seguinte.
var SITE_PADRAO = "https://estanty.com.br/";

var LOCAIS = ["localhost", "127.0.0.1", "[::1]"];

// O endereço normalizado (sem busca, sem âncora, terminado em "/"), ou
// null se não serve.
function siteValido(texto) {
  let u;
  try {
    u = new URL(String(texto || "").trim());
  } catch {
    return null;
  }
  const local = LOCAIS.includes(u.hostname) || u.hostname.endsWith(".localhost");
  if (u.protocol !== "https:" && !(u.protocol === "http:" && local)) return null;
  if (u.username || u.password) return null;
  u.search = "";
  u.hash = "";
  if (!u.pathname.endsWith("/")) u.pathname += "/";
  return u.toString();
}
