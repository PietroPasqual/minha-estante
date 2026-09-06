import { describe, it, expect, vi, beforeEach } from "vitest";

// vi.hoisted porque o vi.mock sobe para o topo do arquivo: sem isso, a
// fábrica rodaria antes de `invoke` existir.
const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock("../../lib/supabase", () => ({ sb: { functions: { invoke } } }));

import { lerLista, usuarioValido } from "./trakt";

const responder = (data) => invoke.mockResolvedValue({ data, error: null });

const serie = {
  title: "Breaking Bad",
  year: 2008,
  ids: { trakt: 1388, slug: "breaking-bad", tmdb: 1396 },
  status: "ended",
  aired_episodes: 62,
  genres: ["drama"],
  country: "us",
};

const listaCheia = {
  usuario: "fulano",
  watched_shows: [{ show: serie, seasons: [{ number: 1, watched: 62 }] }],
  watched_movies: [],
  watchlist: [],
  ratings: [],
};

beforeEach(() => {
  invoke.mockReset();
});

describe("usuarioValido", () => {
  it("aceita o @ com ou sem arroba", () => {
    expect(usuarioValido("@fulano")).toBe("fulano");
    expect(usuarioValido("  fulano.de-tal_2 ")).toBe("fulano.de-tal_2");
  });

  // O @ entra no CAMINHO da URL do Trakt, do outro lado da Edge Function.
  it("recusa o que sairia da rota", () => {
    expect(usuarioValido("../../users/outro")).toBe(null);
    expect(usuarioValido("fulano/watched")).toBe(null);
    expect(usuarioValido("")).toBe(null);
    expect(usuarioValido(null)).toBe(null);
  });
});

describe("lerLista", () => {
  it("chama a Edge Function com o @ limpo", async () => {
    responder(listaCheia);
    await lerLista("  @fulano ");
    expect(invoke).toHaveBeenCalledWith("buscar-trakt", { body: { usuario: "fulano" } });
  });

  it("devolve as ENTRADAS que o lib/trakt.js leu", async () => {
    responder(listaCheia);
    const entradas = await lerLista("fulano");
    expect(entradas).toHaveLength(1);
    expect(entradas[0]).toMatchObject({ fonte: "trakt", titulo: "Breaking Bad", progresso: 62 });
  });

  it("nem sai daqui com o @ vazio", async () => {
    await expect(lerLista(" ")).rejects.toThrow("Escreva o @ da conta no Trakt.");
    expect(invoke).not.toHaveBeenCalled();
  });

  // ---------- cada marca da função vira a frase que diz o que fazer ----------
  it("diz que o @ não existe", async () => {
    responder({ naoAchei: true });
    await expect(lerLista("fulano")).rejects.toThrow(/não existe no Trakt/);
  });

  it("diz que o perfil está privado, e não que o @ está errado", async () => {
    responder({ privado: true });
    await expect(lerLista("fulano")).rejects.toThrow(/privado no Trakt/);
  });

  it("diz que a fonte não está configurada quando falta a chave do servidor", async () => {
    responder({ semChave: true });
    await expect(lerLista("fulano")).rejects.toThrow(/não está configurada/);
  });

  it("pede paciência quando o Trakt limitou", async () => {
    responder({ limite: true });
    await expect(lerLista("fulano")).rejects.toThrow(/pediu uma pausa/);
  });

  it("erro da função não vaza para a tela", async () => {
    responder({ erro: "a fonte não respondeu" });
    await expect(lerLista("fulano")).rejects.toThrow(/não respondeu como esperado/);
  });

  it("função fora do ar vira frase, não exceção crua", async () => {
    invoke.mockRejectedValue(new Error("Failed to fetch"));
    await expect(lerLista("fulano")).rejects.toThrow(/Não consegui falar com o Trakt/);
  });

  it("resposta com erro do supabase-js também", async () => {
    invoke.mockResolvedValue({ data: null, error: { message: "boom" } });
    await expect(lerLista("fulano")).rejects.toThrow(/Não consegui falar com o Trakt/);
  });

  // Perfil público e vazio: a mensagem tem de dizer isso, e não "erro".
  it("perfil sem nada não é falha", async () => {
    responder({ usuario: "fulano", watched_shows: [], watched_movies: [] });
    await expect(lerLista("fulano")).rejects.toThrow(/Não há obras nesse perfil do Trakt/);
  });
});
