import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, waitFor } from "@testing-library/react";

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
import Estante from "../Estante";
import Toolbar from "../Toolbar";
import { TAG_ARQUIVO } from "../../../lib/arquivo";

const obra = (id, p = {}) => ({
  id,
  name: "Obra " + id,
  chapter: 1,
  status: "lendo",
  favorite: false,
  tags: [],
  cover_url: null,
  link: "",
  rating: null,
  notes: null,
  last_chapter: null,
  pub_status: "lancamento",
  tipo: "manga",
  temporada: null,
  serie: null,
  updated_at: "2026-01-01T12:00:00.000Z",
  created_at: "2026-01-01T12:00:00.000Z",
  ...p,
});

const ACERVO = [
  obra("1", { name: "Berserk", tipo: "manga", status: "lendo" }),
  obra("2", { name: "Vagabond", tipo: "manga", status: "comecar" }),
  obra("3", { name: "Frieren", tipo: "anime", status: "finalizado" }),
  obra("4", { name: "Vinland Saga", tipo: "anime", status: "lendo" }),
  obra("5", { name: "Guardado", tipo: "manga", status: "lendo", tags: [TAG_ARQUIVO] }),
];

const base = {
  user: { id: "u1" },
  obras: ACERVO,
  carregando: false,
  aba: "todos",
  busca: "",
  filtroTipo: "",
  ordem: "recent",
  tagsAtivas: [],
  modoTag: "e",
  notaMin: 0,
  mostrarArquivadas: false,
  viewMode: "kanban",
  selecionadas: [],
  novidades: {},
  confirmarId: null,
  pastaAberta: null,
  pendentes: 0,
};

// O quadro é preguiçoso (`lazy` + `Suspense`), então ele não está no DOM
// no primeiro quadro de renderização.
const nomesNoQuadro = async () => {
  await waitFor(() => expect(document.querySelector(".kanban")).toBeTruthy());
  return [...document.querySelectorAll(".kb-nome")].map((e) => e.textContent).sort();
};

beforeEach(() => useStore.setState(base));
afterEach(cleanup);

// ---------- o quadro era o único modo que não filtrava ----------
// `Estante.jsx` calculava a lista filtrada e, para o quadro, jogava fora:
// o `Kanban` chamava `useObrasAtivas()`, que só tira as arquivadas.
// Buscar "berserk" com o quadro aberto não mudava um cartão de lugar.
describe("o Quadro obedece aos mesmos filtros dos outros modos", () => {
  it("a busca chega no quadro", async () => {
    useStore.setState({ busca: "berserk" });
    render(<Estante />);
    expect(await nomesNoQuadro()).toEqual(["Berserk"]);
  });

  it("o filtro de tipo chega no quadro", async () => {
    useStore.setState({ filtroTipo: "anime" });
    render(<Estante />);
    expect(await nomesNoQuadro()).toEqual(["Frieren", "Vinland Saga"]);
  });

  // A aba também é filtro. Com "Lendo" escolhida as outras duas colunas
  // ficam vazias — que é o que se pediu ao escolher a aba, e é o mesmo
  // que os outros três modos já faziam.
  it("a aba chega no quadro", async () => {
    useStore.setState({ aba: "lendo" });
    render(<Estante />);
    expect(await nomesNoQuadro()).toEqual(["Berserk", "Vinland Saga"]);
  });

  // Este já funcionava antes (era o único que funcionava), e continua:
  // se ele cair, a correção trocou um buraco por outro.
  it("a arquivada continua fora", async () => {
    render(<Estante />);
    expect(await nomesNoQuadro()).not.toContain("Guardado");
  });

  it("vendo o arquivo, o quadro mostra só as arquivadas", async () => {
    useStore.setState({ mostrarArquivadas: true });
    render(<Estante />);
    expect(await nomesNoQuadro()).toEqual(["Guardado"]);
  });

  // O que amarra os quatro modos: o quadro não pode mostrar nem mais nem
  // menos que a lista. Sem esta conferência, alguém "consertaria" o
  // quadro copiando o filtro para dentro dele — e as duas cópias
  // divergiriam na primeira mudança de regra.
  it("o quadro e a lista mostram exatamente as mesmas obras", async () => {
    useStore.setState({ busca: "v", viewMode: "kanban" });
    const quadro = await (async () => {
      const { unmount } = render(<Estante />);
      const nomes = await nomesNoQuadro();
      unmount();
      return nomes;
    })();

    useStore.setState({ viewMode: "lista" });
    render(<Estante />);
    const naLista = [...document.querySelectorAll(".card-title")].map((e) => e.textContent).sort();

    expect(quadro).toEqual(naLista);
    expect(quadro).toEqual(["Vagabond", "Vinland Saga"]);
  });
});

// ---------- a contagem da barra descrevia outra coisa ----------
// Ela usava `useObrasAtivas()`: dizia "4 obras" com a busca cheia e um
// cartão na tela, e já mentia antes de qualquer busca, porque escolher
// uma aba não mudava o número.
describe("a contagem da barra descreve a lista", () => {
  const texto = () => document.querySelector(".subbar .mono").textContent;

  it("sem filtro, é o tamanho da estante", () => {
    render(<Toolbar />);
    expect(texto()).toMatch(/^4 obras/);
  });

  it("com busca, mostra o que sobrou E o total", () => {
    useStore.setState({ busca: "berserk" });
    render(<Toolbar />);
    expect(texto()).toMatch(/^1 de 4 obras/);
  });

  it("a aba também muda o número", () => {
    useStore.setState({ aba: "lendo" });
    render(<Toolbar />);
    expect(texto()).toMatch(/^2 de 4 obras/);
  });

  // A arquivada nunca entrou no total, e continua não entrando: são 5
  // obras no store e 4 na estante.
  it("a arquivada não conta em nenhum dos dois números", () => {
    render(<Toolbar />);
    expect(texto()).not.toMatch(/5/);
  });
});
