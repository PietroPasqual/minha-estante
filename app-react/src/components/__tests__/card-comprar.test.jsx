import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";

// O `linkDeCompra` tem teste próprio (lib/afiliado.test.js). Aqui o que
// importa é o card: se ele desenha o link, e COMO desenha — porque a
// parte que não pode faltar é a declaração de que é link pago.
let link = null;
vi.mock("../../lib/afiliado", () => ({ linkDeCompra: () => link }));
vi.mock("../../store/useStore", () => ({
  useStore: (sel) =>
    sel({
      selecionadas: [],
      registrarLeitura: () => {},
      abrirForm: () => {},
      mostrarToast: () => {},
      obras: [],
      notasComunidade: {},
      alternarSelecao: () => {},
      confirmarRemocao: () => {},
      removerObra: () => {},
      atualizarObra: () => {},
      user: { id: "u1" },
    }),
}));

const { default: Card } = await import("../Card");

const obra = {
  id: "1",
  name: "Berserk",
  chapter: 10,
  status: "lendo",
  tipo: "manga",
  updated_at: new Date().toISOString(),
};

const montar = (l) => {
  link = l;
  return render(<Card obra={obra} />);
};

afterEach(cleanup);

describe("o link de compra no card", () => {
  it("não aparece quando não há link", () => {
    montar(null);
    expect(screen.queryByRole("link", { name: /comprar/i })).toBeNull();
  });

  it("aparece quando há", () => {
    montar("https://www.amazon.com.br/s?k=Berserk&tag=x-20");
    expect(screen.getByRole("link", { name: /comprar/i }).getAttribute("href")).toBe(
      "https://www.amazon.com.br/s?k=Berserk&tag=x-20"
    );
  });

  // ---------- a parte que não pode faltar ----------
  // `sponsored` é como a web diz "esta ligação é paga". Sem ele, um
  // buscador trata a indicação como recomendação espontânea — que não é.
  it("declara que é link patrocinado", () => {
    montar("https://www.amazon.com.br/s?k=Berserk&tag=x-20");
    const rel = screen.getByRole("link", { name: /comprar/i }).getAttribute("rel");
    expect(rel).toContain("sponsored");
    expect(rel).toContain("nofollow");
  });

  // O `rel` fala com máquina. Quem clica também tem direito de saber —
  // antes de clicar, não depois.
  it("diz em português que o app ganha comissão", () => {
    montar("https://www.amazon.com.br/s?k=Berserk&tag=x-20");
    const titulo = screen.getByRole("link", { name: /comprar/i }).getAttribute("title");
    expect(titulo).toMatch(/afiliado/i);
    expect(titulo).toMatch(/comiss/i);
  });

  it("abre em outra aba sem dar acesso a esta", () => {
    montar("https://www.amazon.com.br/s?k=Berserk&tag=x-20");
    const a = screen.getByRole("link", { name: /comprar/i });
    expect(a.getAttribute("target")).toBe("_blank");
    expect(a.getAttribute("rel")).toContain("noopener");
  });
});
