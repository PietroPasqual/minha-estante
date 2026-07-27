import { describe, it, expect } from "vitest";
import { calcularStreak, melhorStreak, mapaDeCalor, diasComLeitura } from "./streak";

const ler = (dia, delta = 1) => ({ delta, created_at: `${dia}T15:00:00.000Z` });

describe("streak de leitura", () => {
  it("sem leituras, sequência é zero", () => {
    expect(calcularStreak([], "2026-07-24").atual).toBe(0);
  });

  it("conta dias seguidos a partir de hoje", () => {
    const l = [ler("2026-07-24"), ler("2026-07-23"), ler("2026-07-22")];
    const r = calcularStreak(l, "2026-07-24");
    expect(r.atual).toBe(3);
    expect(r.hojeLido).toBe(true);
  });

  it("ler ontem sem ler hoje mantém a sequência viva", () => {
    const l = [ler("2026-07-23"), ler("2026-07-22")];
    const r = calcularStreak(l, "2026-07-24");
    expect(r.atual).toBe(2);
    expect(r.hojeLido).toBe(false);
  });

  it("um dia sem ler quebra a sequência", () => {
    const l = [ler("2026-07-24"), ler("2026-07-21"), ler("2026-07-20")];
    expect(calcularStreak(l, "2026-07-24").atual).toBe(1);
  });

  it("leitura antiga não conta como sequência atual", () => {
    expect(calcularStreak([ler("2026-01-01")], "2026-07-24").atual).toBe(0);
  });

  it("várias leituras no mesmo dia contam como um dia", () => {
    const l = [ler("2026-07-24"), ler("2026-07-24"), ler("2026-07-24")];
    expect(calcularStreak(l, "2026-07-24").atual).toBe(1);
  });

  it("delta zero ou negativo não conta como leitura", () => {
    expect(diasComLeitura([ler("2026-07-24", 0), ler("2026-07-23", -2)]).size).toBe(0);
  });

  it("melhor sequência olha todo o histórico", () => {
    const l = [ler("2026-01-01"), ler("2026-01-02"), ler("2026-01-03"), ler("2026-01-04"),
               ler("2026-07-24")];
    expect(melhorStreak(l)).toBe(4);
  });
});

describe("mapa de calor", () => {
  it("devolve um item por dia do período", () => {
    expect(mapaDeCalor([], 30, "2026-07-24")).toHaveLength(30);
  });

  it("o último item é hoje", () => {
    const m = mapaDeCalor([], 30, "2026-07-24");
    expect(m[m.length - 1].dia).toBe("2026-07-24");
  });

  it("soma os capítulos do mesmo dia", () => {
    const m = mapaDeCalor([ler("2026-07-24", 3), ler("2026-07-24", 2)], 7, "2026-07-24");
    expect(m[m.length - 1].total).toBe(5);
  });

  it("dia sem leitura fica no nível 0", () => {
    const m = mapaDeCalor([ler("2026-07-24", 5)], 7, "2026-07-24");
    expect(m[0].nivel).toBe(0);
    expect(m[m.length - 1].nivel).toBeGreaterThan(0);
  });
});
