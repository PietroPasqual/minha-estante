import { describe, it, expect } from "vitest";
import { chaveDeBusca, valeCachear, venceu, podar, VALIDADE, MINIMO, MAXIMO } from "./buscaCache";

describe("a chave da busca", () => {
  it("normaliza o termo: a mesma pergunta cai na mesma entrada", () => {
    const a = chaveDeBusca("Solo Leveling", "manga", 5);
    expect(chaveDeBusca("solo leveling", "manga", 5)).toBe(a);
    expect(chaveDeBusca("  Solo  Leveling!  ", "manga", 5)).toBe(a);
    expect(chaveDeBusca("SOLO LEVELING", "manga", 5)).toBe(a);
  });

  it("acento não separa entradas", () => {
    expect(chaveDeBusca("Ataque dos Titãs")).toBe(chaveDeBusca("ataque dos titas"));
  });

  // Foi assim que o app um dia gravou contagem de capítulo de mangá como
  // total de episódios: o mesmo nome, fontes diferentes.
  it("o tipo separa: mangá e anime são perguntas diferentes", () => {
    expect(chaveDeBusca("Berserk", "manga")).not.toBe(chaveDeBusca("Berserk", "anime"));
  });

  // Devolver as 5 guardadas para quem pediu 20 é entregar menos do que o
  // chamador pediu, em silêncio.
  it("o limite separa", () => {
    expect(chaveDeBusca("Berserk", "manga", 5)).not.toBe(chaveDeBusca("Berserk", "manga", 20));
  });

  it("tipo ausente cai em mangá, como o resto do app", () => {
    expect(chaveDeBusca("Berserk")).toBe(chaveDeBusca("Berserk", "manga", 5));
  });

  it("termo que normaliza para nada não vira chave", () => {
    expect(chaveDeBusca("")).toBe(null);
    expect(chaveDeBusca("   ")).toBe(null);
    expect(chaveDeBusca("!!!")).toBe(null);
    expect(chaveDeBusca(null)).toBe(null);
  });
});

describe("vale guardar?", () => {
  it("menos de três letras, não", () => {
    expect(valeCachear("so")).toBe(false);
    expect(valeCachear("s")).toBe(false);
    expect(valeCachear("")).toBe(false);
    expect(valeCachear(null)).toBe(false);
  });

  it("três ou mais, sim", () => {
    expect(valeCachear("sol")).toBe(true);
    expect(valeCachear("solo leveling")).toBe(true);
  });

  it("espaço não conta como letra", () => {
    expect(valeCachear("  a  ")).toBe(false);
  });

  it("é o mesmo mínimo do buscarSugestoes", () => {
    expect(MINIMO).toBe(3);
  });
});

describe("quando vence", () => {
  const agora = 1_000_000_000_000;

  it("dentro da validade, vale", () => {
    expect(venceu({ em: agora - 3600_000 }, agora)).toBe(false);
  });

  it("passou de 24h, venceu", () => {
    expect(venceu({ em: agora - VALIDADE - 1 }, agora)).toBe(true);
  });

  it("exatamente na borda ainda vale", () => {
    expect(venceu({ em: agora - VALIDADE }, agora)).toBe(false);
  });

  // Tratar o desconhecido como VELHO faz a busca acontecer de novo, que
  // é o pior caso aceitável. O contrário serviria um dado para sempre.
  it("entrada sem carimbo, ou estranha, conta como vencida", () => {
    expect(venceu({}, agora)).toBe(true);
    expect(venceu({ em: 0 }, agora)).toBe(true);
    expect(venceu({ em: "ontem" }, agora)).toBe(true);
    expect(venceu(null, agora)).toBe(true);
    expect(venceu("texto", agora)).toBe(true);
  });

  // O relógio do aparelho volta de verdade: fuso, correção automática,
  // virada de ano errada. Sem isto a entrada valeria 24h a partir de uma
  // data que ainda não chegou.
  it("carimbo no futuro vence", () => {
    expect(venceu({ em: agora + 60_000 }, agora)).toBe(true);
  });

  it("aceita uma validade diferente", () => {
    expect(venceu({ em: agora - 5000 }, agora, 1000)).toBe(true);
    expect(venceu({ em: agora - 500 }, agora, 1000)).toBe(false);
  });
});

describe("podar quando encher", () => {
  const entradas = (n, base = 0) =>
    Object.fromEntries(Array.from({ length: n }, (_, i) => [`k${i}`, { em: base + i }]));

  it("abaixo do teto não poda nada", () => {
    expect(podar(entradas(3), 5)).toEqual([]);
    expect(podar(entradas(5), 5)).toEqual([]);
  });

  it("mais velha primeiro", () => {
    expect(podar(entradas(8), 5)).toEqual(["k0", "k1", "k2"]);
  });

  it("devolve só as chaves a remover, não a lista podada", () => {
    const r = podar(entradas(7), 5);
    expect(r).toHaveLength(2);
    expect(r.every((k) => typeof k === "string")).toBe(true);
  });

  it("entrada estragada não conta nem quebra", () => {
    const m = { ...entradas(3), ruim: null, pior: "texto" };
    expect(podar(m, 5)).toEqual([]);
    expect(podar(m, 2)).toEqual(["k0"]);
  });

  it("mapa vazio ou ausente não quebra", () => {
    expect(podar({}, 5)).toEqual([]);
    expect(podar(null, 5)).toEqual([]);
  });

  it("sem carimbo é tratada como a mais velha", () => {
    const m = { velha: {}, nova: { em: 999 } };
    expect(podar(m, 1)).toEqual(["velha"]);
  });

  it("o teto padrão é o do arquivo", () => {
    expect(podar(entradas(MAXIMO + 2))).toHaveLength(2);
  });
});
