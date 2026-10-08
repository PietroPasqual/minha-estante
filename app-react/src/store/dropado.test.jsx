import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { act } from "@testing-library/react";

const atualizarObra = vi.hoisted(() => vi.fn(async () => ({})));
const criarObra = vi.hoisted(() => vi.fn(async (o) => ({ ...o, id: "novo" })));

vi.mock("../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: (...a) => atualizarObra(...a),
  criarObra: (...a) => criarObra(...a),
  removerObra: vi.fn(async () => {}),
}));
vi.mock("../services/feedService", () => ({
  publicarAtividades: vi.fn(async () => {}),
  paginaDoFeed: vi.fn(async () => []),
  repostsDaPagina: vi.fn(async () => ({})),
}));
vi.mock("../services/statsService", () => ({
  registrarLeituraNoBanco: vi.fn(async () => ({})),
  leiturasPorSemana: vi.fn(async () => ({ inicios: [], valores: [] })),
  leiturasRecentes: vi.fn(async () => []),
  leiturasDaObra: vi.fn(async () => []),
  inicioSemana: (d) => d,
}));

import { useStore } from "./useStore";
import { STATUS } from "../lib/helpers";
import { filaLer, filaLimpar } from "../lib/fila";

// ---------- o status Dropado, pelas portas do store ----------
// "Dropado" é "decidi parar": vale com ou sem progresso, fica na
// estante, e trocar de status nunca mexe no capítulo nem nas listas —
// a não ser a ida para Finalizado, que segue a regra de sempre (porta
// única do carimbo, salto até o total, trava). Ver lib/releitura.js.

const RELEITURAS = ["2025-02-01T00:00:00.000Z"];
const FINALIZACOES = ["2025-01-01T00:00:00.000Z"];

const obra = (id, p = {}) => ({
  id,
  user_id: "eu",
  name: "Obra " + id,
  tipo: "manga",
  status: "lendo",
  chapter: 12,
  first_chapter: null,
  last_chapter: 50,
  pub_status: "lancamento",
  tags: ["seinen"],
  releituras: RELEITURAS,
  finalizacoes: FINALIZACOES,
  ...p,
});

const montar = (obras, extra = {}) =>
  useStore.setState({
    user: { id: "eu" },
    obras,
    selecionadas: [],
    toast: null,
    perfil: null,
    pendentes: 0,
    novidades: {},
    formAberto: null,
    ...extra,
  });

const acharObra = (id) => useStore.getState().obras.find((o) => o.id === id);
const toast = () => useStore.getState().toast && useStore.getState().toast.msg;
const semRede = (v) =>
  Object.defineProperty(navigator, "onLine", { value: !v, configurable: true });

beforeEach(() => {
  vi.clearAllMocks();
  filaLimpar();
  semRede(false);
});
afterEach(() => semRede(false));

// ============================================================
// Todas as transições entre os cinco status
// ============================================================
const TODOS = Object.keys(STATUS);
const PARES = TODOS.flatMap((de) => TODOS.filter((para) => para !== de).map((para) => [de, para]));

describe("toda transição preserva capítulo, releituras, finalizações e tags", () => {
  it("são os cinco status, e vinte transições", () => {
    expect(TODOS).toEqual(["lendo", "comecar", "em_pausa", "dropado", "finalizado"]);
    expect(PARES).toHaveLength(20);
  });

  it.each(PARES.filter(([, para]) => para !== "finalizado"))("%s → %s", async (de, para) => {
    montar([obra("1", { status: de })]);
    await act(async () => useStore.getState().mudarStatus("1", para));

    const depois = acharObra("1");
    expect(depois.status).toBe(para);
    expect(depois.chapter).toBe(12);
    expect(depois.releituras).toEqual(RELEITURAS);
    expect(depois.finalizacoes).toEqual(FINALIZACOES);
    expect(depois.tags).toEqual(["seinen"]);
    // e o que vai ao banco é SÓ o status: nada de capítulo "corrigido"
    expect(atualizarObra).toHaveBeenCalledWith("1", { status: para });
  });

  // A ida para Finalizado mantém a regra de sempre: o carimbo entra na
  // travessia e o progresso salta ao total conhecido. Releituras e tags
  // continuam intocadas.
  it.each(PARES.filter(([, para]) => para === "finalizado"))("%s → %s", async (de, para) => {
    montar([obra("1", { status: de })]);
    await act(async () => useStore.getState().mudarStatus("1", para));

    const depois = acharObra("1");
    expect(depois.status).toBe("finalizado");
    expect(depois.chapter).toBe(50);
    expect(depois.finalizacoes).toHaveLength(FINALIZACOES.length + 1);
    expect(depois.finalizacoes[0]).toBe(FINALIZACOES[0]);
    expect(depois.releituras).toEqual(RELEITURAS);
    expect(depois.tags).toEqual(["seinen"]);
  });

  it("Dropado → Lendo e Dropado → Em pausa preservam o progresso", async () => {
    montar([obra("1", { status: "dropado", chapter: 37.5 })]);
    await act(async () => useStore.getState().mudarStatus("1", "lendo"));
    expect(acharObra("1")).toMatchObject({ status: "lendo", chapter: 37.5 });
    await act(async () => useStore.getState().mudarStatus("1", "dropado"));
    await act(async () => useStore.getState().mudarStatus("1", "em_pausa"));
    expect(acharObra("1")).toMatchObject({ status: "em_pausa", chapter: 37.5 });
  });

  // D8: a trava continua valendo para o Dropado, como para os outros.
  it("finalizada pela trava não vai para Dropado pelo select", async () => {
    montar([obra("1", { status: "finalizado", chapter: 50, last_chapter: 50 })]);
    await act(async () => useStore.getState().mudarStatus("1", "dropado"));
    expect(acharObra("1").status).toBe("finalizado");
    expect(toast()).toMatch(/chegou ao fim/i);
    expect(atualizarObra).not.toHaveBeenCalled();
  });
});

// ============================================================
// Dropado vale com ou sem progresso (pedido do dono, 27/09)
// ============================================================
// Largou antes do primeiro capítulo também é largar. Nenhuma porta
// recusa, e nenhuma mexe no capítulo para "fazer caber".
describe("Dropado sem progresso é aceito, e o capítulo fica onde estava", () => {
  it("no select (mudarStatus)", async () => {
    montar([obra("1", { status: "comecar", chapter: 0 })]);
    await act(async () => useStore.getState().mudarStatus("1", "dropado"));
    expect(acharObra("1")).toMatchObject({ status: "dropado", chapter: 0 });
    expect(atualizarObra).toHaveBeenCalledWith("1", { status: "dropado" });
  });

  it("abaixo do capítulo inicial, idem", async () => {
    montar([obra("1", { status: "lendo", chapter: 4, first_chapter: 5 })]);
    await act(async () => useStore.getState().mudarStatus("1", "dropado"));
    expect(acharObra("1")).toMatchObject({ status: "dropado", chapter: 4 });
  });

  it("no formulário (salvarObra)", async () => {
    const o = obra("1", { status: "comecar", chapter: 0 });
    montar([o], { formAberto: o });
    await act(async () => {
      await useStore.getState().salvarObra({ ...o, status: "dropado", chapter: 0 });
    });
    expect(acharObra("1")).toMatchObject({ status: "dropado", chapter: 0 });
    expect(useStore.getState().formAberto).toBeNull();
    expect(atualizarObra).toHaveBeenCalledWith(
      "1",
      expect.objectContaining({ status: "dropado", chapter: 0 })
    );
  });

  it("obra nova já criada como Dropado, no zero", async () => {
    montar([], { formAberto: {} });
    await act(async () => {
      await useStore
        .getState()
        .salvarObra({ name: "Nova", tipo: "manga", status: "dropado", chapter: 0, tags: [] });
    });
    expect(criarObra).toHaveBeenCalledWith(
      expect.objectContaining({ status: "dropado", chapter: 0 })
    );
  });
});

describe("no lote, Dropado vale para todas as marcadas", () => {
  it("com e sem progresso, sem mexer em capítulo nenhum", async () => {
    const obras = [
      obra("a", { status: "lendo", chapter: 3 }),
      obra("b", { status: "comecar", chapter: 0 }),
      obra("c", { status: "comecar", chapter: 0 }),
    ];
    montar(obras, { selecionadas: ["a", "b", "c"] });
    await act(async () => useStore.getState().aplicarEmLote({ status: "dropado" }, "status"));

    expect(acharObra("a")).toMatchObject({ status: "dropado", chapter: 3 });
    expect(acharObra("b")).toMatchObject({ status: "dropado", chapter: 0 });
    expect(acharObra("c")).toMatchObject({ status: "dropado", chapter: 0 });
    expect(atualizarObra).toHaveBeenCalledTimes(3);
    expect(toast()).toBe("3 obras atualizadas.");
  });

  // A trava continua sendo a única coisa que o lote pula.
  it("só a finalizada pela trava fica de fora, com o aviso de sempre", async () => {
    montar(
      [
        obra("b", { status: "comecar", chapter: 0 }),
        obra("f", { status: "finalizado", chapter: 50, last_chapter: 50 }),
      ],
      { selecionadas: ["b", "f"] }
    );
    await act(async () => useStore.getState().aplicarEmLote({ status: "dropado" }, "status"));
    expect(acharObra("b").status).toBe("dropado");
    expect(acharObra("f").status).toBe("finalizado");
    expect(toast()).toBe("1 obra atualizada — 1 já no fim ficaram de fora.");
  });
});

// ============================================================
// Os botões +/− numa obra dropada
// ============================================================
describe("+/− em obra dropada", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("mexem no capítulo e o status continua Dropado", () => {
    montar([obra("1", { status: "dropado", chapter: 12 })]);
    act(() => useStore.getState().mudarCap("1", 1));
    expect(acharObra("1")).toMatchObject({ status: "dropado", chapter: 13 });
    act(() => useStore.getState().mudarCap("1", -1));
    act(() => useStore.getState().mudarCap("1", -1));
    expect(acharObra("1")).toMatchObject({ status: "dropado", chapter: 11 });
  });

  it("chegar ao total vale o `chegouAoFim`, como hoje", async () => {
    montar([obra("1", { status: "dropado", chapter: 49, last_chapter: 50 })]);
    await act(async () => useStore.getState().mudarCap("1", 1));
    expect(acharObra("1")).toMatchObject({ status: "finalizado", chapter: 50 });
    expect(toast()).toMatch(/Chegou ao fim/);
  });

  it("e o Desfazer do fim devolve para Dropado", async () => {
    montar([obra("1", { status: "dropado", chapter: 49, last_chapter: 50 })]);
    await act(async () => useStore.getState().mudarCap("1", 1));
    await act(async () => useStore.getState().toast.desfazer());
    expect(acharObra("1").status).toBe("dropado");
  });
});

// ============================================================
// Offline: a edição para Dropado espera e sincroniza depois
// ============================================================
describe("editar para Dropado sem internet", () => {
  it("pelo formulário: vai para a fila como update, e sobe quando a rede volta", async () => {
    const o = obra("o1", { status: "lendo", chapter: 7 });
    montar([o], { formAberto: o });
    semRede(true);
    await act(async () => {
      await useStore.getState().salvarObra({ ...o, status: "dropado" });
    });

    expect(acharObra("o1")).toMatchObject({ status: "dropado", chapter: 7 });
    const fila = filaLer();
    expect(fila).toHaveLength(1);
    expect(fila[0]).toMatchObject({ t: "update", id: "o1" });
    expect(fila[0].fields).toMatchObject({ status: "dropado", chapter: 7 });
    expect(atualizarObra).not.toHaveBeenCalled();

    semRede(false);
    await act(async () => useStore.getState().sincronizar());
    expect(atualizarObra).toHaveBeenCalledWith(
      "o1",
      expect.objectContaining({ status: "dropado", chapter: 7 })
    );
    expect(filaLer()).toHaveLength(0);
  });

  it("pelo select: idem", async () => {
    montar([obra("o1", { status: "lendo", chapter: 7 })]);
    semRede(true);
    await act(async () => useStore.getState().mudarStatus("o1", "dropado"));
    expect(filaLer()[0]).toMatchObject({ t: "update", id: "o1", fields: { status: "dropado" } });

    semRede(false);
    await act(async () => useStore.getState().sincronizar());
    expect(atualizarObra).toHaveBeenCalledWith("o1", { status: "dropado" });
    expect(filaLer()).toHaveLength(0);
  });

  // ---------- por que o status-dropado.sql roda ANTES do deploy ----------
  // Com o CHECK antigo, a subida é recusada com 23514 — erro de
  // validação, que a fila trata como PERMANENTE: a operação vai para a
  // quarentena na primeira recusa. Não some, mas também não é tentada de
  // novo, nem depois que o SQL rodar. Este teste prende o motivo escrito
  // no cabeçalho do SQL e no item 42 do PENDENTE.md.
  it("se o banco ainda recusar o status, a mudança fica em quarentena, sem sumir", async () => {
    montar([obra("o1", { status: "lendo", chapter: 7 })]);
    semRede(true);
    await act(async () => useStore.getState().mudarStatus("o1", "dropado"));

    semRede(false);
    atualizarObra.mockRejectedValueOnce({ code: "23514", message: "violates check constraint" });
    await act(async () => useStore.getState().sincronizar());
    const fila = filaLer();
    expect(fila).toHaveLength(1);
    expect(fila[0]).toMatchObject({ quarentena: true, classe: "validacao" });

    // e não volta a ser tentada, nem com o banco já aceitando
    atualizarObra.mockClear();
    await act(async () => useStore.getState().sincronizar());
    expect(atualizarObra).not.toHaveBeenCalled();
  });

  it("sem progresso também vai para a fila, e sobe depois", async () => {
    montar([obra("o1", { status: "comecar", chapter: 0 })]);
    semRede(true);
    await act(async () => useStore.getState().mudarStatus("o1", "dropado"));
    expect(filaLer()[0]).toMatchObject({ t: "update", id: "o1", fields: { status: "dropado" } });
    semRede(false);
    await act(async () => useStore.getState().sincronizar());
    expect(atualizarObra).toHaveBeenCalledWith("o1", { status: "dropado" });
  });
});

// ============================================================
// O catálogo continua mandando para a Fila, no zero
// ============================================================
describe("adicionar do catálogo", () => {
  it("mangá entra em Fila (comecar) com capítulo 0", async () => {
    montar([]);
    await act(async () =>
      useStore.getState().adicionarDoCatalogo({ titulo: "Vagabond", tipo: "manga", midia_id: "m1" })
    );
    expect(criarObra).toHaveBeenCalledWith(
      expect.objectContaining({ name: "Vagabond", tipo: "manga", status: "comecar", chapter: 0 })
    );
    expect(toast()).toBe("Adicionado na Fila");
  });
});
