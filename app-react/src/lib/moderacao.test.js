import { describe, it, expect } from "vitest";
import { encontrarPalavrao, censurar } from "./moderacao";

describe("encontrarPalavrao", () => {
  it("acha um palavrão no meio da frase", () => {
    expect(encontrarPalavrao("isso é uma porra de dia")).toBe("porra");
  });

  it("ignora maiúsculas e minúsculas", () => {
    expect(encontrarPalavrao("CARALHO que dia")).toBe("caralho");
  });

  it("ignora acento — digitar errado não escapa do filtro", () => {
    expect(encontrarPalavrao("mérda total")).toBe("merda");
  });

  it("texto limpo não acha nada", () => {
    expect(encontrarPalavrao("Terminei de ler hoje, adorei o final!")).toBe(null);
  });

  it("vazio ou nulo não acha nada", () => {
    expect(encontrarPalavrao("")).toBe(null);
    expect(encontrarPalavrao(null)).toBe(null);
    expect(encontrarPalavrao(undefined)).toBe(null);
  });

  // A fronteira de palavra é o que evita marcar palavras legítimas que
  // só CONTÊM a raiz de um xingamento por dentro.
  it("não confunde palavra legítima que contém a raiz por dentro", () => {
    expect(encontrarPalavrao("vou usar o computador")).toBe(null);
    expect(encontrarPalavrao("foi uma disputa acirrada")).toBe(null);
  });

  it("pega variação/plural pela mesma raiz", () => {
    expect(encontrarPalavrao("seus arrombados")).toBe("arrombados");
    expect(encontrarPalavrao("que putaria")).toBe("putaria");
  });
});

describe("censurar", () => {
  it("mantém a primeira e a última letra", () => {
    expect(censurar("caralho")).toBe("c*****o");
  });

  it("palavra de duas letras fica toda coberta", () => {
    expect(censurar("cu")).toBe("**");
  });

  it("vazio devolve vazio", () => {
    expect(censurar("")).toBe("");
    expect(censurar(null)).toBe("");
  });
});
