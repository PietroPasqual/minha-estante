import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

// ---------- a ★ virou desenho, e quase sumiu de quem não vê ----------
// Apontado pelo review do Codex no PR: ao trocar o `★` de texto pelo
// `IconEstrela`, o conteúdo que os leitores de tela anunciavam passou a
// ser um SVG `aria-hidden`. Nos cards das estantes de leitura o
// marcador é um `<span>`, e a regra da ARIA proíbe dar nome ao papel
// genérico — então o `aria-label` que estava lá era ignorado, e o
// favorito simplesmente não existia na árvore de acessibilidade.
//
// A correção é `role="img"` no `<span>`: um papel que ACEITA nome. No
// botão da própria estante o problema era outro e menor — ele é
// `<button>`, que aceita nome, mas o nome caía no `title`, que é a
// última casa do algoritmo; um `aria-label` explícito não depende dela.

vi.mock("../../lib/afiliado", () => ({ linkDeCompra: () => null }));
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
      toggleFavorito: () => {},
      user: { id: "u1" },
    }),
}));

const { default: Card } = await import("../Card");

const obra = (p = {}) => ({
  id: "1",
  name: "Berserk",
  chapter: 10,
  status: "lendo",
  tipo: "manga",
  updated_at: new Date().toISOString(),
  ...p,
});

afterEach(cleanup);

describe("o botão de favoritar continua tendo nome", () => {
  it("apagado, ele convida a favoritar", () => {
    render(<Card obra={obra({ favorite: false })} />);
    expect(screen.getByRole("button", { name: "Favoritar" })).toBeTruthy();
  });

  it("aceso, ele diz o que o toque vai fazer", () => {
    render(<Card obra={obra({ favorite: true })} />);
    expect(screen.getByRole("button", { name: "Remover dos favoritos" })).toBeTruthy();
  });

  // O nome não pode depender do `title`: ele é o último recurso do
  // algoritmo, e some junto se alguém trocar o atributo por um tooltip
  // próprio.
  it("e o nome não vem do title", () => {
    const { container } = render(<Card obra={obra({ favorite: true })} />);
    const botao = container.querySelector(".fav-btn");
    expect(botao.getAttribute("aria-label")).toBe("Remover dos favoritos");
  });
});

// ---------- e o marcador estático, nas três estantes de leitura ----------
// Ele não é botão: nas telas públicas e na do amigo a ★ só INFORMA. São
// três arquivos com o mesmo `<span>`, e o defeito é invisível na tela —
// um `role` esquecido não muda um pixel. Por isso a checagem é na fonte:
// ela cobre os três de uma vez, e cobre o quarto que alguém escrever.
describe("o marcador de favorito das estantes de leitura pode ser nomeado", () => {
  const TELAS = [
    "src/features/social/EstanteAmigo.jsx",
    "src/features/publica/EstantePublica.jsx",
    "src/features/publica/ListaPublica.jsx",
  ];

  for (const tela of TELAS) {
    it(`${tela.split("/").pop()} dá um papel que aceita nome`, () => {
      const fonte = readFileSync(resolve(process.cwd(), tela), "utf8");
      const marcador = fonte.match(/<span className="fav-static"[^>]*>/);
      expect(marcador, "sumiu o marcador de favorito desta tela").toBeTruthy();
      expect(
        marcador[0],
        "um `<span>` é papel genérico, e a ARIA proíbe dar nome a ele: o `aria-label` seria ignorado"
      ).toMatch(/role="img"/);
      expect(marcador[0]).toMatch(/aria-label="Favorito"/);
    });
  }
});
