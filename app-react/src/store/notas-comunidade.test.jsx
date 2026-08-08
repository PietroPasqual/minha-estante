import { describe, it, expect, beforeEach, vi } from "vitest";

const listarObras = vi.fn(async () => []);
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

const notasDaComunidade = vi.fn(async () => ({}));
vi.mock("../services/notasService", () => ({
  notasDaComunidade: (...a) => notasDaComunidade(...a),
}));

import { useStore } from "./useStore";

const obra = (id, midia_id) => ({
  id,
  name: "Obra " + id,
  chapter: 1,
  status: "lendo",
  tags: [],
  midia_id,
});

// A busca das notas vive num `requestIdleCallback` (ou num `setTimeout`
// onde ele não existe). Sem controlar o relógio, o teste terminaria
// antes de a busca sair e passaria vazio — verde por não ter medido
// nada.
const deixarOTempoPassar = async () => {
  await vi.advanceTimersByTimeAsync(2000);
};

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  listarObras.mockClear();
  notasDaComunidade.mockClear();
  notasDaComunidade.mockResolvedValue({});
  useStore.setState({
    user: { id: "u1" },
    obras: [],
    notasComunidade: {},
    carregando: true,
    novidades: {},
    leituras: [],
    streak: { atual: 0, hojeLido: false },
    melhor: 0,
    toast: null,
  });
});

describe("a média da comunidade entra depois da estante", () => {
  it("pergunta pelas mídias das obras carregadas", async () => {
    listarObras.mockResolvedValueOnce([obra("1", "cat-a"), obra("2", "cat-b")]);
    notasDaComunidade.mockResolvedValueOnce({ "cat-a": { media: 7.4, n: 12 } });

    await useStore.getState().carregarObras();
    await deixarOTempoPassar();

    expect(notasDaComunidade).toHaveBeenCalledWith(["cat-a", "cat-b"]);
    expect(useStore.getState().notasComunidade).toEqual({ "cat-a": { media: 7.4, n: 12 } });
  });

  // Obra cadastrada à mão não tem vínculo com o catálogo. Uma estante
  // inteira assim não pode virar uma ida ao banco por nada.
  it("estante sem nenhum vínculo com o catálogo não consulta", async () => {
    listarObras.mockResolvedValueOnce([obra("1", null), obra("2", undefined)]);

    await useStore.getState().carregarObras();
    await deixarOTempoPassar();

    expect(notasDaComunidade).not.toHaveBeenCalled();
  });

  // ---------- e não pode segurar a tela ----------
  // O `await carregarObras()` tem de voltar com a estante desenhada e o
  // `carregando` já em false; a média chega quando chegar. Se a busca
  // migrar para dentro do fluxo principal, este teste cai: a estante
  // ficaria presa atrás de uma consulta que é enfeite.
  it("a estante não espera pela média", async () => {
    listarObras.mockResolvedValueOnce([obra("1", "cat-a")]);
    notasDaComunidade.mockImplementationOnce(() => new Promise(() => {}));

    await useStore.getState().carregarObras();

    expect(useStore.getState().carregando).toBe(false);
    expect(useStore.getState().obras).toHaveLength(1);
  });

  // O serviço engole o erro que o PostgREST devolve, mas uma queda de
  // rede no meio vira exceção de verdade. Ela não pode escapar: a
  // estante já está na tela, e nada disto vale um toast.
  it("falha na busca não vira erro na cara de ninguém", async () => {
    listarObras.mockResolvedValueOnce([obra("1", "cat-a")]);
    notasDaComunidade.mockRejectedValueOnce(new Error("Failed to fetch"));

    await useStore.getState().carregarObras();
    await deixarOTempoPassar();

    expect(useStore.getState().toast).toBe(null);
    expect(useStore.getState().notasComunidade).toEqual({});
  });
});

// Trocar de conta apaga tudo que era da anterior. A média não é dado
// pessoal, mas o mapa é indexado pelas mídias da estante de ANTES — e a
// regra desta casa é uma só: trocou de conta, nada de antes fica na
// tela.
describe("trocar de conta", () => {
  it("limpa as notas junto com o resto", () => {
    useStore.setState({ notasComunidade: { "cat-a": { media: 9, n: 5 } } });
    useStore.getState().setUser({ id: "u2" });
    expect(useStore.getState().notasComunidade).toEqual({});
  });
});
