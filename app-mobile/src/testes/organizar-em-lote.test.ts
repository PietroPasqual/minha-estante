import {
  avisoDaPasta,
  avisoDaTag,
  nomesDasPastas,
  pastaDoLote,
  somarTag,
  tagDoLote,
} from "@/nucleo/organizarEmLote";

describe("pastaDoLote", () => {
  it("apara; vazio tira da pasta; acima de 200 é recusado", () => {
    expect(pastaDoLote("  Fate  ")).toEqual({ pasta: "Fate" });
    expect(pastaDoLote("   ")).toEqual({ pasta: null });
    expect(pastaDoLote("x".repeat(201))).toMatchObject({ recusa: expect.stringContaining("200") });
  });
});

describe("tagDoLote", () => {
  it("tira o #, passa a minúscula e usa a grafia que a estante já tem", () => {
    expect(tagDoLote(" #Drama ", [])).toEqual({ tag: "drama" });
    expect(tagDoLote("acao", [{ tags: ["Ação"] }])).toEqual({ tag: "Ação" });
  });
  it("recusa vazia, de sistema, com vírgula e longa", () => {
    expect(tagDoLote("  #  ", [])).toMatchObject({ recusa: "Digite a tag." });
    expect(tagDoLote("_arquivada", [])).toMatchObject({
      recusa: expect.stringContaining("sistema"),
    });
    expect(tagDoLote("a, b", [])).toMatchObject({ recusa: expect.stringContaining("vírgula") });
    expect(tagDoLote("x".repeat(61), [])).toMatchObject({ recusa: expect.stringContaining("60") });
  });
});

describe("somarTag", () => {
  it("soma, reconhece a repetida e a cheia", () => {
    expect(somarTag(["a"], "b")).toEqual({ tags: ["a", "b"] });
    expect(somarTag(["Ação"], "acao")).toEqual({ ja: true });
    expect(
      somarTag(
        Array.from({ length: 30 }, (_, i) => `t${i}`),
        "nova"
      )
    ).toEqual({ cheia: true });
  });
});

describe("nomesDasPastas", () => {
  it("sem repetir, em ordem, e sem as arquivadas", () => {
    expect(
      nomesDasPastas([
        { serie: "Fate", tags: [] },
        { serie: "Berserk ", tags: [] },
        { serie: "Fate", tags: [] },
        { serie: "Velha", tags: ["_arquivada"] },
        { serie: null, tags: [] },
      ])
    ).toEqual(["Berserk", "Fate"]);
  });
});

describe("os avisos", () => {
  it("pasta", () => {
    expect(avisoDaPasta({ mudadas: 3, pasta: "Fate" })).toBe("3 obras na pasta “Fate”.");
    expect(avisoDaPasta({ mudadas: 1, pasta: null })).toBe("1 obra fora de pasta.");
    expect(avisoDaPasta({ mudadas: 0, pasta: "Fate" })).toBe("Todas já estavam em “Fate”.");
  });
  it("tag", () => {
    expect(avisoDaTag({ etiquetadas: 2, jaTinham: 1, cheias: 0, tag: "x" })).toBe("#x em 2 obras.");
    expect(avisoDaTag({ etiquetadas: 0, jaTinham: 2, cheias: 0, tag: "x" })).toBe(
      "Todas já tinham #x."
    );
    expect(avisoDaTag({ etiquetadas: 1, jaTinham: 0, cheias: 2, tag: "x" })).toBe(
      "#x em 1 obra. 2 já têm 30 tags e ficaram de fora."
    );
    expect(avisoDaTag({ etiquetadas: 0, jaTinham: 0, cheias: 1, tag: "x" })).toBe(
      "Nenhuma recebeu #x: 1 já tem 30 tags e ficou de fora."
    );
  });
});
