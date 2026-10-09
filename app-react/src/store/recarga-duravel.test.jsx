import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render } from "@testing-library/react";
const servicos = vi.hoisted(() => ({ atualizar: vi.fn(), listar: vi.fn(), leitura: vi.fn() }));
vi.mock("../services/estanteService", async (real) => ({
  ...(await real()),
  atualizarObra: servicos.atualizar,
  listarObras: servicos.listar,
  lerObra: vi.fn(async () => ({ id: "o1", user_id: "A", chapter: 8, status: "lendo" })),
}));
vi.mock("../services/statsService", () => ({
  registrarLeituraNoBanco: servicos.leitura,
  leiturasRecentes: vi.fn(async () => []),
}));
vi.mock("../services/metaService", () => ({ salvarMeta: vi.fn(async () => {}) }));
vi.mock("../services/notasService", () => ({ notasDaComunidade: vi.fn(async () => ({})) }));
import { useStore } from "./useStore";
import { useSync } from "../hooks/useSync";
import { filaConta, filaLer, filaAdd, filaEnviar, filaExecutar, filaGravar } from "../lib/fila";
import { gravarObrasNoCache, lerCache } from "../lib/cache";
const original = useStore.getState();
const obra = {
  id: "o1",
  user_id: "A",
  name: "Sintética",
  chapter: 8,
  status: "lendo",
  tipo: "manga",
  tags: [],
};
const adiada = () => {
  let resolver;
  const promessa = new Promise((r) => {
    resolver = r;
  });
  return { promessa, resolver };
};
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-10-08T12:00:00Z"));
  vi.clearAllMocks();
  localStorage.clear();
  filaConta("A");
  Object.defineProperty(navigator, "onLine", { value: true, configurable: true });
  servicos.atualizar
    .mockReset()
    .mockImplementation(async (id, campos) => ({ ...obra, id, ...campos }));
  servicos.listar.mockReset().mockResolvedValue([obra]);
  servicos.leitura.mockReset().mockResolvedValue(undefined);
  useStore.setState({
    ...original,
    user: { id: "A" },
    obras: [obra],
    leituras: [],
    novidades: {},
    selecionadas: [],
    pendentes: 0,
    proximoEnvio: null,
    toast: null,
    perfil: null,
    formAberto: null,
  });
});
afterEach(() => {
  cleanup();
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it("persiste capítulo e identidade da leitura antes dos450ms, sem depender de pagehide", () => {
  useStore.getState().mudarCap("o1", 1);
  const fila = filaLer();
  expect(fila).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ t: "update", id: "o1", fields: { chapter: 9 } }),
      expect.objectContaining({ t: "leitura", id: "o1", delta: 1, opId: expect.any(String) }),
    ])
  );
  expect(servicos.atualizar).not.toHaveBeenCalled();
  expect(JSON.parse(localStorage.getItem("sync:fila:A"))).toHaveLength(2);
});

it("destruir o módulo durante a requisição deixa intenção suficiente para recuperar9", async () => {
  const rede = adiada();
  servicos.atualizar.mockReturnValueOnce(rede.promessa);
  const salvando = useStore.getState().salvarCampos("o1", { chapter: 9 }, "capítulo");
  expect(filaLer()).toEqual([expect.objectContaining({ fields: { chapter: 9 } })]);
  vi.resetModules();
  const recarregada = await import("../lib/fila");
  recarregada.filaConta("A");
  let banco = 8;
  await recarregada.filaEnviar({
    atualizar: async (_id, fields) => {
      banco = fields.chapter;
    },
  });
  expect(banco).toBe(9);
  expect(recarregada.filaLer()).toEqual([]);
  rede.resolver({ ...obra, chapter: 9 });
  await salvando;
});

it("recarga protege9 pendente da consulta que ainda retorna8", async () => {
  useStore.getState().mudarCap("o1", 1);
  // O novo carregamento começa do cache persistido, sem depender do timer antigo.
  gravarObrasNoCache("A", [{ ...obra, chapter: 9 }]);
  await useStore.getState().carregarObras();
  expect(useStore.getState().obras[0].chapter).toBe(9);
  expect(lerCache("obras", "A")[0].chapter).toBe(9);
});

it("resposta iniciada antes da edição não apaga9 já confirmado", async () => {
  const carga = adiada();
  servicos.listar.mockReturnValueOnce(carga.promessa);
  const carregando = useStore.getState().carregarObras();
  await useStore.getState().definirCap("o1", 9);
  expect(filaLer().filter((o) => o.t === "update")).toEqual([]);
  carga.resolver([obra]);
  await carregando;
  expect(useStore.getState().obras[0].chapter).toBe(9);
});

it("agrupa o delta sem duplicar leituras e cancela-o quando o progresso volta", () => {
  useStore.getState().mudarCap("o1", 1);
  const identidade = filaLer().find((o) => o.t === "leitura").opId;
  useStore.getState().mudarCap("o1", 1);
  expect(filaLer().filter((o) => o.t === "leitura")).toEqual([
    expect.objectContaining({ delta: 2, opId: identidade }),
  ]);
  useStore.getState().mudarCap("o1", -2);
  expect(filaLer().filter((o) => o.t === "leitura")).toEqual([]);
});

it("status e anotação online ficam duráveis enquanto a confirmação não chega", async () => {
  const rede = adiada();
  servicos.atualizar.mockReturnValueOnce(rede.promessa);
  const gravando = useStore
    .getState()
    .salvarOpcional("o1", { status: "em_pausa", notes: "rascunho" }, "obra");
  expect(filaLer()).toEqual([
    expect.objectContaining({ fields: { status: "em_pausa", notes: "rascunho" } }),
  ]);
  rede.resolver({});
  expect(await gravando).toBe("confirmado");
  expect(filaLer()).toEqual([]);
});

it("uma intenção nova10 não é ultrapassada pelo retry antigo9", async () => {
  let banco = 8;
  servicos.atualizar.mockRejectedValueOnce(new Error("Failed to fetch"));
  expect(await useStore.getState().salvarCampos("o1", { chapter: 9 }, "capítulo")).toBe("pendente");
  servicos.atualizar.mockImplementation(async (_id, campos) => {
    banco = campos.chapter;
  });
  expect(await useStore.getState().salvarCampos("o1", { chapter: 10 }, "capítulo")).toBe(
    "pendente"
  );
  expect(banco).toBe(8);
  await vi.advanceTimersByTimeAsync(31000);
  await useStore.getState().sincronizar({ silencioso: true });
  expect(banco).toBe(10);
  expect(filaLer()).toEqual([]);
});

it("fila não manda10 durante backoff de9 quando ambas já existem", async () => {
  let banco = 8;
  const espera = adiada();
  filaAdd({ t: "update", id: "o1", fields: { chapter: 9 } });
  const atualizar = vi
    .fn()
    .mockReturnValueOnce(espera.promessa)
    .mockImplementation(async (_id, campos) => {
      banco = campos.chapter;
    });
  const enviando = filaEnviar({ atualizar });
  filaAdd({ t: "update", id: "o1", fields: { chapter: 10 } });
  // Falha real de transporte após a segunda intenção ter sido guardada.
  espera.resolver(Promise.reject(new Error("network unavailable")));
  await enviando;
  await filaEnviar({ atualizar });
  expect(atualizar).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(31000);
  await filaEnviar({ atualizar });
  expect(banco).toBe(10);
  expect(filaLer()).toEqual([]);
});

it("ack antigo não remove revisão nova escrita por outra aba", async () => {
  filaAdd({ t: "update", id: "o1", fields: { chapter: 9 }, opId: "primeira" });
  const espera = adiada();
  const enviando = filaExecutar("primeira", () => espera.promessa);
  const [anterior] = filaLer();
  // Simula outra instância, sem o noAr deste módulo.
  filaGravar([{ ...anterior, rev: "nova-revisao", opId: "segunda", fields: { chapter: 10 } }]);
  espera.resolver({ resultado: "confirmado" });
  await enviando;
  expect(filaLer()).toEqual([
    expect.objectContaining({ opId: "segunda", fields: { chapter: 10 } }),
  ]);
});

function App() {
  useSync();
  return null;
}
describe("ciclo de vida", () => {
  it("pagehide ainda visible faz flush somente local", () => {
    const flush = vi.fn();
    useStore.setState({ gravarCapsPendentes: flush, sincronizar: vi.fn() });
    Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
    render(<App />);
    act(() => window.dispatchEvent(new Event("pagehide")));
    expect(flush).toHaveBeenCalledWith({ apenasFila: true });
  });
  it("restaurar fila com leitura ainda em debounce agenda envio no prazo", async () => {
    useStore.getState().mudarCap("o1", 1);
    render(<App />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(600);
    });
    expect(servicos.atualizar).toHaveBeenCalledWith("o1", { chapter: 9 });
    expect(servicos.leitura).toHaveBeenCalledTimes(1);
    expect(filaLer()).toEqual([]);
  });
});

it("carga iniciada com cache9 não volta a8 se o replay9 já confirmou e saiu da fila", async () => {
  const carga = adiada();
  servicos.listar.mockReturnValueOnce(carga.promessa);
  gravarObrasNoCache("A", [{ ...obra, chapter: 9 }]);
  filaAdd({ t: "update", id: "o1", fields: { chapter: 9 } });
  useStore.setState({ obras: [{ ...obra, chapter: 9 }], pendentes: 1 });
  const carregando = useStore.getState().carregarObras();
  await useStore.getState().sincronizar({ silencioso: true });
  expect(filaLer()).toEqual([]);
  carga.resolver([obra]);
  await carregando;
  expect(useStore.getState().obras[0].chapter).toBe(9);
  expect(lerCache("obras", "A")[0].chapter).toBe(9);
});

it("uma obra adicionada enquanto a consulta antiga aguardava não desaparece", async () => {
  const carga = adiada();
  servicos.listar.mockReturnValueOnce(carga.promessa);
  const carregando = useStore.getState().carregarObras();
  useStore.getState().definirObras([{ ...obra, id: "nova" }, obra]);
  carga.resolver([obra]);
  await carregando;
  expect(useStore.getState().obras.map((o) => o.id)).toEqual(["nova", "o1"]);
});

it.each(["sucesso", "rede"])(
  "cota local não impede tentativa online: %s distingue ACK de memória",
  async (caso) => {
    const originalSet = Storage.prototype.setItem;
    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (key, value) {
      if (key.startsWith("sync:fila:"))
        throw new DOMException("Quota exceeded", "QuotaExceededError");
      return originalSet.call(this, key, value);
    });
    if (caso === "rede") servicos.atualizar.mockRejectedValueOnce(new Error("Failed to fetch"));
    const resultado = await useStore.getState().salvarCampos("o1", { chapter: 9 }, "capítulo");
    expect(servicos.atualizar).toHaveBeenCalledWith("o1", { chapter: 9 });
    expect(resultado).toBe(caso === "sucesso" ? "confirmado" : "temporario");
    if (caso === "rede") expect(useStore.getState().toast.msg).toMatch(/só até fechar a aba/);
    spy.mockRestore();
    filaGravar([]);
  }
);

it("reversão de capítulo recusado preserva favorito mais novo ainda aguardando", async () => {
  const volta = adiada();
  const estante = await import("../services/estanteService");
  estante.lerObra.mockReturnValueOnce(volta.promessa);
  servicos.atualizar.mockRejectedValueOnce(
    Object.assign(new Error("permission denied"), { code: "42501" })
  );
  const recusada = useStore.getState().salvarCampos("o1", { chapter: 9 }, "capítulo");
  await Promise.resolve();
  await Promise.resolve();
  const favorita = useStore.getState().toggleFavorito("o1");
  volta.resolver({ ...obra, favorite: false });
  await recusada;
  await favorita;
  expect(useStore.getState().obras[0]).toMatchObject({ chapter: 8, favorite: true });
});

it("edição válida não herda campos recusados nem libera o feed da falha antiga", async () => {
  filaAdd({
    t: "update",
    id: "o1",
    fields: { chapter: 9999999, status: "finalizado" },
    opId: "recusada",
  });
  filaAdd({ t: "atividade", obra_id: "o1", tipo: "finalizou", dados: {}, opId: "feed-recusa" });
  await filaEnviar({
    atualizar: async () => {
      throw { code: "23514", message: "invalid chapter" };
    },
  });
  const diagnostico = filaLer()[0];
  expect(diagnostico.quarentena).toBe(true);
  expect(await useStore.getState().salvarCampos("o1", { chapter: 9 }, "capítulo")).toBe(
    "confirmado"
  );
  expect(servicos.atualizar).toHaveBeenCalledExactlyOnceWith("o1", { chapter: 9 });
  const atividade = vi.fn();
  await filaEnviar({ atualizar: servicos.atualizar, atividade });
  expect(atividade).not.toHaveBeenCalled();
  expect(filaLer()).toEqual([diagnostico, expect.objectContaining({ opId: "feed-recusa" })]);
});

it("feed novo acompanha sua própria gravação sem liberar evento de update em quarentena", async () => {
  filaAdd({ t: "update", id: "o1", fields: { chapter: -1 }, opId: "recusada" });
  filaAdd({ t: "atividade", obra_id: "o1", tipo: "finalizou", opId: "feed-recusa" });
  await filaEnviar({
    atualizar: async () => {
      throw { code: "23514" };
    },
  });
  filaAdd({ t: "update", id: "o1", fields: { chapter: 9 }, opId: "nova" });
  filaAdd({ t: "atividade", obra_id: "o1", tipo: "iniciou", opId: "feed-novo" });
  await filaEnviar({ atualizar: servicos.atualizar });
  const atividade = vi.fn();
  await filaEnviar({ atualizar: servicos.atualizar, atividade });
  expect(servicos.atualizar).toHaveBeenCalledExactlyOnceWith("o1", { chapter: 9 });
  expect(atividade).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ id: "feed-novo" }));
  expect(filaLer().map((o) => o.opId)).toEqual(["recusada", "feed-recusa"]);
});

it("rearma o prazo zero consumido quando entra uma escrita durante o sync demorado", async () => {
  const primeira = adiada();
  servicos.atualizar.mockReturnValueOnce(primeira.promessa);
  render(<App />);
  act(() => useStore.getState().enfileirar({ t: "update", id: "o1", fields: { chapter: 9 } }));
  await act(async () => {
    await vi.advanceTimersByTimeAsync(20);
  });
  expect(servicos.atualizar).toHaveBeenCalledTimes(1);
  act(() => useStore.getState().enfileirar({ t: "update", id: "o2", fields: { chapter: 3 } }));
  await act(async () => {
    primeira.resolver({});
    await Promise.resolve();
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(100);
  });
  expect(servicos.atualizar).toHaveBeenCalledWith("o2", { chapter: 3 });
  expect(filaLer()).toEqual([]);
});

it("fila sem progresso não vira polling a cada 10ms", async () => {
  filaAdd({ t: "update", id: "tmp_orfa", fields: { chapter: 9 } });
  useStore.getState().atualizarFila();
  const sincronizar = vi.fn(useStore.getState().sincronizar);
  useStore.setState({ sincronizar });
  render(<App />);
  await act(async () => {
    await vi.advanceTimersByTimeAsync(100);
  });
  const chamadas = sincronizar.mock.calls.length;
  await act(async () => {
    await vi.advanceTimersByTimeAsync(100);
  });
  expect(sincronizar).toHaveBeenCalledTimes(chamadas);
  expect(filaLer()).toHaveLength(1);
});
