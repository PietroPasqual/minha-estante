import { afterEach, beforeEach, expect, it, vi } from "vitest";

const servicos = vi.hoisted(() => ({ criar: vi.fn(), leitura: vi.fn(), atividade: vi.fn() }));
vi.mock("../services/estanteService", () => ({
  criarObra: servicos.criar,
  NotaNaoSalva: class extends Error {},
}));
vi.mock("../services/statsService", () => ({ registrarLeituraNoBanco: servicos.leitura }));
vi.mock("../services/feedService", () => ({ publicarAtividades: servicos.atividade }));
vi.mock("../services/midiasService", () => ({ vincular: vi.fn(async () => null) }));
import { useStore } from "./useStore";
import { filaConta, filaEnviar, filaLer, idRealDe } from "../lib/fila";

const rede = () => new Error("network response lost");
const duplicata = () => ({ code: "23505", message: "duplicate key" });
const banco = () => {
  const linhas = new Map();
  return {
    linhas,
    gravar: async (linha) => {
      if (linhas.has(linha.id)) throw duplicata();
      linhas.set(linha.id, { ...linha });
      throw rede();
    },
  };
};
const fns = () => ({
  criar: servicos.criar,
  atualizar: vi.fn(async () => {}),
  remover: vi.fn(async () => {}),
  leitura: servicos.leitura,
  atividade: (e) => servicos.atividade([e]),
});
beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  filaConta("synthetic-user");
  Object.defineProperty(navigator, "onLine", { value: true, configurable: true });
  useStore.setState({
    user: { id: "synthetic-user" },
    obras: [],
    leituras: [],
    streak: { atual: 0 },
    perfil: null,
    formAberto: null,
  });
  servicos.atividade.mockResolvedValue(undefined);
});
afterEach(() => vi.restoreAllMocks());

it("reenvia uma leitura aceita com a mesma identidade e instante após recarga e duas abas", async () => {
  const db = banco();
  servicos.leitura.mockImplementation((obra_id, delta, created_at, id) =>
    db.gravar({ obra_id, delta, created_at, id })
  );
  useStore.getState().registrarNoHistorico("synthetic-work", 3);
  await Promise.resolve();
  const [pendente] = filaLer();
  expect(pendente.opId).toBeTruthy();
  expect([...db.linhas.values()][0]).toMatchObject({
    id: pendente.opId,
    created_at: pendente.quando,
  });
  await vi.waitFor(() => expect(filaLer()[0].proximaTentativa).toBeTruthy());
  const depoisDoBackoff = Date.now() + 31000;
  vi.spyOn(Date, "now").mockReturnValue(depoisDoBackoff);
  // Outro módulo simula recarga/outra aba usando o mesmo localStorage.
  vi.resetModules();
  const outraAba = await import("../lib/fila");
  outraAba.filaConta("synthetic-user");
  await Promise.all([filaEnviar(fns()), outraAba.filaEnviar(fns())]);
  expect(db.linhas.size).toBe(1);
  expect([...db.linhas.values()].reduce((n, l) => n + l.delta, 0)).toBe(3);
  expect(filaLer()).toEqual([]);
});

it("reenvia cada evento aceito com seu próprio ID e instante originais", async () => {
  const db = banco();
  servicos.atividade.mockImplementation(async (eventos) => {
    for (const e of eventos) await db.gravar(e);
  });
  useStore.getState().publicarNoFeed([{ tipo: "iniciou", obra_id: "synthetic-work", dados: {} }]);
  await Promise.resolve();
  await Promise.resolve();
  const [pendente] = filaLer();
  expect(pendente.opId).toBeTruthy();
  expect([...db.linhas.values()][0]).toMatchObject({ id: pendente.opId, quando: pendente.quando });
  vi.resetModules();
  const outraAba = await import("../lib/fila");
  outraAba.filaConta("synthetic-user");
  await Promise.all([filaEnviar(fns()), outraAba.filaEnviar(fns())]);
  expect(db.linhas.size).toBe(1);
  expect(filaLer()).toEqual([]);
});

it.each(["formulario", "catalogo"])(
  "%s preserva o ID e o horário da obra aceita antes de perder a resposta",
  async (origem) => {
    const db = banco();
    servicos.criar.mockImplementation(db.gravar);
    if (origem === "formulario")
      await useStore.getState().salvarObra({ name: "Synthetic work", tipo: "manga" });
    else await useStore.getState().adicionarDoCatalogo({ titulo: "Synthetic work", tipo: "manga" });
    const pendente = filaLer().find((o) => o.t === "insert");
    expect(pendente).toBeTruthy();
    expect([...db.linhas.values()][0]).toMatchObject({
      id: idRealDe(pendente.tmp),
      created_at: pendente.obra.created_at,
    });
    vi.resetModules();
    const outraAba = await import("../lib/fila");
    outraAba.filaConta("synthetic-user");
    await Promise.all([filaEnviar(fns()), outraAba.filaEnviar(fns())]);
    expect(db.linhas.size).toBe(1);
    expect(filaLer()).toEqual([]);
  }
);

it("força o evento para a fila mesmo que o navegador ainda indique conexão", () => {
  useStore
    .getState()
    .publicarNoFeed([{ tipo: "finalizou", obra_id: "synthetic-work", dados: {} }], true);
  expect(servicos.atividade).not.toHaveBeenCalled();
  expect(filaLer()).toHaveLength(1);
});
it.each(["formulario-offline", "formulario-rede", "catalogo"])(
  "%s não afirma salvamento quando persistir a fila falha",
  async (origem) => {
    const original = useStore.getState().enfileirar;
    const form = { name: "Unsaved form" };
    useStore.setState({
      formAberto: form,
      toast: null,
      enfileirar: () => {
        useStore.setState({ toast: "Storage failed" });
        return false;
      },
    });
    servicos.criar.mockRejectedValue(rede());
    if (origem === "formulario-offline")
      Object.defineProperty(navigator, "onLine", { value: false, configurable: true });
    try {
      if (origem === "catalogo")
        await useStore.getState().adicionarDoCatalogo({ titulo: "Synthetic work", tipo: "manga" });
      else expect(await useStore.getState().salvarObra({ name: "Synthetic work" })).toBe(false);
      expect(useStore.getState().toast).toBe("Storage failed");
      expect(useStore.getState().formAberto).toBe(form);
      expect(servicos.atividade).not.toHaveBeenCalled();
      expect(useStore.getState().obras).toEqual([]);
    } finally {
      useStore.setState({ enfileirar: original });
    }
  }
);
it.each(["formulario", "catalogo"])(
  "%s não duplica a obra se Realtime chega antes da resposta perdida",
  async (origem) => {
    servicos.criar.mockImplementation(async (obra) => {
      useStore.getState().definirObras([obra]);
      throw rede();
    });
    if (origem === "formulario") await useStore.getState().salvarObra({ name: "Synthetic work" });
    else await useStore.getState().adicionarDoCatalogo({ titulo: "Synthetic work", tipo: "manga" });
    const pendente = filaLer().find((o) => o.t === "insert");
    expect(pendente.tentado).toBe(true);
    expect(useStore.getState().obras).toHaveLength(1);
    expect(useStore.getState().obras[0].id).toBe(pendente.tmp);
  }
);
