import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

vi.mock("../../../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async () => ({})),
  criarObra: vi.fn(async (o) => o),
  removerObra: vi.fn(async () => {}),
}));

const ehToque = vi.fn(() => false);
vi.mock("../../../lib/media", async (original) => ({
  ...(await original()),
  ehToque: (...a) => ehToque(...a),
}));

import Kanban from "../Kanban";
import { useStore } from "../../../store/useStore";

const css = readFileSync(resolve(process.cwd(), "src/styles/index.css"), "utf8");

const obra = (id, status = "lendo") => ({
  id,
  name: "Obra " + id,
  chapter: 1,
  status,
  tags: [],
  tipo: "manga",
  favorite: false,
});

beforeEach(() => {
  ehToque.mockReturnValue(false);
  useStore.setState({ novidades: {}, user: { id: "u1" } });
});
afterEach(cleanup);

// ---------- o quadro era impossível de percorrer no celular ----------
// "Não consegui chegar ao outro lado da lista porque fiquei pegando obra
// sem querer." A causa é o `touch-action: none` que o arraste exige: ele
// desliga a rolagem a partir do elemento, e o cartão ocupa 78% da coluna.
describe("no dedo, o arraste sai só da alça", () => {
  const alcas = () => document.querySelectorAll(".kb-alca");

  it("no celular, cada cartão ganha alça", () => {
    ehToque.mockReturnValue(true);
    render(<Kanban obras={[obra("1"), obra("2", "comecar")]} />);
    expect(alcas()).toHaveLength(2);
  });

  // No computador o quadro é grid de três colunas, sem rolagem: não há
  // conflito, o cartão inteiro arrasta e a alça seria só ruído. Mesma
  // escolha que o modal faz com a alça dele.
  it("no mouse, alça nenhuma", () => {
    ehToque.mockReturnValue(false);
    render(<Kanban obras={[obra("1")]} />);
    expect(alcas()).toHaveLength(0);
  });

  it("sem obras, nada de alça", () => {
    ehToque.mockReturnValue(true);
    render(<Kanban obras={[]} />);
    expect(alcas()).toHaveLength(0);
  });

  // A alça é decoração de gesto: quem usa teclado ou leitor de tela não
  // arrasta nada — muda o status pelo <select> do card, na lista.
  it("a alça não entra na leitura de tela", () => {
    ehToque.mockReturnValue(true);
    render(<Kanban obras={[obra("1")]} />);
    expect(alcas()[0].getAttribute("aria-hidden")).toBe("true");
  });

  // ---------- a alça sozinha não basta ----------
  // Ela só resolve alguma coisa junto com `dragListener={!toque}`. Com a
  // alça presente e o `dragListener` ligado, o cartão continuaria
  // capturando o toque — o defeito voltaria inteiro, com uma alça
  // decorativa por cima dele.
  //
  // O Motion não expõe isso em atributo nenhum do DOM, então a
  // conferência é ler o arquivo. Grosseiro de propósito: qualquer coisa
  // mais esperta não pegaria o caso que importa.
  it("no dedo, o cartão não escuta o arraste por conta própria", () => {
    const fonte = readFileSync(resolve(process.cwd(), "src/features/estante/Kanban.jsx"), "utf8");
    expect(fonte).toContain("dragListener={!toque}");
    expect(fonte).toContain("dragControls={controles}");
  });
});

// ---------- por que este teste lê o CSS ----------
// O efeito é `touch-action`, e o jsdom não aplica CSS nem simula gesto:
// não há como provar por evento que a rolagem voltou. A aparência e o
// comportamento foram medidos no Chromium a 360px; aqui fica a garantia
// de que as duas regras que sustentam isso não somem sem alguém notar.
describe("as regras que devolvem a rolagem", () => {
  const bloco = (seletor) => {
    const i = css.indexOf(seletor);
    expect(i, `faltou ${seletor}`).toBeGreaterThan(-1);
    return css.slice(i, css.indexOf("}", i));
  };

  // `!important` não é preguiça: o Motion escreve `touch-action` em
  // estilo INLINE em todo elemento arrastável, e inline vence classe.
  // O `.modal` já precisa do mesmo, pelo mesmo motivo.
  it("o cartão devolve o gesto, vencendo o estilo inline do Motion", () => {
    const b = bloco(".kb-card { touch-action:");
    expect(b).toContain("auto");
    expect(b).toContain("!important");
  });

  it("a alça continua segurando o toque", () => {
    const b = bloco(".kb-alca {");
    expect(b).toContain("touch-action: none");
  });

  // A regra do cartão só pode valer no dedo: no mouse o cartão inteiro
  // arrasta, e liberar o touch-action lá quebraria o arraste do quadro.
  it("as duas moram na media query de celular", () => {
    const antes = css.slice(0, css.indexOf(".kb-card { touch-action:"));
    const media = antes.lastIndexOf("@media");
    expect(css.slice(media, media + 80)).toMatch(/max-width:\s*559px/);
  });
});
