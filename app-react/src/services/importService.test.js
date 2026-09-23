import { describe, it, expect, vi, beforeEach } from "vitest";

const { criarObra } = vi.hoisted(() => ({ criarObra: vi.fn() }));
vi.mock("./estanteService", () => ({ criarObra: (...a) => criarObra(...a) }));

const { lerBuscaCompartilhada } = vi.hoisted(() => ({ lerBuscaCompartilhada: vi.fn() }));
vi.mock("./buscaCompartilhadaService", () => ({
  lerBuscaCompartilhada: (...a) => lerBuscaCompartilhada(...a),
}));

const { lerLista, lerArquivo, lerTrakt } = vi.hoisted(() => ({
  lerLista: vi.fn(),
  lerArquivo: vi.fn(),
  lerTrakt: vi.fn(),
}));
vi.mock("./importers/anilist", () => ({ lerLista: (...a) => lerLista(...a) }));
vi.mock("./importers/mal", () => ({ lerArquivo: (...a) => lerArquivo(...a) }));
vi.mock("./importers/trakt", () => ({ lerLista: (...a) => lerTrakt(...a) }));

// O feed é mockado para que o teste possa AFIRMAR que ele não é tocado.
// Sem isto, "não publica evento" seria uma frase no comentário.
const { eventoDeCriacao } = vi.hoisted(() => ({ eventoDeCriacao: vi.fn(() => []) }));
vi.mock("../lib/feed", () => ({ eventoDeCriacao: (...a) => eventoDeCriacao(...a) }));

import { importarObras, lerFonte } from "./importService";

const item = (extra = {}) => ({
  entrada: { titulo: "Berserk", ...(extra.entrada || {}) },
  obra: {
    name: "Berserk",
    tipo: "manga",
    chapter: 100,
    status: "lendo",
    last_chapter: 374,
    tags: [],
    cover_url: "capa.jpg",
    ...(extra.obra || {}),
  },
});

const varios = (n) =>
  Array.from({ length: n }, (_, i) => item({ obra: { name: `Obra ${i}` }, entrada: {} }));

beforeEach(() => {
  criarObra.mockReset();
  criarObra.mockImplementation(async (o) => ({ id: `id-${o.name}`, ...o }));
  lerBuscaCompartilhada.mockReset();
  lerBuscaCompartilhada.mockResolvedValue([]);
  eventoDeCriacao.mockClear();
  lerLista.mockReset();
  lerArquivo.mockReset();
});

describe("a porta das fontes", () => {
  it("anilist vai pelo @", async () => {
    lerLista.mockResolvedValue([{ titulo: "Berserk" }]);
    expect(await lerFonte("anilist", "fulano")).toHaveLength(1);
    expect(lerLista).toHaveBeenCalledWith("fulano");
  });

  it("mal vai pelo arquivo", async () => {
    lerArquivo.mockResolvedValue([{ titulo: "Berserk" }]);
    const f = { nome: "lista.xml" };
    expect(await lerFonte("mal", f)).toHaveLength(1);
    expect(lerArquivo).toHaveBeenCalledWith(f);
  });

  it("trakt vai pelo @, como o anilist", async () => {
    lerTrakt.mockResolvedValue([{ titulo: "Breaking Bad" }]);
    expect(await lerFonte("trakt", "fulano")).toHaveLength(1);
    expect(lerTrakt).toHaveBeenCalledWith("fulano");
  });

  it("fonte que não existe vira erro, não silêncio", async () => {
    await expect(lerFonte("kitsu", "x")).rejects.toThrow(/desconhecida/);
  });
});

describe("a gravação", () => {
  it("cria cada obra com o dono junto", async () => {
    const r = await importarObras([item()], "u1");
    expect(r.criadas).toHaveLength(1);
    expect(criarObra.mock.calls[0][0]).toMatchObject({ name: "Berserk", user_id: "u1" });
  });

  // Importar trezentas obras pelo caminho normal despejaria trezentas
  // linhas no feed de todos os amigos de uma vez — o oposto de um feed.
  it("NÃO publica evento nenhum no feed", async () => {
    await importarObras(varios(5), "u1");
    expect(eventoDeCriacao).not.toHaveBeenCalled();
  });

  // Nome gigante, caractere estranho, coluna que falta: uma obra recusada
  // pelo banco não pode levar as outras 299 junto.
  it("uma que falha não derruba as outras", async () => {
    criarObra.mockImplementation(async (o) => {
      if (o.name === "Obra 2") throw new Error("recusada");
      return { id: o.name, ...o };
    });
    const r = await importarObras(varios(5), "u1");
    expect(r.criadas).toHaveLength(4);
    expect(r.falhas).toBe(1);
  });

  it("lista vazia não quebra e não inventa gravação", async () => {
    expect(await importarObras([], "u1")).toEqual({ criadas: [], falhas: 0 });
    expect(await importarObras(null, "u1")).toEqual({ criadas: [], falhas: 0 });
    expect(criarObra).not.toHaveBeenCalled();
  });

  it("item sem obra pronta é ignorado", async () => {
    await importarObras([{ entrada: {} }, item()], "u1");
    expect(criarObra).toHaveBeenCalledTimes(1);
  });

  it("grava a lista inteira, mesmo maior que um bloco", async () => {
    const r = await importarObras(varios(25), "u1");
    expect(criarObra).toHaveBeenCalledTimes(25);
    expect(r.criadas).toHaveLength(25);
  });

  // Trezentas de uma vez derrubam o banco; uma de cada vez deixa a
  // importação lentíssima.
  it("não dispara tudo de uma vez", async () => {
    let vivas = 0;
    let pico = 0;
    criarObra.mockImplementation(async (o) => {
      vivas++;
      pico = Math.max(pico, vivas);
      await new Promise((r) => setTimeout(r, 0));
      vivas--;
      return { id: o.name, ...o };
    });

    await importarObras(varios(25), "u1");
    expect(pico).toBeLessThanOrEqual(10);
  });
});

describe("o progresso", () => {
  it("anda por bloco, e termina no total", async () => {
    const andou = [];
    await importarObras(varios(25), "u1", (p) => andou.push(p));
    expect(andou.map((p) => p.feitas)).toEqual([10, 20, 25]);
    expect(andou.every((p) => p.total === 25)).toBe(true);
  });

  // A barra que anda só quando ACERTA trava na cara de quem tem obra com
  // problema, e parece que o app morreu.
  it("conta o que foi tentado, não o que deu certo", async () => {
    criarObra.mockRejectedValue(new Error("tudo falha"));
    const andou = [];
    const r = await importarObras(varios(10), "u1", (p) => andou.push(p));
    expect(r.falhas).toBe(10);
    expect(andou[0].feitas).toBe(10);
  });

  it("sem callback também funciona", async () => {
    await expect(importarObras(varios(3), "u1")).resolves.toBeTruthy();
  });
});

// O AniList entrega capa e total na resposta da lista. O export do MAL
// não tem capa nenhuma, e deixa o total em 0 para série no ar.
describe("o que o catálogo compartilhado completa", () => {
  const semCapa = (extra = {}) =>
    item({ obra: { cover_url: undefined, last_chapter: null, ...extra } });

  const catalogo = (linha) => lerBuscaCompartilhada.mockResolvedValue([linha]);

  it("preenche a capa que faltava", async () => {
    catalogo({ titulo: "Berserk", total: 374, capa_url: "do-catalogo.jpg" });
    await importarObras([semCapa()], "u1");
    expect(criarObra.mock.calls[0][0].cover_url).toBe("do-catalogo.jpg");
  });

  // O cache é escrito por qualquer conta: uma escolha adulterada não
  // pode pôr a capa de OUTRA obra na estante de quem importou.
  it("linha do catálogo de outra obra não completa nada", async () => {
    catalogo({ titulo: "Uma Obra Diferente", total: 99999, capa_url: "de-outra-obra.jpg" });
    await importarObras([semCapa()], "u1");
    expect(criarObra.mock.calls[0][0].cover_url).toBeUndefined();
    expect(criarObra.mock.calls[0][0].last_chapter).toBe(null);
  });

  it("preenche o total que faltava", async () => {
    catalogo({ titulo: "Berserk", total: 374, capa_url: null });
    await importarObras([semCapa()], "u1");
    expect(criarObra.mock.calls[0][0].last_chapter).toBe(374);
  });

  // O que a fonte disse vale mais que o catálogo: ela é a lista da
  // PESSOA, ele é o que passou por ali.
  it("não passa por cima do que a fonte já tinha dito", async () => {
    catalogo({ titulo: "Berserk", total: 999, capa_url: "outra.jpg" });
    await importarObras([item()], "u1");
    expect(criarObra.mock.calls[0][0].cover_url).toBe("capa.jpg");
    expect(criarObra.mock.calls[0][0].last_chapter).toBe(374);
    expect(lerBuscaCompartilhada).not.toHaveBeenCalled();
  });

  // Preencher o total de quem terminou no 1090 com o 1122 do catálogo
  // deixaria a obra "finalizada faltando 32" — contradição que nem a
  // trava de status pega.
  it("obra finalizada não ganha total do catálogo", async () => {
    catalogo({ titulo: "One Piece", total: 1122, capa_url: null });
    await importarObras([semCapa({ status: "finalizado", chapter: 1090 })], "u1");
    expect(criarObra.mock.calls[0][0].last_chapter).toBe(null);
  });

  it("total menor que o progresso não rebaixa a obra", async () => {
    catalogo({ titulo: "Berserk", total: 76, capa_url: null });
    await importarObras([semCapa({ chapter: 112 })], "u1");
    expect(criarObra.mock.calls[0][0].last_chapter).toBe(null);
  });

  // A regra do arquivo: nada aqui pode impedir a obra de entrar. Capa é
  // enfeite.
  it("catálogo mudo, ou fora do ar, não impede a importação", async () => {
    lerBuscaCompartilhada.mockResolvedValue([]);
    expect((await importarObras([semCapa()], "u1")).criadas).toHaveLength(1);

    lerBuscaCompartilhada.mockRejectedValue(new Error("caiu"));
    expect((await importarObras([semCapa()], "u1")).falhas).toBe(1);
  });

  it("obra sem título não vira consulta ao catálogo", async () => {
    await importarObras([{ entrada: { titulo: "" }, obra: semCapa().obra }], "u1");
    expect(lerBuscaCompartilhada).not.toHaveBeenCalled();
  });

  // Nunca a API externa: trezentas obras seriam trezentas requisições
  // numa fonte com limite, para preencher enfeite.
  it("pergunta ao catálogo com o termo normalizado e o tipo da obra", async () => {
    catalogo({ titulo: "Berserk", total: 374, capa_url: "c.jpg" });
    await importarObras([{ entrada: { titulo: "  Berserk!  " }, obra: semCapa().obra }], "u1");
    expect(lerBuscaCompartilhada).toHaveBeenCalledWith("berserk", "manga");
  });
});
