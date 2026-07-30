import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("../lib/supabase", () => ({ sb: { functions: { invoke: async () => ({ error: 1 }) } } }));

let respostas = [];
global.fetch = vi.fn(async () => {
  const r = respostas.shift();
  return { ok: true, text: async () => JSON.stringify(r) };
});

import { buscarViaMangaDex } from "./capitulosService";

// Obras em lançamento não têm "lastChapter" preenchido. Escolher a obra
// por esse campo (em vez da relevância que a própria API já ordena)
// fazia o app pegar uma obra ERRADA quando a certa ainda estava saindo.
describe("busca de capítulos em obras ainda lançando", () => {
  beforeEach(() => { respostas = []; });

  it("escolhe a obra mais relevante, mesmo sem lastChapter", async () => {
    respostas.push({
      data: [
        { id: "certa", attributes: { title: { en: "Ragnarok" }, lastChapter: null, status: "ongoing" }, relationships: [] },
        { id: "errada", attributes: { title: { en: "Outra Coisa" }, lastChapter: "50", status: "completed" }, relationships: [] },
      ],
    });
    respostas.push({ data: [] });   // feed vazio nesse teste
    const r = await buscarViaMangaDex("Ragnarok");
    expect(r.titulo).toBe("Ragnarok");
  });

  it("obra finalizada continua pegando o total certo", async () => {
    respostas.push({
      data: [{ id: "x", attributes: { title: { en: "Completa" }, lastChapter: "120", status: "completed" }, relationships: [] }],
    });
    const r = await buscarViaMangaDex("Completa");
    expect(r.total).toBe(120);
    expect(r.aprox).toBe(false);
  });

  it("obra em lançamento busca o total pelo feed (aproximado)", async () => {
    respostas.push({
      data: [{ id: "y", attributes: { title: { en: "Lançando" }, lastChapter: null, status: "ongoing" }, relationships: [] }],
    });
    respostas.push({ data: [{ attributes: { chapter: "87" } }] });
    const r = await buscarViaMangaDex("Lançando");
    expect(r.titulo).toBe("Lançando");
    expect(r.total).toBe(87);
    expect(r.aprox).toBe(true);
  });

  it("sem nenhum resultado, devolve null", async () => {
    respostas.push({ data: [] });
    expect(await buscarViaMangaDex("Não existe")).toBeNull();
  });

  it("obra em hiato usa o texto certo", async () => {
    respostas.push({
      data: [{ id: "z", attributes: { title: { en: "Pausada" }, lastChapter: null, status: "hiatus" }, relationships: [] }],
    });
    respostas.push({ data: [] });
    const r = await buscarViaMangaDex("Pausada");
    expect(r.pub).toBe("pausada");
    expect(r.estadoTxt).toBe("em hiato");
  });
});
