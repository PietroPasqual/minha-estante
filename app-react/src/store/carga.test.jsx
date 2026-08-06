import { describe, it, expect, beforeEach, vi } from "vitest";

const listarObras = vi.fn(async () => [
  { id: "novo", name: "Do banco", chapter: 1, status: "lendo", tags: [] },
]);
vi.mock("../services/estanteService", () => ({
  listarObras: (...a) => listarObras(...a),
  atualizarObra: vi.fn(async () => ({})),
  criarObra: vi.fn(async (o) => o),
  removerObra: vi.fn(async () => {}),
}));
vi.mock("../services/statsService", () => ({
  registrarLeituraNoBanco: vi.fn(async () => ({})),
  leiturasPorSemana: vi.fn(async () => ({ inicios: [], valores: [] })),
  leiturasRecentes: vi.fn(async () => []),
  leiturasDaObra: vi.fn(async () => []),
  inicioSemana: (d) => d,
}));
import { useStore } from "./useStore";
import { gravarCache } from "../lib/cache";

describe("carregamento instantâneo", () => {
  beforeEach(() => {
    localStorage.clear();
    listarObras.mockClear();
    useStore.setState({ user: { id: "u1" }, obras: [], carregando: true, novidades: {} });
  });

  it("com cache, a estante aparece sem esperar a rede", async () => {
    gravarCache("obras", "u1", [
      { id: "c1", name: "Do cache", chapter: 5, status: "lendo", tags: [] },
    ]);
    const p = useStore.getState().carregarObras();
    // ainda no mesmo instante, antes de a rede responder:
    expect(useStore.getState().obras[0].name).toBe("Do cache");
    expect(useStore.getState().carregando).toBe(false);
    await p;
    expect(useStore.getState().obras[0].name).toBe("Do banco"); // atualizou
  });

  it("sem cache, mostra o estado de carregando", () => {
    useStore.getState().carregarObras();
    expect(useStore.getState().carregando).toBe(true);
  });

  it("a resposta do banco vira o novo cache", async () => {
    await useStore.getState().carregarObras();
    const { lerCache } = await import("../lib/cache");
    expect(lerCache("obras", "u1")[0].name).toBe("Do banco");
  });
});
