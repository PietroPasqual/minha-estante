import { describe, it, expect, beforeEach, vi } from "vitest";

const { repostar, desfazerRepost, paginaDoFeed, repostsDaPagina } = vi.hoisted(() => ({
  repostar: vi.fn(async () => {}),
  desfazerRepost: vi.fn(async () => {}),
  paginaDoFeed: vi.fn(async () => []),
  repostsDaPagina: vi.fn(async () => ({})),
}));
vi.mock("../services/feedService", () => ({
  // O caminho novo (uma consulta só) responde `null` aqui: estes
  // testes exercitam a QUEDA para as três de sempre, que é o que vale
  // enquanto o supabase/contagens-do-feed.sql não tiver sido rodado.
  contagensDaPagina: vi.fn(async () => null),
  repostar: (...a) => repostar(...a),
  desfazerRepost: (...a) => desfazerRepost(...a),
  paginaDoFeed: (...a) => paginaDoFeed(...a),
  repostsDaPagina: (...a) => repostsDaPagina(...a),
  curtidasDaPagina: vi.fn(async () => ({})),
  comentariosContagemDaPagina: vi.fn(async () => ({})),
  publicarAtividades: vi.fn(async () => {}),
}));

import { useStore } from "./useStore";

beforeEach(() => {
  repostar.mockClear();
  desfazerRepost.mockClear();
  paginaDoFeed.mockClear();
  repostsDaPagina.mockClear();
  paginaDoFeed.mockResolvedValue([]);
  useStore.setState({
    user: { id: "u1" },
    amizades: [],
    seguindo: new Set(),
    feed: [],
    feedFim: true,
    feedCursor: null,
    feedBuscando: false,
    feedReposts: {},
    toast: null,
  });
});

describe("repostar (store)", () => {
  it("marca otimista antes da rede, e manda o id do original", async () => {
    const p = useStore.getState().repostar("orig1");
    expect(useStore.getState().feedReposts.orig1).toEqual({ n: 1, eu: true });
    await p;
    expect(repostar).toHaveBeenCalledWith("orig1", undefined);
  });

  it("com legenda, manda a legenda junto", async () => {
    await useStore.getState().repostar("orig1", "olha só");
    expect(repostar).toHaveBeenCalledWith("orig1", "olha só");
  });

  it("já repostado, um segundo toque não faz nada", async () => {
    useStore.setState({ feedReposts: { orig1: { n: 1, eu: true } } });
    await useStore.getState().repostar("orig1");
    expect(repostar).not.toHaveBeenCalled();
  });

  it("recusa do banco desfaz o otimista e avisa", async () => {
    repostar.mockRejectedValueOnce(new Error("duplicado"));
    await useStore.getState().repostar("orig1");
    expect(useStore.getState().feedReposts.orig1).toEqual({ n: 0, eu: false });
    expect(useStore.getState().toast.msg).toMatch(/Não foi possível repostar/);
  });

  it("depois de repostar, o feed recarrega do início", async () => {
    await useStore.getState().repostar("orig1");
    expect(paginaDoFeed).toHaveBeenCalledTimes(1);
  });
});

describe("desfazerRepost (store)", () => {
  it("some com o otimista antes da rede", async () => {
    useStore.setState({ feedReposts: { orig1: { n: 3, eu: true } } });
    const p = useStore.getState().desfazerRepost("orig1");
    expect(useStore.getState().feedReposts.orig1).toEqual({ n: 2, eu: false });
    await p;
    expect(desfazerRepost).toHaveBeenCalledWith("orig1", "u1");
  });

  it("quem não repostou não tem o que desfazer", async () => {
    useStore.setState({ feedReposts: { orig1: { n: 3, eu: false } } });
    await useStore.getState().desfazerRepost("orig1");
    expect(desfazerRepost).not.toHaveBeenCalled();
  });

  it("recusa do banco recoloca o repost", async () => {
    useStore.setState({ feedReposts: { orig1: { n: 3, eu: true } } });
    desfazerRepost.mockRejectedValueOnce(new Error("falhou"));
    await useStore.getState().desfazerRepost("orig1");
    expect(useStore.getState().feedReposts.orig1).toEqual({ n: 3, eu: true });
    expect(useStore.getState().toast.msg).toMatch(/desfazer o repost/);
  });

  it("a contagem nunca fica negativa", async () => {
    useStore.setState({ feedReposts: { orig1: { n: 0, eu: true } } });
    await useStore.getState().desfazerRepost("orig1");
    expect(useStore.getState().feedReposts.orig1.n).toBe(0);
  });
});

describe("carregarCurtidasDoFeed inclui reposts", () => {
  it("busca as três coisas juntas e guarda feedReposts", async () => {
    repostsDaPagina.mockResolvedValueOnce({ a1: { n: 2, eu: true } });
    await useStore.getState().carregarCurtidasDoFeed(["a1"]);
    expect(repostsDaPagina).toHaveBeenCalledWith(["a1"], "u1");
    expect(useStore.getState().feedReposts.a1).toEqual({ n: 2, eu: true });
  });
});
