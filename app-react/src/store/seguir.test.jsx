import { describe, it, expect, beforeEach, vi } from "vitest";
import { act } from "@testing-library/react";

const seguir = vi.hoisted(() => vi.fn(async () => {}));
const deixarDeSeguir = vi.hoisted(() => vi.fn(async () => {}));
const paginaDoFeed = vi.hoisted(() => vi.fn(async () => []));

vi.mock("../services/socialService", async (real) => ({
  ...(await real()),
  seguir: (...a) => seguir(...a),
  deixarDeSeguir: (...a) => deixarDeSeguir(...a),
  quemEuSigo: vi.fn(async () => new Set()),
  outroLado: (a, meu) => (a.de === meu ? a.para : a.de),
}));
vi.mock("../services/feedService", () => ({
  paginaDoFeed: (...a) => paginaDoFeed(...a),
  publicarAtividades: vi.fn(async () => {}),
  repostsDaPagina: vi.fn(async () => ({})),
}));

import { useStore } from "./useStore";

const montar = (p = {}) =>
  useStore.setState({
    user: { id: "eu" },
    amizades: [{ de: "eu", para: "amigo", status: "aceita" }],
    seguindo: new Set(),
    idsPublicos: [],
    feed: null,
    feedCursor: null,
    feedFim: false,
    feedBuscando: false,
    toast: null,
    ...p,
  });

const sigo = () => [...(useStore.getState().seguindo || [])];

beforeEach(() => {
  seguir.mockClear();
  deixarDeSeguir.mockClear();
  paginaDoFeed.mockClear();
  seguir.mockImplementation(async () => {});
  deixarDeSeguir.mockImplementation(async () => {});
  paginaDoFeed.mockImplementation(async () => []);
  montar();
});

describe("seguir e deixar de seguir", () => {
  it("segue, e o feed recomeça com a pessoa nova dentro", async () => {
    await act(async () => useStore.getState().alternarSeguir("novo"));

    expect(seguir).toHaveBeenCalledWith("novo");
    expect(sigo()).toEqual(["novo"]);
    // o feed muda de conteúdo: recomeça do zero em vez de somar páginas
    // de uma lista de gente que já não é a mesma
    const ids = paginaDoFeed.mock.calls.at(-1)[0];
    expect(ids).toContain("novo");
    expect(paginaDoFeed.mock.calls.at(-1)[1]).toBe(null);
  });

  it("deixa de seguir quem já seguia", async () => {
    montar({ seguindo: new Set(["novo"]) });
    await act(async () => useStore.getState().alternarSeguir("novo"));

    expect(deixarDeSeguir).toHaveBeenCalledWith("novo");
    expect(sigo()).toEqual([]);
  });

  // Seguir a si mesmo é recusado pelo CHECK do banco; a tela nem
  // oferece, e o store também não tenta.
  it("não segue a si mesmo", async () => {
    await act(async () => useStore.getState().alternarSeguir("eu"));
    expect(seguir).not.toHaveBeenCalled();
  });

  // A tela vira antes da rede — um botão que espera a resposta parece
  // travado no celular. Mas desfaz se a gravação falhar.
  it("falhou: volta ao que era e avisa", async () => {
    seguir.mockImplementation(async () => {
      throw new Error("sem rede");
    });
    await act(async () => useStore.getState().alternarSeguir("novo"));

    expect(sigo()).toEqual([]);
    expect(useStore.getState().toast.msg).toMatch(/não foi possível seguir/i);
  });

  it("falhou ao deixar de seguir: continua seguindo", async () => {
    montar({ seguindo: new Set(["novo"]) });
    deixarDeSeguir.mockImplementation(async () => {
      throw new Error("sem rede");
    });
    await act(async () => useStore.getState().alternarSeguir("novo"));

    expect(sigo()).toEqual(["novo"]);
    expect(useStore.getState().toast.msg).toMatch(/deixar de seguir/i);
  });
});

describe("quem entra no feed", () => {
  it("amigos E quem eu sigo, sem repetir quem é as duas coisas", async () => {
    montar({ seguindo: new Set(["amigo", "so-sigo"]) });
    await act(async () => useStore.getState().carregarFeed());

    const ids = paginaDoFeed.mock.calls[0][0];
    expect([...ids].sort()).toEqual(["amigo", "eu", "so-sigo"]);
    // "amigo" é amigo E seguido; entra uma vez só
    expect(ids.filter((x) => x === "amigo")).toHaveLength(1);
  });

  // Quem não rodou o seguidores.sql tem `seguindo` como Set vazio (ver
  // `carregarSocial`), e o feed continua sendo o dos amigos.
  it("sem a tabela, o feed continua o de sempre", async () => {
    montar({ seguindo: new Set() });
    await act(async () => useStore.getState().carregarFeed());
    expect([...paginaDoFeed.mock.calls[0][0]].sort()).toEqual(["amigo", "eu"]);
  });

  // Quem deixou o perfil público entra no feed de todo mundo, mesmo sem
  // ninguém seguir — ver supabase/feed-publico.sql.
  it("quem deixou o perfil público entra também, mesmo sem seguir", async () => {
    montar({ idsPublicos: ["desconhecido"] });
    await act(async () => useStore.getState().carregarFeed());
    expect([...paginaDoFeed.mock.calls[0][0]].sort()).toEqual(["amigo", "desconhecido", "eu"]);
  });

  // Quem não rodou o feed-publico.sql tem `idsPublicos` como lista
  // vazia (o padrão do slice), e o feed continua o de sempre.
  it("sem a lista de públicos, o feed continua o de sempre", async () => {
    montar();
    await act(async () => useStore.getState().carregarFeed());
    expect([...paginaDoFeed.mock.calls[0][0]].sort()).toEqual(["amigo", "eu"]);
  });
});
