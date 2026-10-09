import { describe, it, expect, beforeEach, vi } from "vitest";
import { act } from "@testing-library/react";

const atualizarObra = vi.hoisted(() => vi.fn(async (id, campos) => ({ id, ...campos })));
vi.mock("../services/estanteService", async (importOriginal) => ({
  ...(await importOriginal()),
  listarObras: vi.fn(async () => []),
  atualizarObra: (...a) => atualizarObra(...a),
  criarObra: vi.fn(async (o) => ({ ...o, id: "real" })),
  removerObra: vi.fn(async () => {}),
  lerObra: vi.fn(async () => null),
}));
vi.mock("../services/statsService", () => ({
  registrarLeituraNoBanco: vi.fn(async () => {}),
  leiturasPorSemana: vi.fn(async () => ({ inicios: [], valores: [] })),
  leiturasRecentes: vi.fn(async () => []),
  leiturasDaObra: vi.fn(async () => []),
  inicioSemana: (d) => d,
}));

import { useStore } from "./useStore";
import { filaLer, filaLimpar } from "../lib/fila";

const obra = (id, p = {}) => ({
  id,
  name: `Obra ${id}`,
  chapter: 10,
  status: "lendo",
  favorite: false,
  tags: [],
  last_chapter: null,
  tipo: "manga",
  created_at: "2025-01-01T12:00:00.000Z",
  updated_at: "2026-01-04T12:00:00.000Z",
  ...p,
});

const montar = (obras) =>
  useStore.setState({
    obras,
    user: { id: "u1" },
    novidades: {},
    toast: null,
    selecionadas: [],
    confirmarId: null,
  });

const doBanco = (id) => atualizarObra.mock.calls.filter((c) => c[0] === id).pop()?.[1];
// Terminar pelo capítulo dispara DUAS gravações — a do capítulo e a do
// status —, e a do capítulo pode chegar por último. O carimbo é
// procurado em qualquer uma delas, não só na última.
const carimboNoBanco = (id) =>
  atualizarObra.mock.calls
    .filter((c) => c[0] === id)
    .map((c) => c[1])
    .find((f) => f.finalizacoes);
const naTela = (id) => useStore.getState().obras.find((o) => o.id === id);

beforeEach(() => {
  localStorage.clear();
  filaLimpar();
  atualizarObra.mockClear();
  atualizarObra.mockImplementation(async (id, campos) => ({ id, ...campos }));
});

// ---------- as quatro portas ----------
// Uma obra vira "Finalizado" por quatro caminhos. Carimbar em cada um
// deles é como o `tipo` sumiu da consulta de atividade: uma hora alguém
// acrescenta o quinto. A regra mora em `carimbarFim`, e estes testes
// existem para provar que nenhuma porta a contorna.
describe("terminar por qualquer caminho grava a data", () => {
  it("batendo no último capítulo", async () => {
    montar([obra("1", { chapter: 227, last_chapter: 228 })]);
    await act(async () => {
      useStore.getState().mudarCap("1", +1);
      await useStore.getState().gravarCapPendente("1");
    });
    expect(naTela("1").status).toBe("finalizado");
    expect(naTela("1").finalizacoes).toHaveLength(1);
    expect(carimboNoBanco("1").finalizacoes).toHaveLength(1);
  });

  it("pelo <select> do card e pelos outros caminhos de status", async () => {
    montar([obra("1")]);
    await act(async () => useStore.getState().mudarStatus("1", "finalizado"));
    expect(naTela("1").finalizacoes).toHaveLength(1);
    expect(doBanco("1").finalizacoes).toHaveLength(1);
  });

  it("pela barra de seleção, em lote", async () => {
    montar([obra("1"), obra("2"), obra("3")]);
    useStore.setState({ selecionadas: ["1", "2", "3"] });
    await act(async () => useStore.getState().aplicarEmLote({ status: "finalizado" }, "status"));
    for (const id of ["1", "2", "3"]) expect(naTela(id).finalizacoes).toHaveLength(1);
  });

  // O lote é o caminho que mais fácil daria errado: uma mudança só para
  // todas carimbaria de novo quem já tinha terminado.
  it("no lote, quem já estava finalizado não ganha data nova", async () => {
    montar([
      obra("1"),
      obra("2", { status: "finalizado", finalizacoes: ["2025-03-01T00:00:00.000Z"] }),
    ]);
    useStore.setState({ selecionadas: ["1", "2"] });
    await act(async () => useStore.getState().aplicarEmLote({ status: "finalizado" }, "status"));

    expect(naTela("1").finalizacoes).toHaveLength(1);
    expect(naTela("2").finalizacoes).toEqual(["2025-03-01T00:00:00.000Z"]);
  });

  it("mudar de status sem ser para finalizado não inventa data", async () => {
    montar([obra("1")]);
    await act(async () => useStore.getState().mudarStatus("1", "em_pausa"));
    expect(naTela("1").finalizacoes).toBeUndefined();
    expect(doBanco("1")).toEqual({ status: "em_pausa" });
  });
});

// ---------- o desfazer ----------
describe("o Desfazer do toast apaga a data que acabou de nascer", () => {
  it("volta o status e a lista ao que eram", async () => {
    montar([obra("1", { chapter: 227, last_chapter: 228 })]);
    await act(async () => {
      useStore.getState().mudarCap("1", +1);
      await useStore.getState().gravarCapPendente("1");
    });
    expect(naTela("1").finalizacoes).toHaveLength(1);

    await act(async () => {
      useStore.getState().toast.desfazer();
      await Promise.resolve();
    });
    expect(naTela("1").status).toBe("lendo");
    expect(naTela("1").finalizacoes).toEqual([]);
    // o desfazer é a última coisa a gravar
    expect(doBanco("1")).toEqual({ status: "lendo", finalizacoes: [] });
  });

  // Uma obra relida já tem datas antigas. O desfazer tira só a nova.
  it("as datas de leituras anteriores sobrevivem ao desfazer", async () => {
    montar([
      obra("1", {
        chapter: 227,
        last_chapter: 228,
        releituras: ["2026-01-05T00:00:00.000Z"],
        finalizacoes: ["2025-03-01T00:00:00.000Z"],
      }),
    ]);
    await act(async () => {
      useStore.getState().mudarCap("1", +1);
      await useStore.getState().gravarCapPendente("1");
    });
    expect(naTela("1").finalizacoes).toHaveLength(2);

    await act(async () => {
      useStore.getState().toast.desfazer();
      await Promise.resolve();
    });
    expect(naTela("1").finalizacoes).toEqual(["2025-03-01T00:00:00.000Z"]);
  });
});

// ---------- quem não rodou o SQL ----------
// Sem a coluna o PostgREST recusa a gravação INTEIRA. O estrago não é
// perder a data: é a obra não ir para "Finalizado", porque o `status`
// viajava no mesmo pacote.
describe("banco sem a coluna finalizacoes", () => {
  const semColuna = () => {
    atualizarObra.mockImplementation(async (id, campos) => {
      if ("finalizacoes" in campos || "releituras" in campos) {
        const e = new Error(`column obras.finalizacoes does not exist`);
        e.code = "42703";
        throw e;
      }
      return { id, ...campos };
    });
  };

  it("a obra vai para Finalizado mesmo assim", async () => {
    montar([obra("1")]);
    semColuna();
    await act(async () => useStore.getState().mudarStatus("1", "finalizado"));

    expect(naTela("1").status).toBe("finalizado");
    // a segunda tentativa foi sem a coluna opcional
    expect(doBanco("1")).toEqual({ status: "finalizado" });
  });

  it("e a recusa não vira aviso de erro na tela", async () => {
    montar([obra("1")]);
    semColuna();
    await act(async () => useStore.getState().mudarStatus("1", "finalizado"));
    expect(useStore.getState().toast).toBe(null);
  });
});

// ---------- sem rede ----------
describe("terminar offline", () => {
  const semRede = (sim) =>
    Object.defineProperty(navigator, "onLine", { value: !sim, configurable: true });

  it("a fila guarda a data junto com o status", async () => {
    montar([obra("1")]);
    semRede(true);
    await act(async () => useStore.getState().mudarStatus("1", "finalizado"));
    semRede(false);

    const op = filaLer().find((x) => x.t === "update" && x.id === "1");
    expect(op.fields.status).toBe("finalizado");
    // a mudança COMPLETA espera na fila: quando ela sair, a coluna pode
    // já existir — descartar aqui apagaria uma data que o banco aceita
    expect(op.fields.finalizacoes).toHaveLength(1);
  });
});
