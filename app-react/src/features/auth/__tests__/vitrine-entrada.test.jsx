import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, screen } from "@testing-library/react";
import AuthScreen from "../AuthScreen";

vi.mock("../../../services/authService", () => ({
  login: vi.fn(async () => ({})),
  cadastrar: vi.fn(async () => ({})),
  enviarLinkDeSenha: vi.fn(async () => ({})),
  logout: vi.fn(async () => {}),
}));

// jsdom não implementa matchMedia — é por isso que lib/media.js e o
// useTelaLarga vivem dentro de try/catch. Aqui ele é montado à mão para
// poder testar os DOIS lados do piso.
function comLargura(largo) {
  window.matchMedia = (consulta) => ({
    matches: largo,
    media: consulta,
    addEventListener() {},
    removeEventListener() {},
  });
}

afterEach(() => {
  cleanup();
  delete window.matchMedia;
});

// ---------- a regra nº 1: o celular não muda ----------
// A vitrine monta um `Card` de verdade, que assina uma dúzia de campos
// da loja. Escondê-la com `display: none` deixaria tudo isso montado no
// celular, redesenhando junto, para nunca aparecer. Por isso ela é
// RENDERIZADA POR CONDIÇÃO — e é isso que este arquivo segura.
describe("a vitrine da entrada só existe no PC", () => {
  it("na tela estreita, ela não chega ao DOM", () => {
    comLargura(false);
    const { container } = render(<AuthScreen />);
    expect(container.querySelector(".auth-vitrine")).toBeNull();
    expect(container.querySelectorAll(".card")).toHaveLength(0);
  });

  it("na tela larga, ela aparece com os dois exemplos", () => {
    comLargura(true);
    const { container } = render(<AuthScreen />);
    expect(container.querySelector(".auth-vitrine")).toBeTruthy();
    expect(container.querySelectorAll(".auth-vitrine .card")).toHaveLength(2);
  });

  // Sem matchMedia nenhum (navegador antigo, ambiente de teste), cai no
  // estreito — o layout que sempre funciona. O contrário seria um enfeite
  // derrubando a tela de entrada.
  it("sem matchMedia, cai no estreito em vez de quebrar", () => {
    delete window.matchMedia;
    const { container } = render(<AuthScreen />);
    expect(container.querySelector(".auth-vitrine")).toBeNull();
    expect(container.querySelector("form")).toBeTruthy();
  });
});

describe("a vitrine não atrapalha quem veio entrar", () => {
  it("o formulário continua inteiro ao lado dela", () => {
    comLargura(true);
    render(<AuthScreen />);
    expect(screen.getByPlaceholderText(/voce@email\.com/i)).toBeTruthy();
    expect(screen.getByRole("button", { name: /entrar/i })).toBeTruthy();
  });

  // Os cards são argumento visual, não conteúdo: para quem usa leitor de
  // tela eles seriam ruído no meio de um formulário de login.
  it("ela é decorativa para leitor de tela", () => {
    comLargura(true);
    const { container } = render(<AuthScreen />);
    expect(container.querySelector(".auth-vitrine").getAttribute("aria-hidden")).toBe("true");
  });

  // Os botões do card chamam a loja (`mudarCap`, `pedirExclusao`), e aqui
  // não há obra nem sessão para eles mexerem. Quem bloqueia o toque é o
  // CSS; este teste guarda a regra de não sumir numa refatoração.
  it("o CSS impede o toque nos cards de exemplo", async () => {
    const { readFileSync } = await import("node:fs");
    const css = readFileSync("src/styles/index.css", "utf8");
    expect(css).toMatch(/\.auth-vitrine \.card\s*\{[^}]*pointer-events:\s*none/);
  });
});
