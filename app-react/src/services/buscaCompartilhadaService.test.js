import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn(async () => ({ data: [], error: null })) }));
vi.mock("../lib/supabase", () => ({ sb: { rpc } }));

const { offline } = vi.hoisted(() => ({ offline: vi.fn(() => false) }));
vi.mock("../lib/fila", () => ({ estaOffline: (...a) => offline(...a) }));

import { lerBuscaCompartilhada, registrarEscolha } from "./buscaCompartilhadaService";

const linha = (extra = {}) => ({
  id: "uuid-1",
  titulo: "Berserk",
  total: 374,
  pub: "finalizada",
  capa_url: "capa.jpg",
  ...extra,
});

const chamadas = (nome) => rpc.mock.calls.filter(([n]) => n === nome);

beforeEach(() => {
  rpc.mockClear();
  rpc.mockResolvedValue({ data: [], error: null });
  offline.mockReturnValue(false);
});
afterEach(() => vi.useRealTimers());

describe("ler: o que o catálogo já sabe", () => {
  it("devolve as linhas na ordem em que vieram", async () => {
    rpc.mockResolvedValue({
      data: [linha(), linha({ id: "uuid-2", titulo: "Gigantomakhia" })],
      error: null,
    });
    const r = await lerBuscaCompartilhada("berserk", "manga");
    expect(r.map((l) => l.titulo)).toEqual(["Berserk", "Gigantomakhia"]);
  });

  it("chama a função com os parâmetros nomeados", async () => {
    await lerBuscaCompartilhada("berserk", "anime");
    expect(rpc).toHaveBeenCalledWith("busca_em_cache", { p_termo: "berserk", p_tipo: "anime" });
  });
});

// A regra que manda no arquivo, a mesma do midiasService: nada aqui pode
// impedir alguém de conferir capítulo. Toda falha vira "não sei" e a
// busca de sempre acontece — por isso todo caso abaixo devolve `[]`, e
// nenhum estoura.
describe("toda falha vira lista vazia", () => {
  it("termo vazio nem chega a virar requisição", async () => {
    expect(await lerBuscaCompartilhada("", "manga")).toEqual([]);
    expect(await lerBuscaCompartilhada(null, "manga")).toEqual([]);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("offline nem tenta", async () => {
    offline.mockReturnValue(true);
    expect(await lerBuscaCompartilhada("berserk", "manga")).toEqual([]);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("erro do banco (o SQL ainda não rodado, por exemplo)", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "function does not exist" } });
    expect(await lerBuscaCompartilhada("berserk", "manga")).toEqual([]);
  });

  it("resposta que não é lista", async () => {
    rpc.mockResolvedValue({ data: { titulo: "Berserk" }, error: null });
    expect(await lerBuscaCompartilhada("berserk", "manga")).toEqual([]);
  });

  it("a chamada rejeita", async () => {
    rpc.mockRejectedValue(new Error("sem rede"));
    expect(await lerBuscaCompartilhada("berserk", "manga")).toEqual([]);
  });
});

// Cache que demora não é cache: esperar pelo banco é exatamente o que
// esta camada existe para evitar.
describe("o limite de espera", () => {
  it("banco calado: sai da frente em 4s, sem esperar a resposta", async () => {
    vi.useFakeTimers();
    let resolver;
    rpc.mockReturnValue(new Promise((r) => (resolver = r)));

    const p = lerBuscaCompartilhada("berserk", "manga");
    await vi.advanceTimersByTimeAsync(4000);
    expect(await p).toEqual([]);

    // e a resposta atrasada não vira nada depois — a promessa já foi
    resolver({ data: [linha()], error: null });
  });

  it("respondeu antes do limite: serve", async () => {
    vi.useFakeTimers();
    rpc.mockReturnValue(
      new Promise((r) => setTimeout(() => r({ data: [linha()], error: null }), 1000))
    );

    const p = lerBuscaCompartilhada("berserk", "manga");
    await vi.advanceTimersByTimeAsync(1000);
    expect(await p).toHaveLength(1);
  });
});

describe("escrever: o que a escolha ensina", () => {
  it("grava o total, o contador e o termo", async () => {
    registrarEscolha({
      midiaId: "uuid-1",
      termo: "berserk",
      tipo: "manga",
      total: 374,
      pub: "finalizada",
    });

    expect(chamadas("registrar_total")[0][1]).toEqual({
      p_midia: "uuid-1",
      p_total: 374,
      p_pub: "finalizada",
    });
    expect(chamadas("marcar_busca")[0][1]).toEqual({ p_midia: "uuid-1" });
    expect(chamadas("registrar_busca")[0][1]).toEqual({
      p_termo: "berserk",
      p_tipo: "manga",
      p_midias: ["uuid-1"],
    });
  });

  it("sem id do catálogo não grava nada", () => {
    registrarEscolha({ midiaId: null, termo: "berserk", tipo: "manga", total: 374 });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("offline não grava nada", () => {
    offline.mockReturnValue(true);
    registrarEscolha({ midiaId: "uuid-1", termo: "berserk", tipo: "manga", total: 374 });
    expect(rpc).not.toHaveBeenCalled();
  });

  // Sem total e sem situação não há o que gravar em `midias` — mas a obra
  // FOI procurada, e isso o contador registra.
  it("nada a dizer sobre o total: só o contador e o termo", () => {
    registrarEscolha({ midiaId: "uuid-1", termo: "berserk", tipo: "manga", total: 0 });
    expect(chamadas("registrar_total")).toHaveLength(0);
    expect(chamadas("marcar_busca")).toHaveLength(1);
    expect(chamadas("registrar_busca")).toHaveLength(1);
  });

  it("total zero mas situação conhecida: manda a situação sozinha", () => {
    registrarEscolha({
      midiaId: "uuid-1",
      termo: "berserk",
      tipo: "manga",
      total: 0,
      pub: "lancamento",
    });
    expect(chamadas("registrar_total")[0][1]).toEqual({
      p_midia: "uuid-1",
      p_total: null,
      p_pub: "lancamento",
    });
  });

  // O CHECK do banco recusa termo com menos de 3 letras. Mandar assim
  // mesmo seria pedir um erro que já se sabe que vem.
  it("termo curto demais não vai para a tabela compartilhada", () => {
    registrarEscolha({ midiaId: "uuid-1", termo: "ab", tipo: "manga", total: 374 });
    expect(chamadas("registrar_busca")).toHaveLength(0);
    expect(chamadas("marcar_busca")).toHaveLength(1);
  });

  it("sem termo (nome só de pontuação, por exemplo) também não vai", () => {
    registrarEscolha({ midiaId: "uuid-1", termo: null, tipo: "manga", total: 374 });
    expect(chamadas("registrar_busca")).toHaveLength(0);
  });

  it("tipo ausente cai em mangá, como o resto do app", () => {
    registrarEscolha({ midiaId: "uuid-1", termo: "berserk", total: 374 });
    expect(chamadas("registrar_busca")[0][1].p_tipo).toBe("manga");
  });

  // O mesmo teto do CHECK em `midias.total`. Um total absurdo vindo de
  // uma fonte com dado ruim seria recusado pelo banco; recusar aqui evita
  // a viagem.
  it("total absurdo é aparado no teto", () => {
    registrarEscolha({ midiaId: "uuid-1", termo: "berserk", total: 99999999 });
    expect(chamadas("registrar_total")[0][1].p_total).toBe(99999);
  });

  it("total quebrado vira inteiro (o `~112.5` do MangaDex)", () => {
    registrarEscolha({ midiaId: "uuid-1", termo: "berserk", total: 112.5 });
    expect(chamadas("registrar_total")[0][1].p_total).toBe(112);
  });

  it("a gravação falhar não estoura na cara de ninguém", async () => {
    rpc.mockRejectedValue(new Error("sem rede"));
    expect(() =>
      registrarEscolha({ midiaId: "uuid-1", termo: "berserk", total: 374 })
    ).not.toThrow();
    // dá uma volta na fila de microtarefas: um `then` sem par de rejeição
    // viraria unhandled rejection aqui
    await Promise.resolve();
  });

  // Não é esperada de propósito: quem escolheu uma sugestão quer
  // preencher o formulário, não olhar barra de progresso.
  it("não devolve promessa — o formulário não espera por isto", () => {
    expect(registrarEscolha({ midiaId: "uuid-1", termo: "berserk", total: 374 })).toBeUndefined();
  });
});
