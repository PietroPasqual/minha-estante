import { describe, it, expect, beforeEach, vi, afterEach } from "vitest";
import { render, cleanup, act, waitFor } from "@testing-library/react";

vi.mock("../../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async () => ({})),
  criarObra: vi.fn(async (o) => ({ ...o, id: "novo" })),
  removerObra: vi.fn(async () => {}),
}));
vi.mock("../../services/statsService", () => ({
  registrarLeituraNoBanco: vi.fn(async () => ({})),
  leiturasPorSemana: vi.fn(async () => ({ inicios: [], valores: [] })),
  leiturasRecentes: vi.fn(async () => []),
  inicioSemana: (d) => d,
}));

import { useStore } from "../../store/useStore";
import Estante from "../../features/estante/Estante";
import Kanban from "../../features/estante/Kanban";
import { StreakBar } from "../StreakBar";

const obra = (id, p = {}) => ({
  id,
  name: "Obra " + id,
  chapter: 10,
  status: "lendo",
  favorite: false,
  tags: [],
  cover_url: null,
  link: "",
  rating: null,
  notes: null,
  last_chapter: 20,
  first_chapter: null,
  pub_status: "lancamento",
  tipo: "manga",
  temporada: null,
  serie: null,
  compartilhada_de: null,
  updated_at: "2026-01-04T12:00:00.000Z",
  created_at: "2026-01-01T12:00:00.000Z",
  ...p,
});

describe("selo de capítulo novo e sequência", () => {
  beforeEach(() => {
    localStorage.clear();
    useStore.setState({
      obras: [obra("1"), obra("2")],
      user: { id: "u1" },
      aba: "todos",
      secao: "lib",
      busca: "",
      filtroTipo: "",
      ordem: "recent",
      tagsAtivas: [],
      notaMin: 0,
      viewMode: "lista",
      carregando: false,
      confirmarId: null,
      pastaAberta: null,
      toast: null,
      novidades: {},
      streak: { atual: 0, hojeLido: false },
      melhor: 0,
      leituras: [],
    });
  });
  afterEach(cleanup);

  it("sem novidade, nenhum selo aparece", () => {
    const { container } = render(<Estante />);
    expect(container.querySelector(".badge.novos")).toBeNull();
  });

  it("com novidade, o selo mostra a quantidade", () => {
    useStore.setState({ novidades: { 1: 3 } });
    const { container } = render(<Estante />);
    const selo = container.querySelector(".badge.novos");
    expect(selo).toBeTruthy();
    expect(selo.textContent).toContain("3");
  });

  it("o selo aparece só na obra que teve novidade", () => {
    useStore.setState({ novidades: { 2: 1 } });
    const { container } = render(<Estante />);
    expect(container.querySelectorAll(".badge.novos")).toHaveLength(1);
    const card = container.querySelector('article.card[data-id="2"]');
    expect(card.textContent).toContain("1 novo");
  });

  it("ler um capítulo limpa a novidade daquela obra", () => {
    useStore.setState({ novidades: { 1: 3 } });
    render(<Estante />);
    act(() => {
      useStore.getState().mudarCap("1", +1);
    });
    expect(useStore.getState().novidades["1"]).toBeUndefined();
  });

  it("sequência zerada não mostra a barra", () => {
    const { container } = render(<StreakBar />);
    expect(container.querySelector(".streak-bar")).toBeNull();
  });

  it("sequência ativa mostra o número e a chama acesa", () => {
    useStore.setState({ streak: { atual: 5, hojeLido: true }, melhor: 9 });
    const { container } = render(<StreakBar />);
    expect(container.querySelector(".streak-num").textContent).toBe("5");
    expect(container.querySelector(".streak-chama.aceso")).toBeTruthy();
    expect(container.textContent).toContain("recorde: 9");
  });

  it("sem ler hoje, avisa para manter a sequência", () => {
    useStore.setState({ streak: { atual: 3, hojeLido: false }, melhor: 3 });
    const { container } = render(<StreakBar />);
    expect(container.querySelector(".streak-chama.aceso")).toBeNull();
    expect(container.textContent).toContain("leia hoje");
  });
});

// ---------- o Quadro saiu da estante, mas o componente ficou ----------
// Não há mais `viewMode: "kanban"` que chegue nele (ver `VIEWS` no
// uiSlice.js), então estes montam o `Kanban` DIRETO, com a lista por
// prop — que é exatamente como o Estante.jsx o montava. O que eles
// guardam continua valendo enquanto o arquivo existir no repositório.
describe("quadro kanban (componente dormente)", () => {
  beforeEach(() => {
    useStore.setState({
      obras: [
        obra("1", { status: "lendo" }),
        obra("2", { status: "comecar" }),
        obra("3", { status: "finalizado" }),
      ],
      user: { id: "u1" },
      carregando: false,
      novidades: {},
      aba: "todos",
      secao: "lib",
      busca: "",
      filtroTipo: "",
      ordem: "recent",
      tagsAtivas: [],
      notaMin: 0,
      pastaAberta: null,
      confirmarId: null,
    });
  });
  afterEach(cleanup);

  // Uma coluna por status. A ORDEM importa: ela vem de
  // Object.keys(STATUS), e "em pausa" fica entre "começar" e
  // "finalizado" — perto de "lendo", que é de onde se arrasta para ela.
  it("monta uma coluna por status, na ordem de STATUS", async () => {
    const { container } = render(<Kanban obras={useStore.getState().obras} />);
    await waitFor(() => expect(container.querySelectorAll(".kb-col")).toHaveLength(4));
    expect([...container.querySelectorAll(".kb-col")].map((c) => c.dataset.coluna)).toEqual([
      "lendo",
      "comecar",
      "em_pausa",
      "finalizado",
    ]);
  });

  it("cada obra vai para a coluna do seu status", async () => {
    const { container } = render(<Kanban obras={useStore.getState().obras} />);
    await waitFor(() => expect(container.querySelector('[data-coluna="lendo"]')).toBeTruthy());
    const lendo = container.querySelector('[data-coluna="lendo"]');
    expect(lendo.textContent).toContain("Obra 1");
    expect(lendo.textContent).not.toContain("Obra 2");
  });

  it("coluna vazia mostra o convite para arrastar", async () => {
    useStore.setState({ obras: [obra("1", { status: "lendo" })] });
    const { container } = render(<Kanban obras={useStore.getState().obras} />);
    await waitFor(() => expect(container.querySelectorAll(".kb-vazia").length).toBeGreaterThan(0));
  });
});
