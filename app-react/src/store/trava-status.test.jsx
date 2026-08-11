import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { act } from "@testing-library/react";

const jaConferiuHoje = vi.hoisted(() => vi.fn(() => false));

vi.mock("../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async () => ({})),
  criarObra: vi.fn(async (o) => ({ ...o, id: "novo" })),
  removerObra: vi.fn(async () => {}),
}));
vi.mock("../services/feedService", () => ({
  publicarAtividades: vi.fn(async () => {}),
  paginaDoFeed: vi.fn(async () => []),
  repostsDaPagina: vi.fn(async () => ({})),
}));
vi.mock("../lib/notificacao", async (real) => ({
  ...(await real()),
  jaConferiuHoje: () => jaConferiuHoje(),
  marcarConferidaHoje: vi.fn(),
  avisarNovidades: vi.fn(async () => {}),
}));

import { useStore } from "./useStore";

const obra = (id, p = {}) => ({
  id,
  name: "Obra " + id,
  tipo: "manga",
  status: "finalizado",
  chapter: 150,
  last_chapter: 150,
  pub_status: "lancamento",
  tags: [],
  ...p,
});

const montar = (obras, extra = {}) =>
  useStore.setState({
    user: { id: "eu" },
    obras,
    selecionadas: obras.map((o) => o.id),
    toast: null,
    perfil: null,
    pendentes: 0,
    ...extra,
  });

const acharObra = (id) => useStore.getState().obras.find((o) => o.id === id);
const toast = () => useStore.getState().toast && useStore.getState().toast.msg;

beforeEach(() => {
  vi.clearAllMocks();
  jaConferiuHoje.mockReturnValue(false);
});

describe("mudar status uma a uma", () => {
  it("quem chegou ao fim é recusada, e o aviso explica", async () => {
    montar([obra("1")]);
    await act(async () => useStore.getState().mudarStatus("1", "lendo"));

    expect(acharObra("1").status).toBe("finalizado");
    expect(toast()).toMatch(/chegou ao fim/i);
    expect(toast()).toMatch(/Reler/);
  });

  it("o aviso usa o verbo do tipo", async () => {
    montar([obra("1", { tipo: "dorama" })]);
    await act(async () => useStore.getState().mudarStatus("1", "lendo"));
    expect(toast()).toMatch(/Rever/);
    expect(toast()).not.toMatch(/Reler/);
  });

  it("finalizada à mão, sem total, muda normalmente", async () => {
    montar([obra("1", { last_chapter: null })]);
    await act(async () => useStore.getState().mudarStatus("1", "lendo"));
    expect(acharObra("1").status).toBe("lendo");
  });

  it("com capítulo novo à vista, muda normalmente", async () => {
    montar([obra("1", { last_chapter: 151 })]);
    await act(async () => useStore.getState().mudarStatus("1", "em_pausa"));
    expect(acharObra("1").status).toBe("em_pausa");
  });

  it("obra em leitura nunca é barrada", async () => {
    montar([obra("1", { status: "lendo", chapter: 150, last_chapter: 150 })]);
    await act(async () => useStore.getState().mudarStatus("1", "finalizado"));
    expect(acharObra("1").status).toBe("finalizado");
  });
});

describe("mudar status em lote", () => {
  it("aplica nas livres e conta as barradas", async () => {
    montar([obra("1"), obra("2", { last_chapter: null }), obra("3", { last_chapter: 151 })]);
    await act(async () => useStore.getState().aplicarEmLote({ status: "lendo" }, "status"));

    expect(acharObra("1").status).toBe("finalizado"); // barrada
    expect(acharObra("2").status).toBe("lendo");
    expect(acharObra("3").status).toBe("lendo");
    expect(toast()).toMatch(/2 obras atualizadas/);
    expect(toast()).toMatch(/1 já no fim/);
  });

  // Recusar as dez porque três estão travadas seria punir as sete.
  it("nenhuma travada: o toast não fala em barradas", async () => {
    montar([obra("1", { last_chapter: null }), obra("2", { last_chapter: null })]);
    await act(async () => useStore.getState().aplicarEmLote({ status: "lendo" }, "status"));
    expect(toast()).toBe("2 obras atualizadas.");
  });

  it("todas travadas: nada muda e o aviso é só um", async () => {
    montar([obra("1"), obra("2")]);
    await act(async () => useStore.getState().aplicarEmLote({ status: "lendo" }, "status"));

    expect(acharObra("1").status).toBe("finalizado");
    expect(acharObra("2").status).toBe("finalizado");
    expect(toast()).toMatch(/As 2 obras chegaram ao fim/);
  });

  // A trava é de STATUS. Favoritar dez obras terminadas continua valendo.
  it("lote que não mexe em status ignora a trava", async () => {
    montar([obra("1"), obra("2")]);
    await act(async () => useStore.getState().aplicarEmLote({ favorite: true }, "favorito"));

    expect(acharObra("1").favorite).toBe(true);
    expect(acharObra("2").favorite).toBe(true);
    expect(toast()).toBe("2 obras atualizadas.");
  });
});

// Sem isto, `last_chapter` nunca cresce numa obra finalizada e o
// destravamento por capítulo novo não aconteceria sozinho nunca.
describe("quem entra na conferida automática", () => {
  const conferir = vi.fn();
  const rodar = () => {
    conferir.mockClear();
    useStore.setState({ conferirNovidades: conferir });
    useStore.getState().conferirSeNecessario();
    vi.advanceTimersByTime(5000);
    return conferir.mock.calls.length;
  };

  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("finalizada AINDA EM LANÇAMENTO entra — é ela que pode destravar", () => {
    montar([obra("1", { pub_status: "lancamento" })]);
    expect(rodar()).toBe(1);
  });

  it("finalizada cuja publicação acabou não entra: não vai ganhar capítulo", () => {
    montar([obra("1", { pub_status: "finalizada" })]);
    expect(rodar()).toBe(0);
  });

  it("em leitura continua entrando", () => {
    montar([obra("1", { status: "lendo", pub_status: "finalizada" })]);
    expect(rodar()).toBe(1);
  });

  it("finalizada em lançamento, mas de tipo sem fonte boa, não entra", () => {
    montar([obra("1", { tipo: "livro" })]);
    expect(rodar()).toBe(0);
  });

  it("anime finalizado em lançamento entra", () => {
    montar([obra("1", { tipo: "anime" })]);
    expect(rodar()).toBe(1);
  });

  it("arquivada não entra, mesmo em lançamento", () => {
    montar([obra("1", { tags: ["_arquivada"] })]);
    expect(rodar()).toBe(0);
  });
});
