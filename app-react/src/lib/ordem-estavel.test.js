import { describe, it, expect, beforeEach } from "vitest";
import { chaveDoContexto, ordemEstavel, esquecerOrdem } from "./ordem-estavel";

// O congelador da ordem da estante. O comportamento visto pelo dedo
// está em `features/estante/__tests__/ordem-nao-pula.test.jsx`; aqui
// ficam as bordas da regra, que a tela não alcança sem ficar ilegível.

const lista = (...ids) => ids.map((id) => ({ id }));
const ids = (r) => r.map((o) => o.id);
const CHAVE = chaveDoContexto({});

beforeEach(() => esquecerOrdem());

describe("o retrato da ordem", () => {
  it("a primeira leitura passa direto e vira o retrato", () => {
    expect(ids(ordemEstavel(lista("a", "b", "c"), CHAVE))).toEqual(["a", "b", "c"]);
    // A mesma lista reordenada (é o que a marcação de capítulo faz)
    // volta na ordem do retrato.
    expect(ids(ordemEstavel(lista("c", "a", "b"), CHAVE))).toEqual(["a", "b", "c"]);
  });

  it("não mexe na lista que recebe", () => {
    ordemEstavel(lista("a", "b", "c"), CHAVE);
    const entrada = lista("c", "a", "b");
    ordemEstavel(entrada, CHAVE);
    expect(ids(entrada)).toEqual(["c", "a", "b"]);
  });

  it("entrou obra: retrato novo, ordem nova", () => {
    ordemEstavel(lista("a", "b", "c"), CHAVE);
    expect(ids(ordemEstavel(lista("d", "a", "b", "c"), CHAVE))).toEqual(["d", "a", "b", "c"]);
    // e o retrato passa a ser esse
    expect(ids(ordemEstavel(lista("a", "b", "c", "d"), CHAVE))).toEqual(["d", "a", "b", "c"]);
  });

  it("saiu obra: retrato novo também", () => {
    ordemEstavel(lista("a", "b", "c"), CHAVE);
    expect(ids(ordemEstavel(lista("c", "a"), CHAVE))).toEqual(["c", "a"]);
  });

  it("contexto diferente é lista diferente", () => {
    ordemEstavel(lista("a", "b", "c"), CHAVE);
    const outra = chaveDoContexto({ aba: "lendo" });
    expect(ids(ordemEstavel(lista("c", "b", "a"), outra))).toEqual(["c", "b", "a"]);
  });

  it("esquecerOrdem devolve a ordem de verdade", () => {
    ordemEstavel(lista("a", "b", "c"), CHAVE);
    esquecerOrdem();
    expect(ids(ordemEstavel(lista("c", "a", "b"), CHAVE))).toEqual(["c", "a", "b"]);
  });
});

describe("a chave do contexto", () => {
  it("muda quando muda o que faz a lista ser outra", () => {
    const base = {
      aba: "todos",
      busca: "",
      tipo: "",
      tags: [],
      modoTag: "e",
      notaMin: 0,
      ordem: "recent",
      mostrarArquivadas: false,
    };
    const k = chaveDoContexto(base);
    expect(chaveDoContexto({ ...base, aba: "lendo" })).not.toBe(k);
    expect(chaveDoContexto({ ...base, busca: "ber" })).not.toBe(k);
    expect(chaveDoContexto({ ...base, tipo: "anime" })).not.toBe(k);
    expect(chaveDoContexto({ ...base, tags: ["acao"] })).not.toBe(k);
    expect(chaveDoContexto({ ...base, modoTag: "ou" })).not.toBe(k);
    expect(chaveDoContexto({ ...base, notaMin: 8 })).not.toBe(k);
    expect(chaveDoContexto({ ...base, ordem: "az" })).not.toBe(k);
    expect(chaveDoContexto({ ...base, mostrarArquivadas: true })).not.toBe(k);
  });

  // As tags saem de um `Set` na tela e podem chegar em qualquer ordem.
  // Sem ordenar, escolher "ação" e "drama" ou "drama" e "ação" seriam
  // dois contextos, e a ordem se recalcularia à toa.
  it("as mesmas tags em ordem diferente são o mesmo contexto", () => {
    expect(chaveDoContexto({ tags: ["a", "b"] })).toBe(chaveDoContexto({ tags: ["b", "a"] }));
  });
});
