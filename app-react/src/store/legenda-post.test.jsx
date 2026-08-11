import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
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
vi.mock("../services/statsService", () => ({
  registrarLeituraNoBanco: vi.fn(async () => {}),
  leiturasPorSemana: vi.fn(async () => ({ inicios: [], valores: [] })),
  leiturasRecentes: vi.fn(async () => []),
  leiturasDaObra: vi.fn(async () => []),
  inicioSemana: (d) => d,
}));

import { useStore } from "./useStore";
import { filaLimpar } from "../lib/fila";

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

const montar = (obras, feedTipos = null) =>
  useStore.setState({
    obras,
    user: { id: "u1" },
    perfil: { user_id: "u1", feed_tipos: feedTipos },
    novidades: {},
    toast: null,
    legendaAberto: null,
    selecionadas: [],
    confirmarId: null,
  });

const publicados = () => publicarAtividades.mock.calls.flatMap((c) => c[0]);
const semRede = (sim) =>
  Object.defineProperty(navigator, "onLine", { value: !sim, configurable: true });

beforeEach(() => {
  localStorage.clear();
  filaLimpar();
  publicarAtividades.mockClear();
  publicarAtividades.mockImplementation(async () => {});
  semRede(false);
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

// ---------- só o <select> do card pergunta ----------
// O kanban continua chamando `mudarStatus` sem o terceiro argumento, e
// isso não muda o que já era testado em feed-store.test.jsx — aqui só se
// prova a PARTE NOVA: o convite de legenda, e só quando alguém pede por
// ele.
describe("mudarStatus com { legenda: true }", () => {
  it("segura o post e oferece o convite, em vez de publicar na hora", async () => {
    montar([obra("1", { status: "comecar" })]);
    await act(async () => useStore.getState().mudarStatus("1", "lendo", { legenda: true }));

    // nada saiu ainda — o toast é que decide, e ele tem uma ação própria
    expect(publicarAtividades).not.toHaveBeenCalled();
    const toast = useStore.getState().toast;
    expect(toast.acao.label).toBe("Adicionar legenda");
  });

  it("ignorado, publica sem legenda depois do tempo do toast", async () => {
    montar([obra("1", { status: "comecar" })]);
    await act(async () => useStore.getState().mudarStatus("1", "lendo", { legenda: true }));
    await act(async () => vi.advanceTimersByTime(6000));

    expect(publicados()).toEqual([{ tipo: "iniciou", obra_id: "1", dados: {} }]);
  });

  it("tocar em 'Adicionar legenda' abre o modal e cancela o timer", async () => {
    montar([obra("1", { status: "comecar" })]);
    await act(async () => useStore.getState().mudarStatus("1", "lendo", { legenda: true }));

    await act(async () => useStore.getState().toast.acao.onClick());
    expect(useStore.getState().toast).toBe(null); // o toast fecha ao abrir o modal
    expect(useStore.getState().legendaAberto.frase).toContain("Obra 1");

    // o timer do toast foi cancelado: passar o tempo não publica sozinho
    await act(async () => vi.advanceTimersByTime(10000));
    expect(publicarAtividades).not.toHaveBeenCalled();
  });

  it("publicar pelo modal manda a legenda dentro de dados", async () => {
    montar([obra("1", { status: "comecar" })]);
    await act(async () => useStore.getState().mudarStatus("1", "lendo", { legenda: true }));
    await act(async () => useStore.getState().toast.acao.onClick());
    const { onPublicar } = useStore.getState().legendaAberto;

    await act(async () => onPublicar("valeu a pena"));
    expect(publicados()).toEqual([
      { tipo: "iniciou", obra_id: "1", dados: { legenda: "valeu a pena" } },
    ]);
  });

  it("publicar pelo modal com foto manda imagem_url dentro de dados", async () => {
    montar([obra("1", { status: "comecar" })]);
    await act(async () => useStore.getState().mudarStatus("1", "lendo", { legenda: true }));
    await act(async () => useStore.getState().toast.acao.onClick());
    const { onPublicar } = useStore.getState().legendaAberto;

    await act(async () => onPublicar("valeu a pena", "https://x/posts/u1/foto.jpg"));
    expect(publicados()).toEqual([
      {
        tipo: "iniciou",
        obra_id: "1",
        dados: { legenda: "valeu a pena", imagem_url: "https://x/posts/u1/foto.jpg" },
      },
    ]);
  });

  it("foto sem legenda também entra em dados", async () => {
    montar([obra("1", { status: "comecar" })]);
    await act(async () => useStore.getState().mudarStatus("1", "lendo", { legenda: true }));
    await act(async () => useStore.getState().toast.acao.onClick());
    const { onPublicar } = useStore.getState().legendaAberto;

    await act(async () => onPublicar(null, "https://x/posts/u1/foto.jpg"));
    expect(publicados()).toEqual([
      { tipo: "iniciou", obra_id: "1", dados: { imagem_url: "https://x/posts/u1/foto.jpg" } },
    ]);
  });

  it("publicar pelo modal sem digitar nada não grava legenda vazia", async () => {
    montar([obra("1", { status: "comecar" })]);
    await act(async () => useStore.getState().mudarStatus("1", "lendo", { legenda: true }));
    await act(async () => useStore.getState().toast.acao.onClick());
    const { onPublicar } = useStore.getState().legendaAberto;

    await act(async () => onPublicar(null));
    expect(publicados()).toEqual([{ tipo: "iniciou", obra_id: "1", dados: {} }]);
  });

  it("o timer que ia publicar sozinho não publica de novo depois do modal", async () => {
    montar([obra("1", { status: "comecar" })]);
    await act(async () => useStore.getState().mudarStatus("1", "lendo", { legenda: true }));
    await act(async () => useStore.getState().toast.acao.onClick());
    const { onPublicar } = useStore.getState().legendaAberto;

    await act(async () => onPublicar("oi"));
    await act(async () => vi.advanceTimersByTime(10000));
    expect(publicarAtividades).toHaveBeenCalledTimes(1);
  });

  it("sem rede, publica direto — não há convite para oferecer", async () => {
    montar([obra("1", { status: "comecar" })]);
    semRede(true);
    await act(async () => useStore.getState().mudarStatus("1", "lendo", { legenda: true }));
    semRede(false);

    expect(useStore.getState().toast).toBe(null);
    expect(publicarAtividades).not.toHaveBeenCalled(); // foi para a fila
  });

  it("tipo desligado na preferência: sem convite, sem publicar", async () => {
    montar([obra("1", { status: "comecar" })], []); // feed_tipos vazio
    await act(async () => useStore.getState().mudarStatus("1", "lendo", { legenda: true }));
    await act(async () => vi.advanceTimersByTime(6000));

    expect(useStore.getState().toast).toBe(null);
    expect(publicarAtividades).not.toHaveBeenCalled();
  });

  it("sem o terceiro argumento (kanban), publica direto como sempre", async () => {
    montar([obra("1", { status: "comecar" })]);
    await act(async () => useStore.getState().mudarStatus("1", "lendo"));

    expect(useStore.getState().toast).toBe(null);
    expect(publicados()).toEqual([{ tipo: "iniciou", obra_id: "1", dados: {} }]);
  });
});
