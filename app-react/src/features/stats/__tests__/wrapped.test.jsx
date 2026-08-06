import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";

vi.mock("../../../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async () => ({})),
  criarObra: vi.fn(async (o) => o),
  removerObra: vi.fn(async () => {}),
}));

import { useStore } from "../../../store/useStore";
import WrappedModal from "../WrappedModal";

const obra = (p = {}) => ({
  id: "1",
  name: "Obra",
  chapter: 10,
  status: "lendo",
  favorite: false,
  tags: [],
  cover_url: null,
  rating: 8,
  tipo: "manga",
  updated_at: "2026-01-01T12:00:00.000Z",
  created_at: "2026-01-01T12:00:00.000Z",
  ...p,
});

// A importação de backup grava o que vier no arquivo, inclusive um tipo
// que o app não conhece. Todo o resto da interface passa por tipoDe(),
// que cai em "mangá"; só a retrospectiva lia TIPOS[tipo] direto e
// quebrava a tela inteira ao encontrar um tipo estranho.
describe("retrospectiva com tipo desconhecido", () => {
  afterEach(cleanup);

  it("não quebra com um tipo que não existe", () => {
    useStore.setState({
      user: { id: "u1" },
      toast: null,
      obras: [obra({ id: "1", tipo: "hq" }), obra({ id: "2", tipo: "hq" })],
    });
    let erro = null;
    try {
      render(<WrappedModal />);
    } catch (e) {
      erro = e.message;
    }
    expect(erro).toBeNull();
  });

  it("trata o tipo estranho como mangá", () => {
    useStore.setState({
      user: { id: "u1" },
      toast: null,
      obras: [obra({ id: "1", tipo: "hq" }), obra({ id: "2", tipo: "hq" })],
    });
    const { container } = render(<WrappedModal />);
    expect(container.textContent).toContain("Mangá/Manhwa");
  });

  it("com tipo conhecido, mostra o formato certo", () => {
    useStore.setState({
      user: { id: "u1" },
      toast: null,
      obras: [obra({ id: "1", tipo: "anime" }), obra({ id: "2", tipo: "anime" })],
    });
    const { container } = render(<WrappedModal />);
    expect(container.textContent).toContain("Anime");
  });
});
