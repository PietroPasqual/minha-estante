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
    pastaAberta: null,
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

  it.each([
    {
      nome: "arquivo fechado",
      obras: [{ ...obra("1"), tags: ["_arquivada"] }, obra("2")],
      id: "2",
    },
    {
      nome: "arquivo aberto",
      mostrarArquivadas: true,
      obras: [obra("1"), { ...obra("2"), tags: ["_arquivada"] }],
      id: "2",
    },
    { nome: "busca", busca: "Outra", obras: [obra("1"), { ...obra("2"), name: "Outra" }], id: "2" },
    {
      nome: "tipo",
      filtroTipo: "livro",
      obras: [obra("1"), { ...obra("2"), tipo: "livro" }],
      id: "2",
    },
    {
      nome: "ordem A–Z",
      ordem: "az",
      obras: [
        { ...obra("1"), name: "Z" },
        { ...obra("2"), name: "A" },
      ],
      id: "2",
    },
    {
      nome: "pasta aberta",
      pastaAberta: "Coleção",
      obras: [
        obra("1"),
        { ...obra("2"), name: "Z", serie: "Coleção" },
        { ...obra("3"), name: "A", serie: "Coleção" },
      ],
      id: "3",
    },
    { nome: "lista filtrada vazia", busca: "inexistente", obras: [obra("1")], id: null },
  ])("seleciona uma obra que está na tela: $nome", ({ nome: _nome, id, ...estado }) => {
    useStore.setState(estado);
    render(<Toolbar />);
    abrirMenu();
    fireEvent.click(screen.getByRole("menuitem", { name: /Selecionar várias/i }));
    expect(useStore.getState().selecionadas).toEqual(id ? [id] : []);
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
  // ---------- o glifo da visualização não existe mais ----------
  // Ele era o rótulo de um botão que CICLAVA os três modos, e o teste
  // guardava o remendo: o caractere precisava de `aria-hidden` para o
  // nome do botão não virar "▦" no celular, onde o rótulo ao lado some.
  //
  // O ciclo virou um `Segmentado` com as três opções à vista, cada uma
  // com o nome dentro do próprio botão e um ícone SVG ao lado. Não há
  // caractere fazendo papel de rótulo, então não há o que esconder — e o
  // que o teste guarda agora é o que importava desde o começo: que os
  // três modos tenham NOME para quem lê a tela.
  it("os três modos têm nome, e o ícone não faz papel de rótulo", () => {
    render(<Toolbar />);
    const grupo = screen.getByRole("tablist", { name: "Modo de visualização" });
    const nomes = [...grupo.querySelectorAll('[role="tab"]')].map((b) => b.textContent.trim());
    expect(nomes).toEqual(["Lista", "Grade", "Compacto"]);
    for (const ico of grupo.querySelectorAll(".seg-ico"))
      expect(ico.getAttribute("aria-hidden")).toBe("true");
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

  // ---------- e a ordenação saiu da barra ----------
  // Ela era um `<select id="sort">` cujo nome vinha SÓ de um `<label>`
  // ao lado — que precisava sair da tela no celular sem sumir do leitor
  // de tela, com uma regra de CSS escrita só para isso. Foi para a
  // `FiltrosCamada`, onde o nome cabe e fica visível em qualquer
  // largura. O remendo saiu junto (ver o `alvo-de-toque.test.js`).
  //
  // O que fica na barra é a PORTA: um botão que diz quantos filtros
  // estão ligados antes de abrir.
  it("a barra tem uma porta única para os filtros, com a contagem", () => {
    useStore.setState({ filtroTipo: "manga", tagsAtivas: ["acao"], notaMin: 0, busca: "" });
    const { container } = render(<Toolbar />);
    expect(container.querySelector("#sort"), "o select voltou para a barra").toBeNull();
    const botao = screen.getByRole("button", { name: /Filtros/ });
    expect(botao.querySelector(".con-badge").textContent).toBe("2");
  });
});
