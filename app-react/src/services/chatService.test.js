import { describe, it, expect, vi, beforeEach } from "vitest";

// A consulta é montada em cadeia (`.from().select().or().order().limit()`),
// e o que este arquivo precisa medir é justamente COMO ela foi montada —
// não o que o banco devolveria. Então o dublê guarda cada elo.
const chamadas = vi.hoisted(() => ({ ordem: null, limite: null, tabela: null, resposta: [] }));
vi.mock("../lib/supabase", () => {
  const cadeia = {
    select: () => cadeia,
    or: () => cadeia,
    eq: () => cadeia,
    order: (campo, opcoes) => {
      chamadas.ordem = { campo, ...opcoes };
      return cadeia;
    },
    limit: (n) => {
      chamadas.limite = n;
      return Promise.resolve({ data: chamadas.resposta, error: null });
    },
    insert: () => Promise.resolve({ error: null }),
  };
  return {
    sb: {
      from: (t) => {
        chamadas.tabela = t;
        return cadeia;
      },
    },
  };
});

import { listarMensagens, listarMensagensGrupo } from "./chatService";

const msg = (i) => ({ id: `m${i}`, texto: `mensagem ${i}`, created_at: `2026-08-${i}` });

beforeEach(() => {
  chamadas.ordem = null;
  chamadas.limite = null;
  chamadas.resposta = [];
});

// ---------- as 100 mais NOVAS, e não as 100 mais velhas ----------
// `limit` recorta DEPOIS de ordenar. Pedindo ordem crescente e limitando
// em 100, o que voltava era o COMEÇO da conversa: numa conversa de 50 mil
// mensagens a pessoa abria o chat e via mensagens de um mês atrás, sem
// como alcançar as recentes — elas nunca chegavam ao aparelho.
//
// Medido num Postgres 16 com 2 milhões de mensagens e um par com 50 mil:
// a consulta antiga devolvia até 10/07 numa conversa cuja última mensagem
// era de 14/08.
describe("o histórico traz o fim da conversa", () => {
  it("pede as mais novas ao banco", async () => {
    await listarMensagens("eu", "amigo");
    expect(chamadas.ordem, "a ordenação sumiu").toBeTruthy();
    expect(chamadas.ordem.campo).toBe("created_at");
    expect(
      chamadas.ordem.ascending,
      "voltou a pedir as mais VELHAS: o chat mostra o começo da conversa"
    ).toBe(false);
    expect(chamadas.limite).toBe(100);
  });

  // A tela desenha na ordem em que recebe. Pedir `desc` sem desfazer
  // deixaria a conversa de cabeça para baixo.
  it("mas devolve em ordem cronológica, para a tela", async () => {
    chamadas.resposta = [msg(3), msg(2), msg(1)];
    const r = await listarMensagens("eu", "amigo");
    expect(r.map((m) => m.id)).toEqual(["m1", "m2", "m3"]);
  });

  it("o grupo segue a mesma regra", async () => {
    chamadas.resposta = [msg(3), msg(2), msg(1)];
    const r = await listarMensagensGrupo("g1");
    expect(chamadas.tabela).toBe("grupo_mensagens");
    expect(chamadas.ordem.ascending).toBe(false);
    expect(r.map((m) => m.id)).toEqual(["m1", "m2", "m3"]);
  });

  // `reverse` mexe no próprio array, e o `data` do supabase-js não é
  // nosso para virar do avesso — outro assinante do mesmo objeto veria a
  // lista trocar debaixo dele.
  it("não vira o array do supabase do avesso", async () => {
    const original = [msg(3), msg(2), msg(1)];
    chamadas.resposta = original;
    await listarMensagens("eu", "amigo");
    expect(original.map((m) => m.id)).toEqual(["m3", "m2", "m1"]);
  });

  it("conversa vazia não quebra", async () => {
    chamadas.resposta = null;
    expect(await listarMensagens("eu", "amigo")).toEqual([]);
  });
});
