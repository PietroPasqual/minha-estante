import { describe, it, expect } from "vitest";
import { capituloDoSpoiler, cobrirSpoiler, progressoNoClube } from "./clube";

describe("a marca de spoiler do clube", () => {
  it.each([
    ["[cap. 45] que final!", 45],
    ["[Cap 45] x", 45],
    ["[ep. 3] x", 3],
    ["[pág. 120] x", 120],
    ["[45] x", 45],
    ["  [capítulo 12] x", 12],
    ["sem marca [cap. 4]", null],
    ["oi", null],
  ])("%s → %s", (texto, n) => expect(capituloDoSpoiler(texto)).toBe(n));

  it("cobre para quem está antes, e mostra para quem já chegou", () => {
    expect(cobrirSpoiler("[cap. 45] x", 30)).toBe(true);
    expect(cobrirSpoiler("[cap. 45] x", 45)).toBe(false);
    expect(cobrirSpoiler("[cap. 45] x", undefined), "sem a obra, cobre").toBe(true);
    expect(cobrirSpoiler("oi", 0)).toBe(false);
  });
});

describe("progressoNoClube", () => {
  it("acha a obra do clube na estante de cada membro pelo nome e tipo", () => {
    const linhas = progressoNoClube(
      { nome: "Berserk", tipo: "manga" },
      {
        a: [{ id: "1", name: "berserk", tipo: "manga", chapter: 120 }],
        b: [{ id: "2", name: "Vagabond", tipo: "manga", chapter: 3 }],
      },
      ["a", "b", "c"]
    );
    expect(linhas[0].obra.chapter).toBe(120);
    expect(linhas[1].obra, "b não tem a obra").toBeNull();
    expect(linhas[2].obra, "a estante de c não veio").toBeNull();
  });
});
