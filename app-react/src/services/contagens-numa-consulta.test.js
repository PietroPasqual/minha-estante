import { beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.hoisted(() => vi.fn());
const from = vi.hoisted(() => vi.fn());
vi.mock("../lib/supabase", () => ({ sb: { rpc, from } }));

import { contagensDaPagina } from "./feedService";
import { resumoDosAmigos, ultimaObraDeCada } from "./socialService";

// ---------- contar linha por linha no navegador ----------
// Três consultas por página do feed, cada uma baixando as linhas para o
// JS contar. Um post com 500 comentários trazia 500 linhas para produzir
// UM número — o feed ficava mais lento exatamente quando havia mais o
// que ver. E `obrasDeVarios`/`estantesDe` baixavam a estante inteira de
// cada amigo para somar 30 números.

beforeEach(() => {
  rpc.mockReset();
  from.mockReset();
});

describe("as contagens do feed", () => {
  it("uma consulta devolve as três coisas, na forma que as telas esperam", async () => {
    rpc.mockResolvedValue({
      data: [
        {
          atividade_id: "a1",
          curtidas: 3,
          eu_curti: true,
          comentarios: 5,
          reposts: 1,
          eu_repostei: false,
        },
        {
          atividade_id: "a2",
          curtidas: 0,
          eu_curti: false,
          comentarios: 0,
          reposts: 0,
          eu_repostei: false,
        },
      ],
      error: null,
    });
    const r = await contagensDaPagina(["a1", "a2"]);
    expect(r.curtidas).toEqual({ a1: { n: 3, eu: true }, a2: { n: 0, eu: false } });
    expect(r.comentarios).toEqual({ a1: 5, a2: 0 });
    expect(r.reposts).toEqual({ a1: { n: 1, eu: false }, a2: { n: 0, eu: false } });
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  // `bigint` volta como texto do PostgREST; um `n` de texto quebraria a
  // comparação e a soma na tela.
  it("os números voltam como número, e não como texto", async () => {
    rpc.mockResolvedValue({
      data: [
        {
          atividade_id: "a1",
          curtidas: "12",
          eu_curti: true,
          comentarios: "7",
          reposts: "2",
          eu_repostei: true,
        },
      ],
      error: null,
    });
    const r = await contagensDaPagina(["a1"]);
    expect(r.curtidas.a1.n).toBe(12);
    expect(r.comentarios.a1).toBe(7);
    expect(r.reposts.a1.n).toBe(2);
  });

  it("lista vazia não vai ao servidor", async () => {
    expect(await contagensDaPagina([])).toEqual({ curtidas: {}, comentarios: {}, reposts: {} });
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each([{ code: "42883" }, { code: "PGRST202" }])(
    "banco sem a função devolve null, para quem chama usar as três de sempre (%o)",
    async (error) => {
      rpc.mockResolvedValue({ data: null, error });
      expect(await contagensDaPagina(["a1"])).toBeNull();
    }
  );

  // Erro de verdade não pode virar `null`: quem chama trataria como
  // "banco antigo" e faria três consultas que também vão falhar.
  it("erro de verdade sobe", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "42501", message: "denied" } });
    await expect(contagensDaPagina(["a1"])).rejects.toMatchObject({ code: "42501" });
  });
});

describe("o resumo dos amigos", () => {
  it("vira um mapa por pessoa, com os números prontos", async () => {
    rpc.mockResolvedValue({
      data: [
        {
          user_id: "amigo1",
          obras: "4",
          caps: "556",
          finalizadas: "1",
          ativas: "2",
          por_tipo: { manga: 494, serie: 62 },
        },
      ],
      error: null,
    });
    const r = await resumoDosAmigos(["amigo1"]);
    expect(r.amigo1).toEqual({
      obras: 4,
      caps: 556,
      finalizadas: 1,
      ativas: 2,
      porTipo: { manga: 494, serie: 62 },
    });
  });

  it("pessoa sem obra nenhuma simplesmente não aparece", async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    expect(await resumoDosAmigos(["ninguem"])).toEqual({});
  });

  it("sem ids, não vai ao servidor", async () => {
    expect(await resumoDosAmigos([])).toEqual({});
    expect(rpc).not.toHaveBeenCalled();
  });

  it("banco sem a função devolve null", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "42883" } });
    expect(await resumoDosAmigos(["x"])).toBeNull();
  });
});

describe("a última obra de cada pessoa", () => {
  it("devolve uma linha por amigo", async () => {
    rpc.mockResolvedValue({
      data: [{ user_id: "amigo1", id: "o1", name: "Berserk", chapter: 374 }],
      error: null,
    });
    const r = await ultimaObraDeCada(["amigo1"]);
    expect(r).toHaveLength(1);
    expect(r[0].name).toBe("Berserk");
  });

  it("banco sem a função devolve null", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "PGRST202" } });
    expect(await ultimaObraDeCada(["x"])).toBeNull();
  });

  // `null` (não dá para saber) e `[]` (ninguém mexeu em nada) mandam a
  // tela fazer coisas opostas.
  it("e lista vazia é diferente de null", async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    expect(await ultimaObraDeCada(["x"])).toEqual([]);
  });
});
