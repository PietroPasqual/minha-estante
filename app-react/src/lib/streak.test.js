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
    const l = [
      ler("2026-01-01"),
      ler("2026-01-02"),
      ler("2026-01-03"),
      ler("2026-01-04"),
      ler("2026-07-24"),
    ];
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

// ---------- O dia é o de quem lê, não o de Greenwich ----------
// O app usava `created_at.slice(0, 10)`, que é o dia em UTC. Quem lê no
// Brasil (UTC-3) às 20h de um dia e às 22h do seguinte tinha essas duas
// leituras gravadas como 5 e 7 de agosto — um buraco — e a sequência
// quebrava sem ter havido falha nenhuma.
//
// As datas aqui são montadas por COMPONENTES locais, então o teste vale
// em qualquer fuso: no CI, que roda em UTC, e no celular de quem usa.
describe("sequência com leitura noturna", () => {
  const noite = (ano, mes, dia, hora) => new Date(ano, mes - 1, dia, hora, 0).toISOString();

  it("dois dias seguidos lendo à noite contam como dois", () => {
    const leituras = [
      { delta: 1, created_at: noite(2026, 8, 5, 20) },
      { delta: 1, created_at: noite(2026, 8, 6, 22) },
    ];
    expect([...diasComLeitura(leituras)]).toEqual(["2026-08-05", "2026-08-06"]);
    expect(calcularStreak(leituras, "2026-08-06").atual).toBe(2);
    expect(melhorStreak(leituras)).toBe(2);
  });

  // O caso exato que quebrava: um dia lido de tarde, o outro de noite.
  it("tarde de um dia e noite do seguinte não abrem buraco", () => {
    const leituras = [
      { delta: 1, created_at: noite(2026, 8, 5, 15) },
      { delta: 1, created_at: noite(2026, 8, 6, 23) },
    ];
    expect(calcularStreak(leituras, "2026-08-06").atual).toBe(2);
  });

  it("o mapa de calor pinta o quadradinho do dia certo", () => {
    const mapa = mapaDeCalor([{ delta: 7, created_at: noite(2026, 8, 5, 23) }], 3, "2026-08-05");
    expect(mapa[mapa.length - 1]).toMatchObject({ dia: "2026-08-05", total: 7 });
  });
});
