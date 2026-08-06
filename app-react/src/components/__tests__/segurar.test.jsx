import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, fireEvent, act } from "@testing-library/react";

vi.mock("../../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async () => ({})),
  criarObra: vi.fn(async (o) => o),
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
  id: "o1",
  name: "Berserk",
  chapter: 300,
  status: "lendo",
  favorite: false,
  tags: [],
  cover_url: null,
  link: "",
  rating: null,
  notes: null,
  last_chapter: null,
  first_chapter: null,
  tipo: "manga",
  temporada: null,
  serie: null,
  updated_at: "2026-01-01T12:00:00.000Z",
  created_at: "2026-01-01T12:00:00.000Z",
};

// o PointerEvent do jsdom não carrega clientX/clientY; um MouseEvent com
// o nome do evento de ponteiro chega ao React com as coordenadas de verdade
const comCoords = (tipo) => (alvo, x, y) =>
  fireEvent(alvo, new MouseEvent(tipo, { clientX: x, clientY: y, bubbles: true }));
const pressionar = comCoords("pointerdown");
const mover = comCoords("pointermove");

const montar = () => {
  useStore.setState({
    user: { id: "u1" },
    obras: [obra],
    selecionadas: [],
    toast: null,
    confirmarId: null,
  });
  const { container } = render(<Card obra={obra} />);
  return container.querySelector(".card");
};

// Segurar o card por meio segundo começa a seleção múltipla. O problema
// é que rolar a tela com o dedo em cima de um card também segura: o
// navegador cancela o toque quando assume a rolagem, mas o temporizador
// seguia correndo e a estante entrava em modo de seleção sozinha.
describe("segurar o card para selecionar", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    cleanup();
  });

  it("segurar parado seleciona", () => {
    const card = montar();
    pressionar(card, 50, 50);
    act(() => vi.advanceTimersByTime(600));
    expect(useStore.getState().selecionadas).toEqual(["o1"]);
  });

  it("toque cancelado pelo navegador (rolagem) não seleciona", () => {
    const card = montar();
    pressionar(card, 50, 50);
    fireEvent.pointerCancel(card);
    act(() => vi.advanceTimersByTime(600));
    expect(useStore.getState().selecionadas).toEqual([]);
  });

  it("arrastar o dedo não seleciona", () => {
    const card = montar();
    pressionar(card, 50, 50);
    mover(card, 52, 95);
    act(() => vi.advanceTimersByTime(600));
    expect(useStore.getState().selecionadas).toEqual([]);
  });

  it("tremer o dedo parado ainda seleciona", () => {
    const card = montar();
    pressionar(card, 50, 50);
    mover(card, 52, 53);
    act(() => vi.advanceTimersByTime(600));
    expect(useStore.getState().selecionadas).toEqual(["o1"]);
  });

  it("soltar antes do tempo não seleciona", () => {
    const card = montar();
    pressionar(card, 50, 50);
    act(() => vi.advanceTimersByTime(300));
    fireEvent.pointerUp(card);
    act(() => vi.advanceTimersByTime(600));
    expect(useStore.getState().selecionadas).toEqual([]);
  });
});
