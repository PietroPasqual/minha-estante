import { describe, it, expect, beforeEach, vi } from "vitest";
import { act } from "@testing-library/react";

const publicarAtividades = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("../services/feedService", () => ({
  publicarAtividades: (...a) => publicarAtividades(...a),
  paginaDoFeed: vi.fn(async () => []),
  repostsDaPagina: vi.fn(async () => ({})),
}));
vi.mock("../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async (id, campos) => ({ id, ...campos })),
  criarObra: vi.fn(async (o) => ({ ...o, id: "real-1" })),
  removerObra: vi.fn(async () => {}),
  lerObra: vi.fn(async () => null),
}));

import { useStore } from "./useStore";
import { filaLer, filaLimpar } from "../lib/fila";

const publicados = () => publicarAtividades.mock.calls.flatMap((c) => c[0]);
const semRede = (sim) =>
  Object.defineProperty(navigator, "onLine", { value: !sim, configurable: true });

beforeEach(() => {
  filaLimpar();
  publicarAtividades.mockClear();
  publicarAtividades.mockImplementation(async () => {});
  semRede(false);
  useStore.setState({
    user: { id: "u1" },
    obras: [],
    // preferência que bloqueia TUDO — prova que postou passa mesmo assim
    perfil: { user_id: "u1", feed_tipos: [] },
    toast: null,
  });
});

describe("criarPost", () => {
  it("texto sozinho publica um evento postou, sem obra", async () => {
    await act(async () => useStore.getState().criarPost("Comecei a reorganizar a estante hoje!"));
    expect(publicados()).toEqual([
      {
        tipo: "postou",
        obra_id: null,
        dados: { legenda: "Comecei a reorganizar a estante hoje!" },
      },
    ]);
  });

  it("foto sozinha, sem texto, também publica", async () => {
    await act(async () => useStore.getState().criarPost("", "https://x/posts/u1/foto.jpg"));
    expect(publicados()).toEqual([
      { tipo: "postou", obra_id: null, dados: { imagem_url: "https://x/posts/u1/foto.jpg" } },
    ]);
  });

  it("texto e foto juntos vão os dois", async () => {
    await act(async () => useStore.getState().criarPost("  Olha só  ", "https://x/foto.jpg"));
    expect(publicados()).toEqual([
      {
        tipo: "postou",
        obra_id: null,
        dados: { legenda: "Olha só", imagem_url: "https://x/foto.jpg" },
      },
    ]);
  });

  it("sem texto e sem foto, não publica nada", async () => {
    await act(async () => useStore.getState().criarPost("   ", null));
    expect(publicarAtividades).not.toHaveBeenCalled();
  });

  // A preferência "o que seus amigos veem" é para os tipos AUTOMÁTICOS —
  // um post livre nasce do próprio botão Publicar, então passa mesmo
  // com a lista vazia (ver o `perfil` do beforeEach).
  it("publica mesmo com a preferência de feed toda desligada", async () => {
    await act(async () => useStore.getState().criarPost("Isso vale mesmo com tudo desligado"));
    expect(publicarAtividades).toHaveBeenCalledTimes(1);
  });

  it("sem rede, vai para a fila", async () => {
    semRede(true);
    await act(async () => useStore.getState().criarPost("Offline mas vai"));
    semRede(false);
    const op = filaLer().find((x) => x.t === "atividade");
    expect(op).toMatchObject({ tipo: "postou", obra_id: null });
    expect(publicarAtividades).not.toHaveBeenCalled();
  });
});
