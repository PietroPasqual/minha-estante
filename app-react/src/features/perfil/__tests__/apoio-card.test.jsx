import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";

const copiarTexto = vi.fn(async () => true);
const mostrarToast = vi.fn();

vi.mock("../../../lib/navegador", () => ({ copiarTexto: (...a) => copiarTexto(...a) }));
vi.mock("../../../store/useStore", () => ({ useStore: (sel) => sel({ mostrarToast }) }));

// ---------- a configuração é lida na importação ----------
// `PIX` e `APOIO_URL` são constantes de módulo (leem
// `import.meta.env` uma vez), então cada cenário precisa de um módulo
// novo. `resetModules` + `import()` dinâmico fazem isso; um `vi.mock`
// estático não daria, porque o valor já teria sido lido.
const montar = async (env) => {
  vi.resetModules();
  vi.doMock("../../../lib/apoio", async () => {
    const { linkValido } = await vi.importActual("../../../lib/apoio");
    const PIX = env.pix || "";
    const APOIO_URL = env.url || "";
    return { PIX, APOIO_URL, linkValido, temApoio: () => Boolean(PIX) || linkValido(APOIO_URL) };
  });
  const { default: ApoioCard } = await import("../ApoioCard");
  return render(<ApoioCard />);
};

beforeEach(() => {
  copiarTexto.mockClear();
  mostrarToast.mockClear();
});
afterEach(cleanup);

// ---------- sem configuração, o cartão não existe ----------
// Um cartão "Apoiar" com a chave vazia seria pior que não ter cartão:
// alguém copiaria um texto que não é chave nenhuma. É também o estado de
// quem clonar o repositório.
describe("sem nada configurado", () => {
  it("não desenha coisa alguma", async () => {
    const { container } = await montar({});
    expect(container.innerHTML).toBe("");
  });

  it("um link que não é https não conta como configuração", async () => {
    const { container } = await montar({ url: "http://sem-cadeado.exemplo" });
    expect(container.innerHTML).toBe("");
  });

  it("texto solto no lugar do link também não", async () => {
    const { container } = await montar({ url: "ko-fi.com/fulano" });
    expect(container.innerHTML).toBe("");
  });
});

describe("com a chave Pix", () => {
  it("mostra a chave inteira, para conferir antes de pagar", async () => {
    await montar({ pix: "estanty@exemplo.com" });
    expect(screen.getByLabelText("Chave Pix").value).toBe("estanty@exemplo.com");
  });

  // `readOnly`, e não `disabled`: campo desabilitado não deixa nem
  // selecionar o texto, e selecionar à mão é o plano B de quem está num
  // navegador que barra a área de transferência.
  it("a chave dá para selecionar à mão", async () => {
    await montar({ pix: "estanty@exemplo.com" });
    const campo = screen.getByLabelText("Chave Pix");
    expect(campo.readOnly).toBe(true);
    expect(campo.disabled).toBe(false);
  });

  it("o botão copia a chave", async () => {
    await montar({ pix: "estanty@exemplo.com" });
    fireEvent.click(screen.getByRole("button", { name: /copiar/i }));
    await waitFor(() => expect(copiarTexto).toHaveBeenCalledWith("estanty@exemplo.com"));
    expect(mostrarToast).toHaveBeenCalledWith("Chave Pix copiada!");
  });

  // Navegador que barra a área de transferência não pode deixar a pessoa
  // achando que copiou: o aviso precisa mandá-la para o plano B.
  it("falhando ao copiar, aponta o caminho de mão", async () => {
    copiarTexto.mockResolvedValueOnce(false);
    await montar({ pix: "estanty@exemplo.com" });
    fireEvent.click(screen.getByRole("button", { name: /copiar/i }));
    await waitFor(() =>
      expect(mostrarToast).toHaveBeenCalledWith(expect.stringMatching(/selecione/i))
    );
  });

  it("sem link externo, não aparece botão de link", async () => {
    await montar({ pix: "estanty@exemplo.com" });
    expect(screen.queryByRole("link")).toBeNull();
  });
});

describe("com o link externo", () => {
  it("abre em outra aba, sem dar acesso a esta", async () => {
    await montar({ url: "https://ko-fi.com/fulano" });
    const link = screen.getByRole("link");
    expect(link.getAttribute("href")).toBe("https://ko-fi.com/fulano");
    expect(link.getAttribute("target")).toBe("_blank");
    // sem `noopener` a página aberta alcança a `window.opener` e pode
    // trocar o endereço desta aba por trás
    expect(link.getAttribute("rel")).toContain("noopener");
  });

  it("sem Pix, não aparece campo de chave", async () => {
    await montar({ url: "https://ko-fi.com/fulano" });
    expect(screen.queryByLabelText("Chave Pix")).toBeNull();
  });

  it("os dois juntos aparecem juntos", async () => {
    await montar({ pix: "estanty@exemplo.com", url: "https://ko-fi.com/fulano" });
    expect(screen.getByLabelText("Chave Pix")).toBeTruthy();
    expect(screen.getByRole("link")).toBeTruthy();
  });
});
