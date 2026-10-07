import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async () => ({})),
  criarObra: vi.fn(async (obra) => ({ ...obra, id: "nova" })),
  removerObra: vi.fn(async () => {}),
}));
vi.mock("../../services/statsService", () => ({
  registrarLeituraNoBanco: vi.fn(async () => ({})),
  leiturasPorSemana: vi.fn(async () => ({ inicios: [], valores: [] })),
  inicioSemana: (data) => data,
}));

import Card from "../Card";
import { useStore } from "../../store/useStore";

const obra = {
  id: "obra-1",
  name: "Frieren",
  chapter: 12,
  status: "lendo",
  favorite: false,
  tags: [],
  cover_url: null,
  rating: null,
  tipo: "manga",
  updated_at: "2026-01-01T00:00:00.000Z",
};

beforeEach(() => {
  localStorage.clear();
  useStore.setState({ obras: [obra], sessaoLeitura: null, modoFocoAberto: false });
});
afterEach(cleanup);

describe("entrada da sessão pelo card", () => {
  it("oferece Modo Foco no menu existente e inicia a sessão", () => {
    render(<Card obra={obra} confirmando={false} />);
    const menu = screen.getByLabelText("Mais ações para Frieren");
    fireEvent.click(menu);
    fireEvent.click(screen.getByRole("menuitem", { name: /modo foco/i }));
    expect(useStore.getState().sessaoLeitura.obraId).toBe("obra-1");
    expect(useStore.getState().modoFocoAberto).toBe(true);
    expect(document.activeElement).toBe(menu);
  });
});
