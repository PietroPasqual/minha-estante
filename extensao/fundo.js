// ---------- Estanty — marcar capítulo ----------
// Um clique no botão (ou Alt+Shift+E) abre o Estanty numa aba ao lado com
// o TÍTULO da página em `?atualizar=`. Só isso. Quem entende o título,
// acha a obra na estante e pergunta "marcar o cap. 187?" é o site
// (`app-react/src/lib/atalhoCapitulo.js`).
//
// ---------- por que a extensão não sabe de mais nada ----------
// - Sem login aqui: quem grava é o site, com a sessão que a pessoa já tem
//   lá. A extensão não guarda token, senha nem estante.
// - Sem leitura de página: a permissão é só `activeTab`, que vale para a
//   aba em que a pessoa CLICOU, no momento do clique. Nada roda nos sites
//   de leitura, e a instalação não pede "ler seus dados em todos os sites".
// - Sem regra de site: cada site escreve o título do seu jeito, e essas
//   regras mudam. Morando no site, uma correção é um deploy, e não uma
//   versão nova em três lojas.
//
// O que sai daqui: o título da aba, e só ao clicar. O endereço da página
// de leitura NÃO vai junto.

const api = globalThis.browser ?? globalThis.chrome;
const SITE = "https://estanty.com.br/";
const TITULO_MAXIMO = 200;

api.action.onClicked.addListener((aba) => {
  const destino = new URL(SITE);
  const titulo = (aba.title || "").replace(/\s+/g, " ").trim().slice(0, TITULO_MAXIMO);
  if (titulo) destino.searchParams.set("atualizar", titulo);
  const nova = { url: destino.toString() };
  if (typeof aba.index === "number") nova.index = aba.index + 1;
  if (typeof aba.id === "number") nova.openerTabId = aba.id;
  api.tabs.create(nova);
});
