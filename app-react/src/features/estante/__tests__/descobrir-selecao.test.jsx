import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent } from "@testing-library/react";

vi.mock("../../../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async () => ({})),
  criarObra: vi.fn(async (o) => o),
  removerObra: vi.fn(async () => {}),
}));
vi.mock("../../../services/statsService", () => ({
  registrarLeituraNoBanco: vi.fn(async () => ({})),
  leiturasPorSemana: vi.fn(async () => ({ inicios: [], valores: [] })),
  leiturasRecentes: vi.fn(async () => []),
  leiturasDaObra: vi.fn(async () => []),
  inicioSemana: (d) => d,
}));

import { useStore } from "../../../store/useStore";
import Toolbar from "../Toolbar";
import { GUIA, DICAS } from "../../../lib/guia";

const obra = (id) => ({
  id,
  name: "Obra " + id,
  chapter: 1,
  status: "lendo",
  tags: [],
  updated_at: "2026-01-01T12:00:00.000Z",
});

beforeEach(() =>
  useStore.setState({
    user: { id: "u1" },
    obras: [obra("1"), obra("2")],
    selecionadas: [],
    aba: "todos",
    busca: "",
    filtroTipo: "",
    ordem: "recent",
    tagsAtivas: [],
    modoTag: "e",
    notaMin: 0,
    mostrarArquivadas: false,
    viewMode: "lista",
    pendentes: 0,
  })
);
afterEach(cleanup);

const abrirMenu = () => fireEvent.click(screen.getByTitle(/Mais opções/i));

// ---------- nada na tela dizia que a seleção existe ----------
// No celular ela nasce SEGURANDO um card, e o gesto não se anuncia. Quem
// não descobrisse por acidente nunca saberia que a função existe.
describe("como se descobre a seleção múltipla", () => {
  it("o menu diz o gesto ao lado do rótulo", () => {
    render(<Toolbar />);
    abrirMenu();
    expect(screen.getByText(/Selecionar várias/i)).toBeTruthy();
    expect(screen.getByText(/segure um card/i)).toBeTruthy();
  });

  // Já em seleção, "ou segure um card" seria instrução para algo que já
  // aconteceu — ali o botão é a saída, não a entrada.
  it("já em seleção, o menu vira a saída e some com a dica", () => {
    useStore.setState({ selecionadas: ["1"] });
    render(<Toolbar />);
    abrirMenu();
    expect(screen.getByText(/Cancelar seleção/i)).toBeTruthy();
    expect(screen.queryByText(/segure um card/i)).toBe(null);
  });

  it("o guia tem um verbete sobre selecionar várias", () => {
    const verbete = GUIA.find((g) => /selecionar/i.test(g.nome));
    expect(verbete, "o guia não menciona a seleção múltipla").toBeTruthy();
    // e o verbete precisa ensinar o GESTO, não só dizer que existe
    expect(verbete.desc).toMatch(/segure/i);
  });

  it("a dica rotativa também ensina o gesto", () => {
    expect(DICAS.some((d) => /segure um card/i.test(d))).toBe(true);
  });
});

// ---------- os glifos da barra são decoração ----------
// `▦`, `≡`, `▤` e `⋯` são CARACTERES, não SVG — então contam como texto
// do botão. No celular o rótulo ao lado some (`.subbar .btn-txt`), e sem
// o `aria-hidden` o nome acessível do botão passava a ser o próprio
// glifo: "▦" em vez de "Alternar visualização", "⋯" em vez de "Mais
// opções".
//
// É o mesmo padrão que o rail tinha com os três caminhos. Aqui os botões
// já tinham `title` bom; o que faltava era o glifo dizer que é
// decoração, para o nome cair nele.
//
// Este teste vive em jsdom porque o `aria-hidden` está no DOM. O outro
// lado — o rótulo do `<select>` que precisava sair da tela em vez de
// sumir — só a leitura do CSS pega, e está no alvo-de-toque.test.js.
describe("os glifos da barra não viram nome de botão", () => {
  it("o glifo da visualização é escondido do leitor de tela", () => {
    render(<Toolbar />);
    const b = screen.getByTitle("Alternar visualização");
    const glifo = b.querySelector("[aria-hidden='true']");
    expect(glifo, "sem `aria-hidden`, o nome do botão vira o glifo").toBeTruthy();
    expect(["▦", "≡", "▤"]).toContain(glifo.textContent.trim());
  });

  it("o `⋯` do menu também", () => {
    render(<Toolbar />);
    const b = screen.getByTitle("Mais opções");
    const glifo = b.querySelector("[aria-hidden='true']");
    expect(glifo, "sem `aria-hidden`, o nome do botão vira `⋯`").toBeTruthy();
    expect(glifo.textContent.trim()).toBe("⋯");
  });

  // O rótulo por extenso continua no DOM: é ele o nome no PC, onde está
  // à vista. Escondê-lo do leitor de tela junto com o glifo deixaria o
  // botão dependendo só do `title` nas duas larguras.
  it("o rótulo por extenso continua legível", () => {
    render(<Toolbar />);
    const b = screen.getByTitle("Mais opções");
    expect(b.querySelector(".btn-txt").textContent.trim()).toBe("Mais");
    expect(b.querySelector(".btn-txt").getAttribute("aria-hidden")).toBe(null);
  });

  // O select de tipo já tinha `title`; o de ordenação não tem nada além
  // do `<label>` — por isso o rótulo dele precisa sobreviver ao celular.
  it("o select de ordenação depende do rótulo, e ele existe", () => {
    const { container } = render(<Toolbar />);
    const sel = container.querySelector("#sort");
    expect(sel.getAttribute("aria-label"), "se ganhar aria-label, revise o CSS junto").toBe(null);
    expect(sel.getAttribute("title")).toBe(null);
    expect(container.querySelector('label[for="sort"]')).toBeTruthy();
  });
});
