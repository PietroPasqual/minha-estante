import { describe, it, expect, beforeEach, vi } from "vitest";

const select = vi.fn();
const del = vi.fn(async () => ({ error: null }));
const insert = vi.fn(async () => ({ error: null }));
const eq = vi.fn();
const order = vi.fn();
const single = vi.fn(async () => ({ data: null, error: null }));

// A cadeia do supabase-js é fluente (cada método devolve `this`), então
// o mock precisa devolver o mesmo objeto em cada elo até o fim.
function tabela() {
  const q = {
    select: (...a) => {
      select(...a);
      return q;
    },
    in: async () => ({ data: [], error: null }),
    eq: (...a) => {
      eq(...a);
      return q;
    },
    order: (...a) => {
      order(...a);
      return q;
    },
    delete: () => {
      del();
      return q;
    },
    insert: (...a) => {
      insert(...a);
      return q;
    },
    single: () => single(),
    then: (resolve) => resolve({ data: [], error: null }),
  };
  return q;
}

const from = vi.fn(() => tabela());
vi.mock("../lib/supabase", () => ({ sb: { from: (...a) => from(...a) } }));

import {
  curtidasDaPagina,
  alternarCurtidaAtividade,
  comentariosDe,
  comentar,
  repostsDaPagina,
  repostar,
  desfazerRepost,
  paginaDoFeed,
} from "./feedService";

beforeEach(() => {
  from.mockClear();
  select.mockClear();
  del.mockClear();
  insert.mockClear();
  eq.mockClear();
  order.mockClear();
});

describe("curtidasDaPagina", () => {
  it("lista vazia não consulta nada", async () => {
    const mapa = await curtidasDaPagina([], "u1");
    expect(mapa).toEqual({});
    expect(from).not.toHaveBeenCalled();
  });

  it("conta as curtidas e marca a minha", async () => {
    from.mockReturnValueOnce({
      select: () => ({
        in: async () => ({
          data: [
            { atividade_id: "a1", user_id: "u1" },
            { atividade_id: "a1", user_id: "u2" },
            { atividade_id: "a2", user_id: "u2" },
          ],
        }),
      }),
    });
    const mapa = await curtidasDaPagina(["a1", "a2"], "u1");
    expect(mapa).toEqual({
      a1: { n: 2, eu: true },
      a2: { n: 1, eu: false },
    });
  });
});

describe("alternarCurtidaAtividade", () => {
  it("já curtido: apaga a própria curtida", async () => {
    await alternarCurtidaAtividade("a1", true, "u1");
    expect(from).toHaveBeenCalledWith("curtidas_atividade");
    expect(del).toHaveBeenCalledTimes(1);
    expect(eq).toHaveBeenCalledWith("atividade_id", "a1");
    expect(eq).toHaveBeenCalledWith("user_id", "u1");
  });

  it("não curtido: insere — sem mandar o user_id, que o banco preenche", async () => {
    await alternarCurtidaAtividade("a1", false, "u1");
    expect(insert).toHaveBeenCalledWith({ atividade_id: "a1" });
  });
});

describe("comentariosDe", () => {
  it("pede os comentários do post, do mais antigo para o mais novo", async () => {
    from.mockReturnValueOnce({
      select: () => ({
        eq: () => ({
          order: async () => ({ data: [{ id: "c1" }], error: null }),
        }),
      }),
    });
    const lista = await comentariosDe("a1");
    expect(lista).toEqual([{ id: "c1" }]);
  });
});

describe("comentar", () => {
  it("insere e devolve a linha criada", async () => {
    from.mockReturnValueOnce({
      insert: () => ({
        select: () => ({
          single: async () => ({ data: { id: "c1", texto: "oi" }, error: null }),
        }),
      }),
    });
    const criado = await comentar("a1", "oi");
    expect(criado).toEqual({ id: "c1", texto: "oi" });
  });

  it("manda texto e imagem juntos quando os dois existem", async () => {
    let payload = null;
    from.mockReturnValueOnce({
      insert: (p) => {
        payload = p;
        return { select: () => ({ single: async () => ({ data: p, error: null }) }) };
      },
    });
    await comentar("a1", "oi", "https://x/foto.jpg");
    expect(payload).toEqual({
      atividade_id: "a1",
      texto: "oi",
      imagem_url: "https://x/foto.jpg",
    });
  });

  it("sem imagem, manda imagem_url nulo — não some do payload", async () => {
    let payload = null;
    from.mockReturnValueOnce({
      insert: (p) => {
        payload = p;
        return { select: () => ({ single: async () => ({ data: p, error: null }) }) };
      },
    });
    await comentar("a1", "oi");
    expect(payload).toEqual({ atividade_id: "a1", texto: "oi", imagem_url: null });
  });

  it("erro do banco vira exceção", async () => {
    from.mockReturnValueOnce({
      insert: () => ({
        select: () => ({
          single: async () => ({ data: null, error: { message: "falhou" } }),
        }),
      }),
    });
    await expect(comentar("a1", "oi")).rejects.toThrow();
  });
});

describe("repostsDaPagina", () => {
  it("lista vazia não consulta nada", async () => {
    const mapa = await repostsDaPagina([], "u1");
    expect(mapa).toEqual({});
    expect(from).not.toHaveBeenCalled();
  });

  it("conta pelo ORIGINAL, não pela linha de repost", async () => {
    from.mockReturnValueOnce({
      select: () => ({
        eq: () => ({
          in: async () => ({
            data: [
              { repost_de: "orig1", user_id: "u1" },
              { repost_de: "orig1", user_id: "u2" },
              { repost_de: "orig2", user_id: "u2" },
            ],
          }),
        }),
      }),
    });
    const mapa = await repostsDaPagina(["orig1", "orig2"], "u1");
    expect(mapa).toEqual({
      orig1: { n: 2, eu: true },
      orig2: { n: 1, eu: false },
    });
  });
});

describe("repostar", () => {
  it("sem legenda, o repost é simples: dados vazio", async () => {
    let payload = null;
    from.mockReturnValueOnce({
      insert: (p) => {
        payload = p;
        return { error: null };
      },
    });
    await repostar("orig1");
    expect(payload).toEqual({ tipo: "repostou", repost_de: "orig1", dados: {} });
  });

  it("com legenda, é o repost 'citando'", async () => {
    let payload = null;
    from.mockReturnValueOnce({
      insert: (p) => {
        payload = p;
        return { error: null };
      },
    });
    await repostar("orig1", "  olha só  ");
    expect(payload).toEqual({
      tipo: "repostou",
      repost_de: "orig1",
      dados: { legenda: "olha só" },
    });
  });

  it("sem o id do original, não consulta nada", async () => {
    await repostar(null);
    expect(from).not.toHaveBeenCalled();
  });

  it("erro do banco vira exceção", async () => {
    from.mockReturnValueOnce({
      insert: () => ({ error: { message: "duplicado" } }),
    });
    await expect(repostar("orig1")).rejects.toThrow();
  });
});

describe("desfazerRepost", () => {
  it("apaga pelo original, pelo autor e pelo tipo", async () => {
    await desfazerRepost("orig1", "u1");
    expect(from).toHaveBeenCalledWith("atividades");
    expect(del).toHaveBeenCalledTimes(1);
    expect(eq).toHaveBeenCalledWith("repost_de", "orig1");
    expect(eq).toHaveBeenCalledWith("user_id", "u1");
    expect(eq).toHaveBeenCalledWith("tipo", "repostou");
  });
});

// A cadeia real do supabase-js encadeia E é "thenable" ao mesmo tempo
// (`select().in().order().limit()` e depois `await` no resultado) — o
// mock genérico de `tabela()` não sustenta isso porque o `.in()` dele já
// devolve uma Promise. Estes testes usam a cadeia própria.
function encadeavel(resultado) {
  const q = {
    select: () => q,
    in: () => q,
    order: () => q,
    limit: () => q,
    then: (resolve) => resolve(resultado),
  };
  return q;
}

// O bug de produção que motivou tirar o embed: `original:atividades!fk(...)`
// (a tabela se consultando por dentro, via `repost_de`) podia voltar
// vazio SEM ERRO nenhum, mesmo com a linha existindo e visível. A
// segunda consulta, separada, não tem essa armadilha.
describe("paginaDoFeed", () => {
  it("sem reposts na página, uma consulta só", async () => {
    const pagina = [{ id: "e1", tipo: "finalizou", repost_de: null, obras: null }];
    from.mockReturnValueOnce(encadeavel({ data: pagina, error: null }));
    const resultado = await paginaDoFeed(["u1"], null, 20);
    expect(from).toHaveBeenCalledTimes(1);
    expect(resultado).toEqual(pagina);
  });

  it("com repost, busca os originais numa segunda consulta e anexa", async () => {
    const pagina = [
      { id: "r1", tipo: "repostou", repost_de: "orig1", obras: null },
      { id: "e1", tipo: "finalizou", repost_de: null, obras: null },
    ];
    const original = { id: "orig1", tipo: "postou", user_id: "amigo", dados: {} };
    from.mockReturnValueOnce(encadeavel({ data: pagina, error: null }));
    from.mockReturnValueOnce(encadeavel({ data: [original], error: null }));

    const resultado = await paginaDoFeed(["u1"], null, 20);

    expect(from).toHaveBeenCalledTimes(2);
    expect(resultado[0].original).toEqual(original);
    // a linha sem repost não ganha a chave à toa
    expect(resultado[1].original).toBeUndefined();
  });

  it("dois reposts do MESMO original pedem o id uma vez só", async () => {
    const pagina = [
      { id: "r1", tipo: "repostou", repost_de: "orig1", obras: null },
      { id: "r2", tipo: "repostou", repost_de: "orig1", obras: null },
    ];
    let idsPedidos = null;
    from.mockReturnValueOnce(encadeavel({ data: pagina, error: null }));
    from.mockReturnValueOnce({
      select: () => ({
        in: (_col, ids) => {
          idsPedidos = ids;
          return encadeavel({ data: [{ id: "orig1" }], error: null });
        },
      }),
    });
    await paginaDoFeed(["u1"], null, 20);
    expect(idsPedidos).toEqual(["orig1"]);
  });

  it("original que a RLS esconde (ou consulta que falha) não derruba a página", async () => {
    const pagina = [{ id: "r1", tipo: "repostou", repost_de: "orig1", obras: null }];
    from.mockReturnValueOnce(encadeavel({ data: pagina, error: null }));
    from.mockReturnValueOnce(encadeavel({ data: null, error: { message: "falhou" } }));

    const resultado = await paginaDoFeed(["u1"], null, 20);
    expect(resultado[0].original).toBeNull();
  });

  it("erro na página principal ainda vira exceção, como antes", async () => {
    from.mockReturnValueOnce(encadeavel({ data: null, error: { message: "caiu" } }));
    await expect(paginaDoFeed(["u1"], null, 20)).rejects.toThrow();
  });
});
