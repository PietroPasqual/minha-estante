// ---------- a extensão inteira ----------
// Um clique (no ícone, no atalho Alt+Shift+E ou no menu do botão
// direito) abre o Estanty numa aba ao lado com `?atualizar=<texto>`. O
// texto é o título da aba — ou o trecho selecionado, quando a pessoa
// escolhe "Marcar “…” no Estanty" com algo marcado na página.
//
// Quem entende o texto, acha a obra e PERGUNTA antes de gravar é o site
// (`app-react/src/lib/atalhoCapitulo.js`). A extensão não lê página, não
// guarda sessão e não fala com servidor nenhum: só abre uma aba.

const api = globalThis.browser ?? globalThis.chrome;

// O `site.js` define SITE_PADRAO e siteValido. No Firefox ele já veio
// antes deste arquivo (`background.scripts`); no service worker do
// Chrome, entra aqui.
if (typeof siteValido !== "function") importScripts("site.js");

const TITULO_MAXIMO = 200;
const MENU_PAGINA = "estanty-pagina";
const MENU_SELECAO = "estanty-selecao";

async function siteEscolhido() {
  try {
    const { site } = await api.storage.sync.get({ site: SITE_PADRAO });
    return siteValido(site) ?? SITE_PADRAO;
  } catch {
    return SITE_PADRAO;
  }
}

async function abrirNoEstanty(texto, aba) {
  const destino = new URL(await siteEscolhido());
  const limpo = String(texto || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, TITULO_MAXIMO);
  if (limpo) destino.searchParams.set("atualizar", limpo);
  const nova = { url: destino.toString() };
  if (typeof aba?.index === "number") nova.index = aba.index + 1;
  if (typeof aba?.id === "number" && aba.id >= 0) nova.openerTabId = aba.id;
  return api.tabs.create(nova);
}

api.action.onClicked.addListener((aba) => abrirNoEstanty(aba.title, aba));

// ---------- o menu do botão direito ----------
// Criado na instalação (e a cada atualização): o navegador guarda os
// itens enquanto o service worker dorme. O callback lê o lastError para
// que um item que já existe não vire aviso no console.
api.runtime.onInstalled.addListener(() => {
  const criar = (item) => api.contextMenus.create(item, () => void api.runtime.lastError);
  criar({
    id: MENU_PAGINA,
    title: "Marcar este capítulo no Estanty",
    contexts: ["page"],
  });
  criar({
    id: MENU_SELECAO,
    title: "Marcar “%s” no Estanty",
    contexts: ["selection"],
  });
});

api.contextMenus.onClicked.addListener((info, aba) => {
  if (info.menuItemId === MENU_SELECAO) return abrirNoEstanty(info.selectionText, aba);
  if (info.menuItemId === MENU_PAGINA) return abrirNoEstanty(aba?.title, aba);
});
