import { describe, it, expect, beforeEach, vi } from "vitest";
import { act } from "@testing-library/react";

const paginaDoFeed = vi.hoisted(() => vi.fn(async () => []));
vi.mock("../services/feedService", () => ({
  paginaDoFeed: (...a) => paginaDoFeed(...a),
  publicarAtividades: vi.fn(async () => {}),
  repostsDaPagina: vi.fn(async () => ({})),
}));

import { useStore } from "./useStore";

let n = 0;
const ev = (p = {}) => ({
  id: `e${++n}`,
  user_id: "amigo",
  tipo: "finalizou",
  obra_id: "o1",
  dados: {},
  created_at: "2026-08-06T12:00:00.000Z",
  obras: { id: "o1", name: "Berserk", tipo: "manga", cover_url: null },
  ...p,
});
const pagina = (quantos) => Array.from({ length: quantos }, () => ev());

const montar = () =>
  useStore.setState({
    user: { id: "eu" },
    amizades: [{ de: "eu", para: "amigo", status: "aceita" }],
    feed: null,
    feedCursor: null,
    feedFim: false,
    feedBuscando: false,
  });

beforeEach(() => {
  n = 0;
  paginaDoFeed.mockClear();
  paginaDoFeed.mockImplementation(async () => []);
  montar();
});

describe("quem entra no feed", () => {
  it("os amigos aceitos e você", async () => {
    await act(async () => useStore.getState().carregarFeed());
    const ids = paginaDoFeed.mock.calls[0][0];
    expect([...ids].sort()).toEqual(["amigo", "eu"]);
  });

  // O feed sem a própria pessoa é uma tela que não dá para conferir:
  // não daria para ver o efeito de ligar um tipo nas preferências sem
  // pedir para um amigo olhar.
  it("você entra mesmo sem nenhum amigo", async () => {
    useStore.setState({ amizades: [] });
    await act(async () => useStore.getState().carregarFeed());
    expect(paginaDoFeed.mock.calls[0][0]).toEqual(["eu"]);
  });

  it("amizade pendente não entra", async () => {
    useStore.setState({ amizades: [{ de: "eu", para: "estranho", status: "pendente" }] });
    await act(async () => useStore.getState().carregarFeed());
    expect(paginaDoFeed.mock.calls[0][0]).toEqual(["eu"]);
  });
});

describe("os três estados da lista", () => {
  // `null` é "ainda não busquei" e `[]` é "busquei e não tem nada": um
  // feed vazio e um feed carregando pedem textos diferentes na tela.
  it("null antes, lista depois", async () => {
    expect(useStore.getState().feed).toBe(null);
    await act(async () => useStore.getState().carregarFeed());
    expect(useStore.getState().feed).toEqual([]);
  });

  it("página cheia deixa a porta aberta para mais", async () => {
    paginaDoFeed.mockImplementation(async () => pagina(20));
    await act(async () => useStore.getState().carregarFeed());
    expect(useStore.getState().feed).toHaveLength(20);
    expect(useStore.getState().feedFim).toBe(false);
  });

  it("página incompleta é o fim", async () => {
    paginaDoFeed.mockImplementation(async () => pagina(7));
    await act(async () => useStore.getState().carregarFeed());
    expect(useStore.getState().feedFim).toBe(true);
  });
});

describe("paginação", () => {
  it("a segunda página soma à primeira e vai com cursor", async () => {
    paginaDoFeed.mockImplementation(async () => pagina(20));
    await act(async () => useStore.getState().carregarFeed());
    const ultimo = useStore.getState().feed[19];

    paginaDoFeed.mockImplementation(async () => pagina(5));
    await act(async () => useStore.getState().carregarFeed(true));

    expect(useStore.getState().feed).toHaveLength(25);
    // o cursor da segunda chamada é o ÚLTIMO EVENTO da primeira
    expect(paginaDoFeed.mock.calls[1][1]).toEqual({
      created_at: ultimo.created_at,
      id: ultimo.id,
    });
    expect(useStore.getState().feedFim).toBe(true);
  });

  it("recomeçar do zero descarta o que havia e não manda cursor", async () => {
    paginaDoFeed.mockImplementation(async () => pagina(20));
    await act(async () => useStore.getState().carregarFeed());
    await act(async () => useStore.getState().carregarFeed(false));

    expect(useStore.getState().feed).toHaveLength(20);
    expect(paginaDoFeed.mock.calls[1][1]).toBe(null);
  });

  // Sem a guarda, rolar rápido dispararia a mesma página duas vezes e
  // ela apareceria duplicada na tela.
  it("duas chamadas ao mesmo tempo viram uma", async () => {
    let solta;
    paginaDoFeed.mockImplementation(() => new Promise((r) => (solta = () => r(pagina(3)))));
    await act(async () => {
      useStore.getState().carregarFeed();
      useStore.getState().carregarFeed();
      solta();
      await Promise.resolve();
    });
    expect(paginaDoFeed).toHaveBeenCalledTimes(1);
  });

  it("no fim da lista, pedir mais não consulta de novo", async () => {
    paginaDoFeed.mockImplementation(async () => pagina(2));
    await act(async () => useStore.getState().carregarFeed());
    expect(useStore.getState().feedFim).toBe(true);

    await act(async () => useStore.getState().carregarFeed(true));
    expect(paginaDoFeed).toHaveBeenCalledTimes(1);
  });
});

// O silêncio total já causou um bug real (o embed do repost falhando
// silenciosamente por cache de schema desatualizado, sem pista nenhuma
// na tela) — agora o erro aparece, com o detalhe junto.
describe("banco recusa a consulta", () => {
  it("vira feed vazio, com um toast dizendo o motivo", async () => {
    paginaDoFeed.mockImplementation(async () => {
      const e = new Error('relation "public.atividades" does not exist');
      e.code = "42P01";
      throw e;
    });
    useStore.setState({ toast: null });
    await act(async () => useStore.getState().carregarFeed());

    expect(useStore.getState().feed).toEqual([]);
    expect(useStore.getState().feedFim).toBe(true);
    expect(useStore.getState().toast.msg).toMatch(/Não foi possível carregar o feed/);
    expect(useStore.getState().toast.msg).toContain("does not exist");
    // e não fica preso em "buscando", senão o botão nunca voltaria
    expect(useStore.getState().feedBuscando).toBe(false);
  });

  it("erro na segunda página não apaga a primeira", async () => {
    paginaDoFeed.mockImplementation(async () => pagina(20));
    await act(async () => useStore.getState().carregarFeed());

    paginaDoFeed.mockImplementation(async () => {
      throw new Error("caiu");
    });
    await act(async () => useStore.getState().carregarFeed(true));
    expect(useStore.getState().feed).toHaveLength(20);
  });
});
