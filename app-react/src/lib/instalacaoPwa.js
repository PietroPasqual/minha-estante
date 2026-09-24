let pedido = null;
let iniciado = false;
const ouvintes = new Set();

const estaInstalado = () =>
  Boolean(
    globalThis.matchMedia?.("(display-mode: standalone)")?.matches ||
    globalThis.navigator?.standalone
  );

const estado = () => ({ instalado: estaInstalado(), disponivel: Boolean(pedido) });
const avisar = () => ouvintes.forEach((ouvir) => ouvir(estado()));

export function iniciarInstalacaoPwa() {
  if (iniciado || typeof window === "undefined") return;
  iniciado = true;
  window.addEventListener("beforeinstallprompt", (evento) => {
    evento.preventDefault();
    pedido = evento;
    avisar();
  });
  window.addEventListener("appinstalled", () => {
    pedido = null;
    avisar();
  });
}

export function observarInstalacaoPwa(ouvir) {
  ouvintes.add(ouvir);
  ouvir(estado());
  return () => ouvintes.delete(ouvir);
}

export async function pedirInstalacaoPwa() {
  if (estaInstalado()) return { instalado: true, disponivel: false };
  if (!pedido) return { instalado: false, disponivel: false };
  const atual = pedido;
  await atual.prompt();
  const escolha = await atual.userChoice;
  if (escolha?.outcome === "accepted") pedido = null;
  avisar();
  return estado();
}
