import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, screen } from "@testing-library/react";
import AuthScreen from "../AuthScreen";
import { BORDAO, TAGLINE } from "../../../lib/apresentacao";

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

  it("os dois exemplos têm capa", () => {
    comLargura(true);
    const { container } = render(<AuthScreen />);
    const capas = container.querySelectorAll(".auth-vitrine .card img");
    expect(capas).toHaveLength(2);
    capas.forEach((img) => expect(img.getAttribute("src")).toBeTruthy());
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

  // A frase da vitrine é a da recepção, na mesma ordem: o bordão em cima
  // e a tagline embaixo. Quem entra direto no login vê a mesma promessa
  // de quem passou pela apresentação.
  it("a frase é o bordão, com a tagline embaixo", () => {
    comLargura(true);
    const { container } = render(<AuthScreen />);
    const frase = container.querySelector(".auth-vitrine-frase");
    expect(frase.textContent).toBe(BORDAO);
    expect(frase.nextElementSibling.textContent).toBe(TAGLINE);
  });

  // Os cards são argumento visual, não conteúdo: para quem usa leitor de
  // tela eles seriam ruído no meio de um formulário de login.
  it("ela é decorativa para leitor de tela", () => {
    comLargura(true);
    const { container } = render(<AuthScreen />);
    expect(container.querySelector(".auth-vitrine").getAttribute("aria-hidden")).toBe("true");
  });

  // ---------- este caso trocou de alvo no E10, e para um alvo maior ----------
  // Ele cobrava `.auth-vitrine .card { pointer-events: none }` no CSS. A
  // regra existia, funcionava, e guardava UM TERÇO do problema: o
  // ponteiro. O teclado passava direto — medido a 1440, 16 paradas de
  // tabulação dentro desta região, em botões que chamam a loja sem sessão
  // para mexer, e dentro de um `aria-hidden` que faz o leitor de tela se
  // recusar a descrever onde o foco parou.
  //
  // `inert` cobre os três. Medido: com `pointer-events` forçado de volta
  // a `auto`, o `elementFromPoint` sobre um botão do card já não devolve
  // o botão, e `.focus()` nele não foca. A regra de CSS virou a segunda
  // cópia de uma decisão, e saiu.
  //
  // Então o que se cobra aqui agora é o mecanismo que faz MAIS, e não
  // menos: a asserção antiga passaria hoje com o teclado ainda quebrado.
  // A varredura completa das três telas mora no teclado-na-entrada.test.jsx.
  it("os cards de exemplo são inertes, e não só intocáveis pelo dedo", () => {
    comLargura(true);
    const { container } = render(<AuthScreen />);
    expect(container.querySelector(".auth-vitrine").hasAttribute("inert")).toBe(true);
  });
});
