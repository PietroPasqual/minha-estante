import { describe, it, expect, beforeEach, vi } from "vitest";

const { atualizarObra, lerObra, publicarAtividades } = vi.hoisted(() => ({
  atualizarObra: vi.fn(async (id, campos) => ({ id, ...campos })),
  lerObra: vi.fn(async () => null),
  publicarAtividades: vi.fn(async () => {}),
}));
vi.mock("../services/estanteService", async (importOriginal) => ({
  ...(await importOriginal()),
  atualizarObra: (...a) => atualizarObra(...a),
  lerObra: (...a) => lerObra(...a),
  listarObras: vi.fn(async () => []),
  criarObra: vi.fn(async (o) => ({ ...o, id: "novo" })),
  removerObra: vi.fn(async () => {}),
}));
vi.mock("../services/feedService", () => ({
  publicarAtividades: (...a) => publicarAtividades(...a),
  paginaDoFeed: vi.fn(async () => []),
  repostsDaPagina: vi.fn(async () => ({})),
}));
vi.mock("../services/statsService", () => ({
  registrarLeituraNoBanco: vi.fn(async () => {}),
  leiturasPorSemana: vi.fn(async () => ({ inicios: [], valores: [] })),
  leiturasRecentes: vi.fn(async () => []),
  leiturasDaObra: vi.fn(async () => []),
  inicioSemana: (d) => d,
}));

import { useStore } from "./useStore";

const obra = (p = {}) => ({
  id: "o1",
  user_id: "u1",
  name: "Berserk",
  status: "lendo",
  chapter: 10,
  tags: [],
  favorite: false,
  rating: null,
  resenha: null,
  resenha_spoiler: false,
  tipo: "manga",
  updated_at: "2026-01-01T00:00:00.000Z",
  ...p,
});

const publicados = () => publicarAtividades.mock.calls.flatMap((c) => c[0]);
const recusa = () => Object.assign(new Error("violates check constraint"), { code: "23514" });

beforeEach(() => {
  atualizarObra.mockClear();
  lerObra.mockClear();
  publicarAtividades.mockClear();
  atualizarObra.mockImplementation(async (id, campos) => ({ id, ...campos }));
  lerObra.mockResolvedValue(null);
  publicarAtividades.mockImplementation(async () => {});
  useStore.setState({
    user: { id: "u1" },
    obras: [obra()],
    perfil: { user_id: "u1", feed_tipos: ["resenhou"] },
    toast: null,
  });
});

describe("salvarResenha", () => {
  it("atualiza a obra na tela antes de gravar", async () => {
    await useStore.getState().salvarResenha("o1", { resenha: "Muito bom." });
    expect(useStore.getState().obras[0].resenha).toBe("Muito bom.");
  });

  it("grava no banco os campos certos", async () => {
    await useStore.getState().salvarResenha("o1", { resenha: "Muito bom.", resenha_spoiler: true });
    expect(atualizarObra).toHaveBeenCalledWith("o1", {
      resenha: "Muito bom.",
      resenha_spoiler: true,
    });
  });

  // `resenhou` saiu do TIPOS_GRAVADOS (lib/feed.js): o feed é só
  // leitura e nenhuma tela lia mais o anúncio. A resenha em si continua
  // gravada na obra — o que não nasce é a linha em `atividades`.
  it("primeira resenha grava na obra e não publica evento", async () => {
    await useStore.getState().salvarResenha("o1", { resenha: "Muito bom, recomendo." });
    expect(atualizarObra).toHaveBeenCalled();
    expect(publicados()).toEqual([]);
  });

  // Editar uma resenha que já existia não é post novo.
  it("editar uma resenha existente não publica de novo", async () => {
    useStore.setState({ obras: [obra({ resenha: "Versão antiga." })] });
    await useStore.getState().salvarResenha("o1", { resenha: "Versão nova." });
    expect(publicarAtividades).not.toHaveBeenCalled();
  });

  it("obra inexistente não quebra", async () => {
    await useStore.getState().salvarResenha("fantasma", { resenha: "x" });
    expect(atualizarObra).not.toHaveBeenCalled();
  });

  it("banco recusa: desfaz e avisa, como qualquer outro campo", async () => {
    atualizarObra.mockRejectedValue(recusa());
    lerObra.mockResolvedValue(obra({ resenha: null }));
    await useStore.getState().salvarResenha("o1", { resenha: "Muito bom." });
    expect(useStore.getState().obras[0].resenha).toBe(null);
    expect(useStore.getState().toast.msg).toMatch(/Não foi possível salvar/);
  });
});
