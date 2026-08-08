import { describe, it, expect, vi, beforeEach } from "vitest";

const rpc = vi.hoisted(() => vi.fn(async () => ({ data: [], error: null })));
vi.mock("../lib/supabase", () => ({ sb: { rpc } }));

// ---------- módulo novo a cada teste ----------
// `temFuncao` é variável de MÓDULO: ela lembra, para a sessão inteira,
// que o banco não conhece a função. É o comportamento certo em produção
// (uma tentativa perdida, não uma por carregamento) e é veneno num
// arquivo de teste — o primeiro teste que derruba a bandeira faz todos
// os seguintes passarem sem chamar nada, verdes e vazios.
const carregar = async () => {
  vi.resetModules();
  return (await import("./notasService")).notasDaComunidade;
};

const idsFalsos = (n) => Array.from({ length: n }, (_, i) => `m${i}`);

beforeEach(() => {
  rpc.mockReset();
  rpc.mockResolvedValue({ data: [], error: null });
});

describe("a média da comunidade", () => {
  it("devolve um mapa por midia_id", async () => {
    const notasDaComunidade = await carregar();
    rpc.mockResolvedValue({
      data: [{ midia_id: "m1", media: "7.4", n: 12 }],
      error: null,
    });

    expect(await notasDaComunidade(["m1"])).toEqual({ m1: { media: 7.4, n: 12 } });
  });

  // `numeric` viaja como STRING no PostgREST. Sem o `Number` aqui, o
  // `media <= 0` do lib/comunidade compararia texto, e a formatação
  // mostraria "7.40" em vez de "7.4".
  it("converte o numeric que chega como texto", async () => {
    const notasDaComunidade = await carregar();
    rpc.mockResolvedValue({ data: [{ midia_id: "m1", media: "8.0", n: "3" }], error: null });

    const mapa = await notasDaComunidade(["m1"]);
    expect(mapa.m1.media).toBe(8);
    expect(mapa.m1.n).toBe(3);
  });

  it("sem id nenhum não vai ao banco", async () => {
    const notasDaComunidade = await carregar();
    expect(await notasDaComunidade([])).toEqual({});
    expect(await notasDaComunidade(null)).toEqual({});
    // obra cadastrada à mão não tem midia_id, e uma estante inteira
    // assim não pode virar uma chamada de lista vazia
    expect(await notasDaComunidade([null, undefined, ""])).toEqual({});
    expect(rpc).not.toHaveBeenCalled();
  });

  it("id repetido vai uma vez só", async () => {
    const notasDaComunidade = await carregar();
    await notasDaComunidade(["m1", "m1", "m2"]);
    expect(rpc.mock.calls[0][1].midias).toEqual(["m1", "m2"]);
  });
});

// ---------- o teto de 50 é do banco ----------
// A função corta em `midias[1:50]`. Mandar 120 ids numa chamada só não
// daria erro: daria os 50 primeiros em silêncio, e o selo sumiria das
// outras 70 obras sem nada indicando o motivo.
describe("estante maior que o teto por chamada", () => {
  it("120 obras viram três chamadas de no máximo 50", async () => {
    const notasDaComunidade = await carregar();
    await notasDaComunidade(idsFalsos(120));

    expect(rpc).toHaveBeenCalledTimes(3);
    const tamanhos = rpc.mock.calls.map((c) => c[1].midias.length);
    expect(tamanhos).toEqual([50, 50, 20]);
    // e nenhuma obra pode ficar de fora da divisão
    expect(rpc.mock.calls.flatMap((c) => c[1].midias)).toEqual(idsFalsos(120));
  });

  it("exatamente 50 continua sendo uma chamada só", async () => {
    const notasDaComunidade = await carregar();
    await notasDaComunidade(idsFalsos(50));
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it("as fatias se juntam num mapa só", async () => {
    const notasDaComunidade = await carregar();
    rpc
      .mockResolvedValueOnce({ data: [{ midia_id: "m0", media: 7, n: 3 }], error: null })
      .mockResolvedValueOnce({ data: [{ midia_id: "m50", media: 9, n: 4 }], error: null });

    const mapa = await notasDaComunidade(idsFalsos(60));
    expect(Object.keys(mapa).sort()).toEqual(["m0", "m50"]);
  });

  // Uma fatia que falha não pode apagar as que deram certo: o selo
  // sumiria da estante inteira por causa de um erro em 50 obras.
  it("uma fatia que falha não derruba as outras", async () => {
    const notasDaComunidade = await carregar();
    rpc
      .mockResolvedValueOnce({ data: null, error: { code: "PGRST301", message: "JWT expired" } })
      .mockResolvedValueOnce({ data: [{ midia_id: "m50", media: 9, n: 4 }], error: null });

    expect(await notasDaComunidade(idsFalsos(60))).toEqual({ m50: { media: 9, n: 4 } });
  });
});

// ---------- ninguém rodou o SQL ainda ----------
// A função só existe depois que alguém executa o notas-comunidade.sql no
// painel. Até lá o app tem de continuar inteiro: o selo não aparece, e
// mais nada muda.
describe("banco ainda sem a função", () => {
  const semFuncao = {
    code: "PGRST202",
    message: "Could not find the function public.notas_da_comunidade(midias) in the schema cache",
  };

  it("devolve mapa vazio em vez de estourar", async () => {
    const notasDaComunidade = await carregar();
    rpc.mockResolvedValue({ data: null, error: semFuncao });
    expect(await notasDaComunidade(["m1"])).toEqual({});
  });

  it("depois de descobrir, não pergunta de novo", async () => {
    const notasDaComunidade = await carregar();
    rpc.mockResolvedValue({ data: null, error: semFuncao });

    await notasDaComunidade(["m1"]);
    await notasDaComunidade(["m2"]);
    await notasDaComunidade(["m3"]);

    expect(rpc).toHaveBeenCalledTimes(1);
  });

  // A distinção que importa: um JWT vencido é passageiro, e desligar a
  // busca por causa dele deixaria o selo morto até recarregar a página.
  it("erro passageiro NÃO desliga a busca", async () => {
    const notasDaComunidade = await carregar();
    rpc.mockResolvedValue({ data: null, error: { code: "PGRST301", message: "JWT expired" } });

    await notasDaComunidade(["m1"]);
    await notasDaComunidade(["m2"]);

    expect(rpc).toHaveBeenCalledTimes(2);
  });
});
