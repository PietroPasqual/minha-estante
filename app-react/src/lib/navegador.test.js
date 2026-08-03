import { describe, it, expect, vi, afterEach } from "vitest";
import { compartilhar } from "./navegador";

const comNavigator = (props) => {
  const antes = { share: navigator.share, canShare: navigator.canShare };
  Object.defineProperty(navigator, "share", { value: props.share, configurable: true });
  Object.defineProperty(navigator, "canShare", { value: props.canShare, configurable: true });
  return () => {
    Object.defineProperty(navigator, "share", { value: antes.share, configurable: true });
    Object.defineProperty(navigator, "canShare", { value: antes.canShare, configurable: true });
  };
};

let restaurar = () => {};
afterEach(() => restaurar());

// Devolve o que aconteceu, e não um booleano, porque "a pessoa desistiu"
// e "o navegador não sabe fazer isso" pedem respostas diferentes na tela.
describe("compartilhar", () => {
  it("sem a API, manda usar o plano B", async () => {
    restaurar = comNavigator({ share: undefined, canShare: undefined });
    expect(await compartilhar({ url: "https://x" })).toBe("reserva");
  });

  it("com a API, compartilha", async () => {
    const share = vi.fn(async () => {});
    restaurar = comNavigator({ share, canShare: () => true });
    expect(await compartilhar({ titulo: "T", url: "https://x" })).toBe("compartilhado");
    expect(share).toHaveBeenCalledWith({ title: "T", url: "https://x" });
  });

  // fechar a folha do sistema rejeita com AbortError: tratar como falha
  // faria o app acusar erro toda vez que alguém mudasse de ideia
  it("desistir NÃO é falha", async () => {
    const erro = new Error("cancelou");
    erro.name = "AbortError";
    restaurar = comNavigator({ share: vi.fn(async () => { throw erro; }), canShare: () => true });
    expect(await compartilhar({ url: "https://x" })).toBe("cancelado");
  });

  it("erro de verdade cai para o plano B", async () => {
    restaurar = comNavigator({ share: vi.fn(async () => { throw new Error("deu ruim"); }), canShare: () => true });
    expect(await compartilhar({ url: "https://x" })).toBe("reserva");
  });

  // um navegador pode ter share e mesmo assim recusar imagem
  it("arquivo sem canShare que aceite vira reserva, sem tentar", async () => {
    const share = vi.fn(async () => {});
    restaurar = comNavigator({ share, canShare: () => false });
    const arq = new File(["x"], "a.png", { type: "image/png" });
    expect(await compartilhar({ arquivos: [arq] })).toBe("reserva");
    expect(share).not.toHaveBeenCalled();
  });

  it("campo vazio não vai no pedido", async () => {
    const share = vi.fn(async () => {});
    restaurar = comNavigator({ share, canShare: () => true });
    await compartilhar({ titulo: "", texto: null, url: "https://x", arquivos: [] });
    expect(share).toHaveBeenCalledWith({ url: "https://x" });
  });
});
