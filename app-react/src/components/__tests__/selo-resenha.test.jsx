import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";

vi.mock("../../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async () => ({})),
  criarObra: vi.fn(async (o) => ({ ...o, id: "novo" })),
  removerObra: vi.fn(async () => {}),
}));
vi.mock("../../services/statsService", () => ({
  registrarLeituraNoBanco: vi.fn(async () => ({})),
  leiturasPorSemana: vi.fn(async () => ({ inicios: [], valores: [] })),
  inicioSemana: (d) => d,
}));

import { useStore } from "../../store/useStore";
import Card from "../Card";

// ---------- a resenha aparece no card ----------
// Ela só existia dentro de ⋯ → Histórico.
const obra = (p = {}) => ({
  id: "1",
  name: "Solo Leveling",
  chapter: 12,
  status: "lendo",
  favorite: false,
  tags: [],
  cover_url: null,
  link: "",
  rating: 9,
  last_chapter: 179,
  pub_status: "lancamento",
  tipo: "manga",
  updated_at: "2026-01-04T12:00:00.000Z",
  ...p,
});

beforeEach(() => useStore.setState({ historicoObra: null, selecionadas: [] }));
afterEach(cleanup);

describe("o selo de resenha", () => {
  it("aparece quando há resenha e abre o histórico da obra", () => {
    render(<Card obra={obra({ resenha: "Um começo lento que paga." })} />);
    fireEvent.click(screen.getByRole("button", { name: "💬 Resenha" }));
    expect(useStore.getState().historicoObra?.id).toBe("1");
  });

  it("não aparece sem resenha", () => {
    render(<Card obra={obra()} />);
    expect(screen.queryByRole("button", { name: "💬 Resenha" })).toBeNull();
  });
});
