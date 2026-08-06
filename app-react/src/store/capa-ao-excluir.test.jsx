import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

const removerObra = vi.fn(async () => ({}));
const apagarCapa = vi.fn(async () => true);

vi.mock("../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async () => ({})),
  criarObra: vi.fn(async (o) => o),
  removerObra: (...a) => removerObra(...a),
}));
vi.mock("../services/capaService", () => ({
  enviarCapa: vi.fn(),
  caminhoDaCapa: vi.fn(),
  apagarCapa: (...a) => apagarCapa(...a),
}));
vi.mock("../services/statsService", () => ({
  registrarLeituraNoBanco: vi.fn(async () => ({})),
  leiturasPorSemana: vi.fn(async () => ({ inicios: [], valores: [] })),
  leiturasRecentes: vi.fn(async () => []),
  leiturasDaObra: vi.fn(async () => []),
  inicioSemana: (d) => d,
}));

import { useStore } from "./useStore";

const CAPA = "https://abc.supabase.co/storage/v1/object/public/capas/u1/1-a.jpg";

const obra = (p = {}) => ({
  id: "o1",
  user_id: "u1",
  name: "Berserk",
  chapter: 10,
  status: "lendo",
  tags: [],
  cover_url: null,
  favorite: false,
  updated_at: "2026-01-01T12:00:00.000Z",
  created_at: "2026-01-01T12:00:00.000Z",
  ...p,
});

// A exclusão de verdade acontece 5,2s depois, com "Desfazer" no meio.
const passarOTempo = async () => {
  await vi.advanceTimersByTimeAsync(6000);
  await Promise.resolve();
};

describe("capa apagada junto com a obra", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    removerObra.mockClear();
    apagarCapa.mockClear();
    removerObra.mockResolvedValue({});
    Object.defineProperty(navigator, "onLine", { value: true, configurable: true });
    useStore.setState({ user: { id: "u1" }, toast: null, confirmarId: null, novidades: {} });
  });
  afterEach(() => vi.useRealTimers());

  it("obra com capa própria: apaga o arquivo", async () => {
    useStore.setState({ obras: [obra({ cover_url: CAPA })] });
    useStore.getState().pedirExclusao("o1"); // 1º toque: pede confirmação
    useStore.getState().pedirExclusao("o1"); // 2º: exclui, com Desfazer
    await passarOTempo();
    expect(apagarCapa).toHaveBeenCalledWith(CAPA, "u1");
  });

  it("outra obra ainda usa a mesma capa: não apaga", async () => {
    useStore.setState({
      obras: [obra({ cover_url: CAPA }), obra({ id: "o2", name: "Outra", cover_url: CAPA })],
    });
    useStore.getState().pedirExclusao("o1"); // 1º toque: pede confirmação
    useStore.getState().pedirExclusao("o1"); // 2º: exclui, com Desfazer
    await passarOTempo();
    expect(apagarCapa).not.toHaveBeenCalled();
  });

  it("obra sem capa: nada a apagar", async () => {
    useStore.setState({ obras: [obra()] });
    useStore.getState().pedirExclusao("o1"); // 1º toque: pede confirmação
    useStore.getState().pedirExclusao("o1"); // 2º: exclui, com Desfazer
    await passarOTempo();
    expect(apagarCapa).not.toHaveBeenCalled();
  });

  it("desfazer no meio do caminho preserva o arquivo", async () => {
    useStore.setState({ obras: [obra({ cover_url: CAPA })] });
    useStore.getState().pedirExclusao("o1"); // 1º toque: pede confirmação
    useStore.getState().pedirExclusao("o1"); // 2º: exclui, com Desfazer
    useStore.getState().toast.desfazer();
    await passarOTempo();
    expect(removerObra).not.toHaveBeenCalled();
    expect(apagarCapa).not.toHaveBeenCalled();
  });

  it("se a obra não sair do banco, a capa fica", async () => {
    removerObra.mockRejectedValue(new Error("Failed to fetch"));
    useStore.setState({ obras: [obra({ cover_url: CAPA })] });
    useStore.getState().pedirExclusao("o1"); // 1º toque: pede confirmação
    useStore.getState().pedirExclusao("o1"); // 2º: exclui, com Desfazer
    await passarOTempo();
    expect(apagarCapa).not.toHaveBeenCalled();
  });
});
