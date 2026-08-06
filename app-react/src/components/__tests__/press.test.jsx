import { describe, it, expect, beforeEach, vi, afterEach } from "vitest";
import { render, cleanup, fireEvent, act } from "@testing-library/react";

vi.mock("../../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async () => ({})),
  criarObra: vi.fn(async (o) => ({ ...o, id: "n" })),
  removerObra: vi.fn(async () => {}),
}));
vi.mock("../../services/statsService", () => ({
  registrarLeituraNoBanco: vi.fn(async () => ({})),
  leiturasPorSemana: vi.fn(async () => ({ inicios: [], valores: [] })),
  leiturasRecentes: vi.fn(async () => []),
  leiturasDaObra: vi.fn(async () => []),
  inicioSemana: (d) => d,
}));

import { useStore } from "../../store/useStore";
import Card from "../Card";

const obra = {
  id: "1",
  name: "A",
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
};

// Segurar o card é a única forma de começar a seleção no celular, e é
// fácil quebrar sem perceber: um botão dentro do card ou o clique que
// chega junto com o soltar podem estragar o gesto.
describe("segurar o card para selecionar", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    useStore.setState({ obras: [obra], selecionadas: [], user: { id: "u1" }, toast: null });
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  const segurarE = (el, ms = 600) => {
    fireEvent.pointerDown(el);
    act(() => {
      vi.advanceTimersByTime(ms);
    });
  };

  it("segurar o card marca a obra", () => {
    const { container } = render(<Card obra={obra} confirmando={false} />);
    segurarE(container.querySelector("article.card"));
    expect(useStore.getState().selecionadas).toEqual(["1"]);
  });

  it("o clique que vem junto com o soltar NÃO desmarca", () => {
    const { container } = render(<Card obra={obra} confirmando={false} />);
    const card = container.querySelector("article.card");
    segurarE(card);
    fireEvent.pointerUp(card);
    fireEvent.click(card);
    expect(useStore.getState().selecionadas).toEqual(["1"]); // continua marcada
  });

  it("segurar o botão + não seleciona", () => {
    const { container } = render(<Card obra={obra} confirmando={false} />);
    segurarE(container.querySelector('[aria-label="Aumentar capítulo"]'));
    expect(useStore.getState().selecionadas).toEqual([]);
  });

  it("segurar o botão de favoritar não seleciona", () => {
    const { container } = render(<Card obra={obra} confirmando={false} />);
    segurarE(container.querySelector(".fav-btn"));
    expect(useStore.getState().selecionadas).toEqual([]);
  });

  it("segurar o seletor de status não seleciona", () => {
    const { container } = render(<Card obra={obra} confirmando={false} />);
    segurarE(container.querySelector(".status-select"));
    expect(useStore.getState().selecionadas).toEqual([]);
  });

  it("toque rápido não seleciona", () => {
    const { container } = render(<Card obra={obra} confirmando={false} />);
    const card = container.querySelector("article.card");
    fireEvent.pointerDown(card);
    act(() => {
      vi.advanceTimersByTime(200);
    });
    fireEvent.pointerUp(card);
    expect(useStore.getState().selecionadas).toEqual([]);
  });

  it("tirar o dedo do card cancela o gesto", () => {
    const { container } = render(<Card obra={obra} confirmando={false} />);
    const card = container.querySelector("article.card");
    fireEvent.pointerDown(card);
    act(() => {
      vi.advanceTimersByTime(200);
    });
    fireEvent.pointerLeave(card);
    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(useStore.getState().selecionadas).toEqual([]);
  });

  it("já no modo seleção, um clique simples marca outra obra", () => {
    useStore.setState({ selecionadas: ["outra"] });
    const { container } = render(<Card obra={obra} confirmando={false} selecionada={false} />);
    fireEvent.click(container.querySelector("article.card"));
    expect(useStore.getState().selecionadas).toContain("1");
  });
});

// No modo de seleção o card inteiro vira alvo: tocar nele não pode
// alterar a obra sem querer.
describe("controles ficam inertes no modo de seleção", () => {
  beforeEach(() => {
    useStore.setState({
      obras: [obra],
      selecionadas: ["outra"],
      user: { id: "u1" },
      toast: null,
    });
  });
  afterEach(cleanup);

  it("clicar no + não muda o capítulo, só marca a obra", () => {
    const { container } = render(<Card obra={obra} confirmando={false} />);
    fireEvent.click(container.querySelector('[aria-label="Aumentar capítulo"]'));
    expect(useStore.getState().obras[0].chapter).toBe(10); // não mexeu
    expect(useStore.getState().selecionadas).toContain("1"); // marcou
  });

  it("clicar em favoritar não favorita durante a seleção", () => {
    const { container } = render(<Card obra={obra} confirmando={false} />);
    fireEvent.click(container.querySelector(".fav-btn"));
    expect(useStore.getState().obras[0].favorite).toBe(false);
  });
});
