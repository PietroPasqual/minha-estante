import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

const criarObra = vi.fn(async (o) => ({ ...o, id: "real_123" }));
const atualizarObra = vi.fn(async () => ({}));
const removerObra = vi.fn(async () => {});

vi.mock("../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  criarObra: (...a) => criarObra(...a),
  atualizarObra: (...a) => atualizarObra(...a),
  removerObra: (...a) => removerObra(...a),
}));
vi.mock("../services/statsService", () => ({
  registrarLeituraNoBanco: vi.fn(async () => ({})),
  leiturasPorSemana: vi.fn(async () => ({ inicios: [], valores: [] })),
  leiturasRecentes: vi.fn(async () => []),
  leiturasDaObra: vi.fn(async () => []),
  inicioSemana: (d) => d,
}));

import { useStore } from "./useStore";
import { filaLer, filaLimpar, filaAdd } from "../lib/fila";

const online = (v) => Object.defineProperty(navigator, "onLine", { value: v, configurable: true });

const obra = (id, p = {}) => ({
  id,
  user_id: "u1",
  name: "Berserk",
  chapter: 10,
  status: "lendo",
  tags: [],
  updated_at: "2026-01-01T12:00:00.000Z",
  created_at: "2026-01-01T12:00:00.000Z",
  ...p,
});

// A fila em si (lib/fila.js) já tem os seus testes. O que faltava era a
// costura no store: quem decide QUANDO enviar, e o que fazer com o id
// real que volta do banco. Uma obra criada offline vive com id "tmp_…";
// se esse id não for trocado pelo real depois do envio, toda edição
// seguinte mira uma linha que não existe.
describe("sincronizar: a costura entre a fila e a estante", () => {
  beforeEach(() => {
    filaLimpar();
    criarObra.mockClear();
    atualizarObra.mockClear();
    removerObra.mockClear();
    criarObra.mockImplementation(async (o) => ({ ...o, id: "real_123" }));
    online(true);
    useStore.setState({ user: { id: "u1" }, obras: [], toast: null, pendentes: 0 });
  });
  afterEach(() => online(true));

  it("remapeia sem duplicar a confirmação que o Realtime trouxe durante o envio", async () => {
    const tmp = "tmp_12345678-1234-4123-8123-123456789012";
    const real = tmp.slice(4);
    useStore.setState({ obras: [obra(tmp, { chapter: 4 })] });
    useStore.getState().enfileirar({ t: "insert", tmp, obra: obra(real) });
    criarObra.mockImplementationOnce(async (o) => {
      useStore.setState({ obras: [...useStore.getState().obras, obra(real)] });
      return o;
    });
    await useStore.getState().sincronizar();
    expect(useStore.getState().obras).toEqual([obra(real, { chapter: 4 })]);
  });

  it("sem internet, nem tenta enviar", async () => {
    online(false);
    useStore.getState().enfileirar({ t: "insert", tmp: "tmp_1", obra: obra("tmp_1") });
    await useStore.getState().sincronizar();
    expect(criarObra).not.toHaveBeenCalled();
    expect(filaLer()).toHaveLength(1);
  });

  it("sem ninguém logado, não envia (a fila é da conta anterior)", async () => {
    useStore.setState({ user: null });
    filaAdd({ t: "insert", tmp: "tmp_1", obra: obra("tmp_1") });
    useStore.setState({ pendentes: 1 });
    await useStore.getState().sincronizar();
    expect(criarObra).not.toHaveBeenCalled();
  });

  it("fila vazia não gera requisição nem aviso", async () => {
    await useStore.getState().sincronizar();
    expect(criarObra).not.toHaveBeenCalled();
    expect(useStore.getState().toast).toBeNull();
  });

  it("o id temporário vira o id real na estante", async () => {
    useStore.setState({ obras: [obra("tmp_1")] });
    useStore.getState().enfileirar({ t: "insert", tmp: "tmp_1", obra: obra("tmp_1") });

    await useStore.getState().sincronizar();

    expect(useStore.getState().obras.map((o) => o.id)).toEqual(["real_123"]);
    expect(filaLer()).toHaveLength(0);
    expect(useStore.getState().pendentes).toBe(0);
  });

  it("as outras obras não são tocadas no remapeamento", async () => {
    useStore.setState({ obras: [obra("tmp_1"), obra("o9", { name: "Vagabond" })] });
    useStore.getState().enfileirar({ t: "insert", tmp: "tmp_1", obra: obra("tmp_1") });

    await useStore.getState().sincronizar();

    const nomes = useStore.getState().obras.map((o) => [o.id, o.name]);
    expect(nomes).toEqual([
      ["real_123", "Berserk"],
      ["o9", "Vagabond"],
    ]);
  });

  it("o que falha continua pendente para a próxima tentativa", async () => {
    criarObra.mockRejectedValueOnce(new Error("Failed to fetch"));
    useStore.setState({ obras: [obra("tmp_1")] });
    useStore.getState().enfileirar({ t: "insert", tmp: "tmp_1", obra: obra("tmp_1") });

    await useStore.getState().sincronizar();

    expect(filaLer()).toHaveLength(1);
    expect(useStore.getState().pendentes).toBe(1);
    expect(useStore.getState().obras[0].id).toBe("tmp_1"); // sem id real, sem troca
  });

  it("avisa quantas alterações subiram", async () => {
    useStore.getState().enfileirar({ t: "update", id: "o1", fields: { chapter: 5 } });
    await useStore.getState().sincronizar();
    expect(useStore.getState().toast.msg).toContain("1 alteração");

    useStore.setState({ toast: null });
    useStore.getState().enfileirar({ t: "update", id: "o1", fields: { chapter: 6 } });
    useStore.getState().enfileirar({ t: "update", id: "o2", fields: { chapter: 7 } });
    await useStore.getState().sincronizar();
    expect(useStore.getState().toast.msg).toContain("2 alterações");
  });

  it("o contador de pendentes acompanha a fila", () => {
    expect(useStore.getState().pendentes).toBe(0);
    useStore.getState().enfileirar({ t: "update", id: "o1", fields: { chapter: 1 } });
    expect(useStore.getState().pendentes).toBe(1);
    useStore.getState().enfileirar({ t: "update", id: "o2", fields: { chapter: 1 } });
    expect(useStore.getState().pendentes).toBe(2);
    // update repetido da mesma obra funde: continua 2
    useStore.getState().enfileirar({ t: "update", id: "o1", fields: { chapter: 9 } });
    expect(useStore.getState().pendentes).toBe(2);
  });
});
