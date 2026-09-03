import { describe, expect, it, vi, beforeEach } from "vitest";

const { invoke, rpc } = vi.hoisted(() => ({
  invoke: vi.fn(async () => ({ error: 1 })),
  rpc: vi.fn(async () => ({ data: [], error: null })),
}));
vi.mock("../lib/supabase", () => ({ sb: { functions: { invoke }, rpc } }));

import { limparBuscas } from "./buscaCacheService";
import { buscarViaMangaDex, buscarVolumes, conferirVarias } from "./capitulosService";

// ---------- o que a pessoa digita não sai para terceiros ----------
// A reserva do MangaDex eram três proxies CORS públicos:
// api.codetabs.com, api.allorigins.win e corsproxy.org. Todo termo de
// busca passava por um deles — serviços que não são nossos, sem contrato
// e sem política de retenção conhecida — e a resposta voltava para
// dentro do app sem ninguém saber de onde tinha vindo de verdade.
//
// A `buscar-mangadex` sempre foi a primeira opção; ela só nunca esteve
// no repositório. Agora está, e é o único caminho.

const TERCEIROS = /codetabs|allorigins|corsproxy|api\.mangadex\.org/i;

beforeEach(() => {
  limparBuscas();
  invoke.mockReset();
  invoke.mockResolvedValue({ error: 1 });
  rpc.mockResolvedValue({ data: [], error: null });
  global.fetch = vi.fn(async () => ({ ok: true, json: async () => ({}), text: async () => "{}" }));
});

describe("com a Edge Function fora do ar", () => {
  it("a busca falha em vez de sair por um proxy público", async () => {
    await expect(buscarViaMangaDex("Berserk")).rejects.toThrow(/indispon/i);
  });

  it("e nenhum endereço de terceiro é chamado", async () => {
    await buscarViaMangaDex("Berserk").catch(() => {});
    const chamados = global.fetch.mock.calls.map(([u]) => String(u));
    expect(
      chamados.filter((u) => TERCEIROS.test(u)),
      "o termo de busca saiu para um servidor que não é nosso"
    ).toEqual([]);
  });

  // `buscarVolumes` engole o erro e devolve null: é um complemento da
  // tela, não a busca principal. O que não pode é sair por fora.
  it("o mesmo vale para a busca de volumes", async () => {
    await expect(buscarVolumes("Berserk")).resolves.toBeNull();
    const chamados = global.fetch.mock.calls.map(([u]) => String(u));
    expect(chamados.filter((u) => TERCEIROS.test(u))).toEqual([]);
  });
});

// ---------- a conferida em lote não pode parar no primeiro erro ----------
// `conferirVarias` percorre a estante inteira. Antes, um MangaDex fora
// do ar caía no proxy e quase nunca lançava; agora lança — e o `catch`
// dentro do laço é o que garante que uma obra ruim não leve as outras.
describe("conferir várias obras de uma vez", () => {
  const obras = [
    { id: "o1", name: "Berserk", tipo: "manga" },
    { id: "o2", name: "Frieren", tipo: "manga" },
  ];

  it("a Edge Function fora do ar não derruba a conferida", async () => {
    await expect(conferirVarias(obras)).resolves.toEqual({});
  });

  it("e avisa o progresso de todas, mesmo falhando", async () => {
    const passos = [];
    await conferirVarias(obras, (feito, total, nome) => passos.push([feito, total, nome]));
    expect(passos).toEqual([
      [1, 2, "Berserk"],
      [2, 2, "Frieren"],
    ]);
  });

  it("lista vazia não vai a lugar nenhum", async () => {
    await expect(conferirVarias([])).resolves.toEqual({});
    expect(invoke).not.toHaveBeenCalled();
  });
});

describe("com a Edge Function no ar", () => {
  it("a consulta vai por ela, e o caminho vai no corpo", async () => {
    invoke.mockImplementation(async (fn) =>
      fn === "buscar-mangadex"
        ? {
            data: {
              data: [
                {
                  id: "x",
                  attributes: { title: { en: "Berserk" }, lastChapter: "364" },
                  relationships: [],
                },
              ],
            },
            error: null,
          }
        : { error: 1 }
    );

    const r = await buscarViaMangaDex("Berserk");
    expect(r.titulo).toBe("Berserk");

    const [nome, opcoes] = invoke.mock.calls[0];
    expect(nome).toBe("buscar-mangadex");
    expect(opcoes.body.path).toMatch(/^\/manga\?/);
    // O caminho é relativo: o host fica do lado do servidor, na função.
    expect(opcoes.body.path).not.toMatch(/^https?:/);
  });
});
