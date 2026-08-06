import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";

vi.mock("../../../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async () => ({})),
  criarObra: vi.fn(async (o) => o),
  removerObra: vi.fn(async () => {}),
}));
vi.mock("../../../services/capitulosService", () => ({
  buscarCapitulos: vi.fn(async () => null),
  buscarSugestoes: vi.fn(async () => []),
}));
vi.mock("../../../services/capaService", () => ({ enviarCapa: vi.fn() }));

import { useStore } from "../../../store/useStore";
import ObraForm from "../ObraForm";

const obra = (p = {}) => ({
  id: "o1",
  user_id: "u1",
  name: "Berserk",
  chapter: 10,
  status: "lendo",
  tags: [],
  favorite: false,
  cover_url: null,
  rating: null,
  notes: null,
  tipo: "manga",
  updated_at: "2026-01-01T12:00:00.000Z",
  created_at: "2026-01-01T12:00:00.000Z",
  ...p,
});

// O formulário lia TIPOS[tipo] direto. Um tipo que o app não conhece —
// backup importado, dado antigo, qualquer coisa fora das seis chaves —
// vinha undefined e estourava em t.unidadeLonga. E o formulário não tem
// ErrorBoundary em volta: o estouro leva a tela inteira junto.
describe("editar obra com tipo desconhecido", () => {
  beforeEach(() => useStore.setState({ user: { id: "u1" }, obras: [], toast: null }));
  afterEach(cleanup);

  it("não quebra ao abrir", () => {
    useStore.setState({ formAberto: obra({ tipo: "manhwa" }) });
    let erro = null;
    try {
      render(<ObraForm />);
    } catch (e) {
      erro = e.message;
    }
    expect(erro).toBeNull();
  });

  it("trata como mangá nos rótulos", () => {
    useStore.setState({ formAberto: obra({ tipo: "hq" }) });
    const { container } = render(<ObraForm />);
    expect(container.textContent).toContain("Capítulo atual");
  });

  it("tipo conhecido continua com o rótulo dele", () => {
    useStore.setState({ formAberto: obra({ tipo: "anime" }) });
    const { container } = render(<ObraForm />);
    expect(container.textContent).toContain("Episódio atual");
  });

  it("obra nova (sem tipo ainda) abre normal", () => {
    useStore.setState({ formAberto: {} });
    const { container } = render(<ObraForm />);
    expect(container.textContent).toContain("Nova obra");
  });
});
