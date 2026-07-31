import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("../lib/supabase", () => ({ sb: { functions: { invoke: async () => ({ error: 1 }) } } }));

// As chamadas do MangaDex passam pelo proxy (codetabs/allorigins/corsproxy);
// as do AniList vão direto para graphql.anilist.co. Roteamos pela URL em
// vez de uma fila única, porque buscarCapitulos consulta as duas fontes
// ao mesmo tempo — a ordem das chamadas não é previsível.
let filaManga = [];
let filaAniList = [];
global.fetch = vi.fn(async (url) => {
  if (typeof url === "string" && url.includes("anilist.co")) {
    const r = filaAniList.shift();
    return { ok: true, json: async () => r };
  }
  const r = filaManga.shift();
  return { ok: true, text: async () => JSON.stringify(r) };
});

import { buscarViaMangaDex, buscarCapitulos } from "./capitulosService";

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
