import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("../lib/supabase", () => ({ sb: { functions: { invoke: async () => ({ error: 1 }) } } }));

// As chamadas do MangaDex passam pelo proxy (codetabs/allorigins/corsproxy);
// as do AniList vão direto para graphql.anilist.co. Roteamos pela URL em
// vez de uma fila única, porque buscarCapitulos consulta as duas fontes
// ao mesmo tempo — a ordem das chamadas não é previsível.
let filaManga = [];
let filaAniList = [];
let corpos = [];        // o body de cada chamada ao AniList, para conferir a query
global.fetch = vi.fn(async (url, opcoes) => {
  if (typeof url === "string" && url.includes("anilist.co")) {
    corpos.push(JSON.parse(opcoes.body));
    const r = filaAniList.shift();
    return { ok: true, json: async () => r };
  }
  const r = filaManga.shift();
  return { ok: true, text: async () => JSON.stringify(r) };
});

const chamouMangaDex = () =>
  global.fetch.mock.calls.some(([u]) => typeof u === "string" && u.includes("mangadex"));

import { buscarViaMangaDex, buscarCapitulos, buscarSugestoes, fonteDe } from "./capitulosService";

// Obras em lançamento não têm "lastChapter" preenchido. Escolher a obra
// por esse campo (em vez da relevância que a própria API já ordena)
// fazia o app pegar uma obra ERRADA quando a certa ainda estava saindo.
describe("busca de capítulos em obras ainda lançando", () => {
  beforeEach(() => { filaManga = []; filaAniList = []; });

  it("escolhe a obra mais relevante, mesmo sem lastChapter", async () => {
    filaManga.push({
      data: [
        { id: "certa", attributes: { title: { en: "Ragnarok" }, lastChapter: null, status: "ongoing" }, relationships: [] },
        { id: "errada", attributes: { title: { en: "Outra Coisa" }, lastChapter: "50", status: "completed" }, relationships: [] },
      ],
    });
    filaManga.push({ data: [] });   // feed vazio nesse teste
    const r = await buscarViaMangaDex("Ragnarok");
    expect(r.titulo).toBe("Ragnarok");
  });

  it("obra finalizada continua pegando o total certo", async () => {
    filaManga.push({
      data: [{ id: "x", attributes: { title: { en: "Completa" }, lastChapter: "120", status: "completed" }, relationships: [] }],
    });
    const r = await buscarViaMangaDex("Completa");
    expect(r.total).toBe(120);
    expect(r.aprox).toBe(false);
  });

  it("obra em lançamento busca o total pelo feed (aproximado)", async () => {
    filaManga.push({
      data: [{ id: "y", attributes: { title: { en: "Lançando" }, lastChapter: null, status: "ongoing" }, relationships: [] }],
    });
    filaManga.push({ data: [{ attributes: { chapter: "87" } }] });
    const r = await buscarViaMangaDex("Lançando");
    expect(r.titulo).toBe("Lançando");
    expect(r.total).toBe(87);
    expect(r.aprox).toBe(true);
  });

  it("sem nenhum resultado, devolve null", async () => {
    filaManga.push({ data: [] });
    expect(await buscarViaMangaDex("Não existe")).toBeNull();
  });

  it("obra em hiato usa o texto certo", async () => {
    filaManga.push({
      data: [{ id: "z", attributes: { title: { en: "Pausada" }, lastChapter: null, status: "hiatus" }, relationships: [] }],
    });
    filaManga.push({ data: [] });
    const r = await buscarViaMangaDex("Pausada");
    expect(r.pub).toBe("pausada");
    expect(r.estadoTxt).toBe("em hiato");
  });
});

// buscarCapitulos cruza MangaDex e AniList: só confia na contagem quando
// o título achado bate com o que foi buscado, e só preenche sozinho
// quando as fontes concordam — caso contrário devolve null/"incerto"
// para o formulário deixar em branco em vez de arriscar um número errado.
const mdManga = (titulo, lastChapter) => ({
  data: [{ id: "m1", attributes: { title: { en: titulo }, lastChapter: String(lastChapter), status: "completed" }, relationships: [] }],
});
const alManga = (titulo, chapters) => ({
  data: { Media: { title: { english: titulo, romaji: titulo }, chapters, status: "FINISHED", coverImage: null } },
});

describe("buscarCapitulos: cruza MangaDex e AniList", () => {
  beforeEach(() => { filaManga = []; filaAniList = []; });

  it("as duas fontes concordam: preenche com confiança", async () => {
    filaManga.push(mdManga("Solo Leveling", 179));
    filaAniList.push(alManga("Solo Leveling", 179));
    const r = await buscarCapitulos("Solo Leveling");
    expect(r.total).toBe(179);
    expect(r.incerto).toBeFalsy();
  });

  it("as fontes discordam: devolve incerto, sem preencher um total sozinho", async () => {
    filaManga.push(mdManga("One Piece", 1050));
    filaAniList.push(alManga("One Piece", 1120));
    const r = await buscarCapitulos("One Piece");
    expect(r.incerto).toBe(true);
    expect(r.total).toBe(0);
    expect(r.opcoes.sort()).toEqual([1050, 1120]);
  });

  it("só uma fonte acha o título certo: usa só essa", async () => {
    filaManga.push(mdManga("Vinland Saga", 210));
    filaAniList.push(alManga("Um Anime Bem Diferente", 12));
    const r = await buscarCapitulos("Vinland Saga");
    expect(r.total).toBe(210);
  });

  it("nenhuma fonte confirma o título: devolve null (fica em branco)", async () => {
    filaManga.push(mdManga("Algo Parecido Mas Não É", 300));
    filaAniList.push(alManga("Outra Coisa Completamente Diferente", 5));
    const r = await buscarCapitulos("Nome Buscado");
    expect(r).toBeNull();
  });
});

// A busca era toda de mangá, para os seis tipos. Procurar um ANIME
// devolvia a contagem de CAPÍTULOS do mangá dele e gravava esse número
// como total de episódios: "Attack on Titan" virava 139 episódios em vez
// de 87. Cada tipo agora diz onde procurar e qual campo é o total dele.
const alMedia = (titulo, campos) => ({
  data: { Media: { title: { english: titulo, romaji: titulo }, status: "FINISHED", coverImage: null, ...campos } },
});
const alPagina = (itens) => ({
  data: { Page: { media: itens.map((i, n) => ({
    id: n + 1, title: { english: i.titulo, romaji: i.titulo }, status: "RELEASING",
    coverImage: { large: "capa.jpg" }, startDate: { year: 2013 }, ...i,
  })) } },
});

describe("busca por tipo de obra", () => {
  beforeEach(() => { filaManga = []; filaAniList = []; corpos = []; global.fetch.mockClear(); });

  it("anime usa episodes, não a contagem de capítulos do mangá", async () => {
    filaAniList.push(alMedia("Attack on Titan", { episodes: 87, chapters: 139 }));
    const r = await buscarCapitulos("Attack on Titan", "anime");
    expect(r.total).toBe(87);
  });

  it("mangá continua usando chapters", async () => {
    filaManga.push(mdManga("Attack on Titan", 139));
    filaAniList.push(alMedia("Attack on Titan", { episodes: 87, chapters: 139 }));
    const r = await buscarCapitulos("Attack on Titan", "manga");
    expect(r.total).toBe(139);
  });

  it("filme usa a duração em minutos, porque é o que a coluna guarda", async () => {
    filaAniList.push(alMedia("Your Name", { episodes: 1, duration: 106 }));
    const r = await buscarCapitulos("Your Name", "filme");
    expect(r.total).toBe(106);
  });

  it("fora do mangá não chama o MangaDex, que só tem mangá", async () => {
    filaAniList.push(alMedia("Frieren", { episodes: 28 }));
    await buscarCapitulos("Frieren", "anime");
    expect(chamouMangaDex()).toBe(false);
    expect(corpos[0].variables.t).toBe("ANIME");
  });

  it("sem segunda fonte para cruzar, o título ainda precisa bater", async () => {
    filaAniList.push(alMedia("Um Anime Totalmente Outro", { episodes: 12 }));
    expect(await buscarCapitulos("Nome Buscado", "anime")).toBeNull();
  });

  it("temporada anunciada e ainda não exibida conta como lançamento", async () => {
    filaAniList.push(alMedia("Vinland Saga", { episodes: 24, status: "NOT_YET_RELEASED" }));
    const r = await buscarCapitulos("Vinland Saga", "anime");
    expect(r.pub).toBe("lancamento");     // pub_status só aceita três valores
    expect(r.estadoTxt).toBe("no ar");
  });

  it("tipo desconhecido cai em mangá, como o resto do app", async () => {
    expect(fonteDe("coisa-nova")).toEqual(fonteDe("manga"));
  });

  it("a rede caindo devolve null em vez de estourar no formulário", async () => {
    global.fetch.mockRejectedValueOnce(new Error("sem rede"));
    expect(await buscarCapitulos("Frieren", "anime")).toBeNull();
  });
});

describe("sugestões enquanto digita", () => {
  beforeEach(() => { filaManga = []; filaAniList = []; corpos = []; global.fetch.mockClear(); });

  it("anime busca no AniList, com o total em episódios", async () => {
    filaAniList.push(alPagina([{ titulo: "Frieren", episodes: 28, chapters: 139 }]));
    const r = await buscarSugestoes("Frieren", "anime");
    expect(chamouMangaDex()).toBe(false);
    expect(r[0]).toMatchObject({ titulo: "Frieren", total: 28, pub: "lancamento", ano: 2013 });
  });

  it("mangá continua no MangaDex", async () => {
    filaManga.push({ data: [{ id: "m", attributes: { title: { en: "Berserk" }, lastChapter: "374", status: "hiatus", year: 1989 }, relationships: [] }] });
    const r = await buscarSugestoes("Berserk", "manga");
    expect(chamouMangaDex()).toBe(true);
    expect(r[0]).toMatchObject({ titulo: "Berserk", total: 374, pub: "pausada" });
  });

  it("nome curto demais não vai à rede, em nenhum tipo", async () => {
    expect(await buscarSugestoes("ab", "anime")).toEqual([]);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("AniList fora do ar devolve lista vazia, não erro", async () => {
    global.fetch.mockRejectedValueOnce(new Error("caiu"));
    expect(await buscarSugestoes("Frieren", "anime")).toEqual([]);
  });
});
