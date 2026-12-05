// ---------- as opções: que endereço a extensão abre ----------
// SITE_PADRAO e siteValido vêm do `site.js`, carregado antes.
const api = globalThis.browser ?? globalThis.chrome;

const form = document.getElementById("opcoes");
const campo = document.getElementById("site");
const aviso = document.getElementById("aviso");

function mostrar(site, mensagem) {
  campo.value = site;
  campo.removeAttribute("aria-invalid");
  aviso.textContent = mensagem;
}

api.storage.sync
  .get({ site: SITE_PADRAO })
  .then(({ site }) => mostrar(siteValido(site) ?? SITE_PADRAO, ""))
  .catch(() => mostrar(SITE_PADRAO, ""));

form.addEventListener("submit", async (evento) => {
  evento.preventDefault();
  const site = siteValido(campo.value);
  if (!site) {
    campo.setAttribute("aria-invalid", "true");
    aviso.textContent = "Esse endereço não serve: use https://… (ou http://localhost para testar).";
    campo.focus();
    return;
  }
  await api.storage.sync.set({ site });
  mostrar(site, `Salvo. O próximo clique abre ${site}`);
});

document.getElementById("padrao").addEventListener("click", async () => {
  await api.storage.sync.remove("site");
  mostrar(SITE_PADRAO, "De volta ao endereço padrão.");
});
