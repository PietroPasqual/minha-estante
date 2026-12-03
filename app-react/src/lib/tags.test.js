import { describe, it, expect } from "vitest";
import {
  chaveTag,
  mesmaTag,
  temTag,
  semRepetir,
  alternarTagNaLista,
  agruparTags,
  grafiaDaEstante,
  tagsParaGravar,
} from "./tags";

describe("a mesma tag, em qualquer grafia", () => {
  it("maiúscula e espaço nas pontas não separam", () => {
    expect(mesmaTag("Drama", "drama")).toBe(true);
    expect(mesmaTag(" DRAMA ", "drama")).toBe(true);
    expect(chaveTag(null)).toBe("");
  });

  // O filtro compara assim (lib/filtros.js). Juntar na lista o que ele
  // separa faria o chip dizer uma coisa e a estante mostrar outra.
  it("acento continua separando", () => {
    expect(mesmaTag("ação", "acao")).toBe(false);
  });

  it("procurar na lista e tirar repetida pegam qualquer grafia", () => {
    expect(temTag(["Drama", "seinen"], "DRAMA")).toBe(true);
    expect(temTag(null, "drama")).toBe(false);
    expect(semRepetir(["Drama", "seinen", "drama", " ", "SEINEN"])).toEqual(["Drama", "seinen"]);
    expect(semRepetir(undefined)).toEqual([]);
  });

  it("ligar e desligar o filtro pega qualquer grafia", () => {
    expect(alternarTagNaLista([], "Drama")).toEqual(["Drama"]);
    expect(alternarTagNaLista(["Drama"], "drama")).toEqual([]);
    expect(alternarTagNaLista(["seinen"], "drama")).toEqual(["seinen", "drama"]);
  });
});

describe("a lista de filtros tem uma entrada por tag", () => {
  it("junta as grafias, conta OBRAS e usa a grafia da maioria", () => {
    // a terceira obra tem a tag duas vezes: conta uma
    const grupos = agruparTags([["Drama"], ["drama"], ["drama", "DRAMA"], ["seinen"]]);
    expect(grupos).toEqual([
      { tag: "drama", n: 3 },
      { tag: "seinen", n: 1 },
    ]);
  });

  it("no empate, a grafia não troca com a ordem das obras", () => {
    const ida = agruparTags([["Drama"], ["drama"]]);
    const volta = agruparTags([["drama"], ["Drama"]]);
    expect(ida[0].tag).toBe(volta[0].tag);
  });

  it("obra sem tag não atrapalha", () => {
    expect(agruparTags([null, undefined, []])).toEqual([]);
  });
});

describe("a tag nova entra na grafia que a estante já usa", () => {
  const estante = [
    { tags: ["Drama"] },
    { tags: ["Drama", "seinen"] },
    { tags: ["drama"] },
    null,
    { tags: null },
  ];
  const grafia = grafiaDaEstante(estante);

  it("a que a estante tem sai como ela escreve; a nova, como veio", () => {
    expect(grafia("drama")).toBe("Drama");
    expect(grafia("SEINEN")).toBe("seinen");
    expect(grafia("Isekai")).toBe("Isekai");
    expect(grafiaDaEstante(null)("Drama")).toBe("Drama");
  });

  // As conquistas contam a grafia crua, e conquista aberta não fecha:
  // o que já estava gravado na obra fica como estava.
  it("o que a obra já tinha não é reescrito", () => {
    expect(tagsParaGravar(["drama"], ["drama", "SEINEN"], grafia)).toEqual(["drama", "seinen"]);
    expect(tagsParaGravar(["Drama", "drama"], ["Drama", "drama"], grafia)).toEqual([
      "Drama",
      "drama",
    ]);
  });

  it("tag nova que a obra já tem em outra grafia não entra de novo", () => {
    expect(tagsParaGravar(["drama"], ["DRAMA", "drama"], grafia)).toEqual(["drama"]);
    expect(tagsParaGravar([], ["Romance", "romance", "ROMANCE"], grafia)).toEqual(["Romance"]);
  });
});
