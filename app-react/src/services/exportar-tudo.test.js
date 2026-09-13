import { describe, expect, it, vi, beforeEach } from "vitest";

// O dublê guarda o que foi PEDIDO de cada tabela: é o filtro que decide
// se a exportação traz os dados da pessoa ou os de mais alguém.
const pedidos = [];
let respostaDe = {};
let limiteServidor = 1000;

const construtor = (tabela) => {
  const estado = { tabela, eq: null, or: null, inicio: 0, fim: 999, ordem: [] };
  const alvo = {
    select() {
      return alvo;
    },
    eq(coluna, valor) {
      estado.eq = [coluna, valor];
      return alvo;
    },
    or(expr) {
      estado.or = expr;
      return alvo;
    },
    order(coluna) {
      estado.ordem.push(coluna);
      return alvo;
    },
    range(inicio, fim) {
      estado.inicio = inicio;
      estado.fim = fim;
      return alvo;
    },
    then(resolve) {
      pedidos.push(estado);
      const r = respostaDe[tabela] ?? { data: [], error: null };
      const resposta = typeof r === "function" ? r(estado) : r;
      return Promise.resolve({
        ...resposta,
        data:
          resposta.data?.slice(
            estado.inicio,
            Math.min(estado.fim + 1, estado.inicio + limiteServidor)
          ) ?? null,
      }).then(resolve);
    },
  };
  return alvo;
};

vi.mock("../lib/supabase", () => ({ sb: { from: (t) => construtor(t) } }));
vi.mock("./estanteService", () => ({
  criarObra: vi.fn(async (o) => o),
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async () => ({})),
  removerObra: vi.fn(async () => {}),
}));
const baixarArquivo = vi.fn(() => true);
vi.mock("../lib/navegador", () => ({ baixarArquivo: (...a) => baixarArquivo(...a) }));

import { FONTES } from "../lib/exportacao";
import { exportarTodosOsDados, reunirTodosOsDados } from "./backupService";

const U = "u1";

beforeEach(() => {
  pedidos.length = 0;
  respostaDe = {};
  limiteServidor = 1000;
  baixarArquivo.mockClear();
  baixarArquivo.mockReturnValue(true);
});

const pedidoDe = (tabela) => pedidos.find((p) => p.tabela === tabela);

it.each([1000, 100])(
  "exporta todas as linhas mesmo com teto de %s por resposta",
  async (limite) => {
    limiteServidor = limite;
    const obras = Array.from({ length: 1205 }, (_, i) => ({ id: String(i), name: `Obra ${i}` }));
    respostaDe.obras = { data: obras, error: null };
    const arquivo = await reunirTodosOsDados(U);
    expect(arquivo.dados.obras).toEqual(obras);
    expect(arquivo.contagem.obras).toBe(1205);
    expect(arquivo.completo).toBe(true);
    expect(pedidos.filter((p) => p.tabela === "obras").every((p) => p.eq?.[1] === U)).toBe(true);
  }
);

it("erro numa página posterior impede anunciar a exportação como completa", async () => {
  respostaDe.mensagens = (estado) =>
    estado.inicio === 0
      ? { data: Array.from({ length: 500 }, (_, i) => ({ id: String(i) })), error: null }
      : { data: null, error: { code: "42501" } };
  const arquivo = await reunirTodosOsDados(U);
  expect(arquivo.completo).toBe(false);
  expect(arquivo.incompleto).toEqual([expect.objectContaining({ o_que: "mensagens" })]);
});

// ---------- levar os próprios dados embora ----------
// A única exportação que existia levava as obras. Perfil, anotações,
// leituras, coleções, amizades, seguidores, mensagens, publicações e
// denúncias não saíam de jeito nenhum.
describe("reunir todos os dados", () => {
  it("passa por todas as fontes do manifesto", async () => {
    await reunirTodosOsDados(U);
    expect(pedidos.map((p) => p.tabela)).toEqual(FONTES.map((f) => f.tabela));
  });

  it("filtra pela conta onde há coluna de dono", async () => {
    await reunirTodosOsDados(U);
    expect(pedidoDe("obras").eq).toEqual(["user_id", U]);
    expect(pedidoDe("leituras").eq).toEqual(["user_id", U]);
    expect(pedidoDe("visitas").eq).toEqual(["dono", U]);
  });

  // Quem ela adicionou E quem a adicionou: os dois lados são dado dela.
  it.each(["amizades", "seguidores", "mensagens"])("%s vem dos dois lados", async (tabela) => {
    await reunirTodosOsDados(U);
    const p = pedidoDe(tabela);
    expect(p.eq, "um filtro de um lado só traria metade").toBeNull();
    expect(p.or).toMatch(new RegExp(`${U}.*${U}`));
  });

  // A RLS de grupo é por participação, e essas tabelas não têm coluna de
  // dono: um `eq("user_id", …)` devolveria vazio em silêncio.
  it.each(["grupos", "grupo_membros", "grupo_mensagens", "denuncias"])(
    "%s confia na política, sem filtro próprio",
    async (tabela) => {
      await reunirTodosOsDados(U);
      expect(pedidoDe(tabela).eq).toBeNull();
      expect(pedidoDe(tabela).or).toBeNull();
    }
  );

  it("o que veio do banco aparece no arquivo, contado", async () => {
    respostaDe.obras = { data: [{ id: "o1", name: "Berserk" }], error: null };
    respostaDe.mensagens = { data: [{ id: "m1" }, { id: "m2" }], error: null };
    const a = await reunirTodosOsDados(U);
    expect(a.dados.obras).toHaveLength(1);
    expect(a.contagem.mensagens).toBe(2);
    expect(a.completo).toBe(true);
  });

  it("o progresso anda por fonte, com o nome do que está saindo", async () => {
    const passos = [];
    await reunirTodosOsDados(U, (p) => passos.push(p));
    expect(passos[0]).toMatchObject({ feitas: 0, total: FONTES.length, o_que: "perfil" });
    expect(passos.at(-1)).toMatchObject({ feitas: FONTES.length, total: FONTES.length });
  });
});

// Uma tabela que falha não pode levar as outras dezenove junto — nem
// sumir sem deixar rastro, que é o que faria a pessoa guardar um arquivo
// furado achando que ele tem tudo.
describe("quando uma tabela falha", () => {
  it("as outras continuam saindo", async () => {
    respostaDe.mensagens = { data: null, error: { code: "42501" } };
    respostaDe.obras = { data: [{ id: "o1" }], error: null };
    const a = await reunirTodosOsDados(U);
    expect(a.dados.obras).toHaveLength(1);
    expect(new Set(pedidos.map((p) => p.tabela)).size).toBe(FONTES.length);
  });

  it("e o arquivo diz que está incompleto, e qual faltou", async () => {
    respostaDe.mensagens = { data: null, error: { code: "42501" } };
    const a = await reunirTodosOsDados(U);
    expect(a.completo).toBe(false);
    expect(a.incompleto).toHaveLength(1);
    expect(a.incompleto[0].o_que).toBe("mensagens");
    expect(a.incompleto[0].motivo).toMatch(/recusou/i);
  });

  it("o motivo não repete a entranha do servidor", async () => {
    respostaDe.obras = {
      data: null,
      error: { message: "/home/deno/x.ts: SUPABASE_KEY inválida em https://x/y?apikey=abc" },
    };
    const a = await reunirTodosOsDados(U);
    expect(JSON.stringify(a.incompleto)).not.toMatch(/apikey|\.ts|SUPABASE_KEY/);
  });
});

describe("baixar", () => {
  it("baixa com o nome e o conteúdo montados", async () => {
    respostaDe.obras = { data: [{ id: "o1" }], error: null };
    await exportarTodosOsDados(U);
    const [conteudo, nome] = baixarArquivo.mock.calls[0];
    expect(nome).toMatch(/^estanty-meus-dados-\d{4}-\d{2}-\d{2}\.json$/);
    expect(JSON.parse(conteudo).dados.obras).toHaveLength(1);
  });

  it("navegador que bloqueia o download vira erro, e não silêncio", async () => {
    baixarArquivo.mockReturnValue(false);
    await expect(exportarTodosOsDados(U)).rejects.toThrow(/bloqueou/i);
  });
});
