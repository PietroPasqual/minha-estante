import { describe, it, expect } from "vitest";
import {
  metasDaSessao,
  progressoDaMeta,
  resumoDaSessao,
  ritmoCurto,
  ritmoDaSessao,
  saltoDaSessao,
  relogioDaSessao,
  tempoDaSessao,
} from "./ritmoDaSessao";

describe("ritmoDaSessao", () => {
  it("minutos por unidade e, com o total, quanto falta nesse ritmo", () => {
    expect(ritmoDaSessao(20, 10, 15, 75, "Capítulo")).toBe(
      "≈ 4 min por capítulo — nesse ritmo, o fim fica a ~4 h"
    );
  });

  it("menos de uma hora vira minutos", () => {
    expect(ritmoDaSessao(10, 0, 5, 7, "Capítulo")).toBe(
      "≈ 2 min por capítulo — nesse ritmo, o fim fica a 4 min"
    );
  });

  it("sem avanço ou sem tempo, não diz nada", () => {
    expect(ritmoDaSessao(20, 10, 10, 75, "Capítulo")).toBeNull();
    expect(ritmoDaSessao(0, 10, 12, 75, "Capítulo")).toBeNull();
  });

  it("sem total, só o ritmo", () => {
    expect(ritmoDaSessao(25, 0, 10, null, "Página")).toBe("≈ 2,5 min por página");
  });
});

describe("resumoDaSessao: o ritmo enquanto se lê", () => {
  it("avanço, tempo e ritmo numa linha só", () => {
    expect(resumoDaSessao(24, 29, 33, 300, "cap.", "Capítulo")).toBe(
      "+4 cap. · 24 min · ≈ 6 min por capítulo — nesse ritmo, o fim fica a ~27 h"
    );
  });

  it("menos de um minuto diz isso, e não inventa ritmo", () => {
    expect(resumoDaSessao(0.6, 10, 11, null, "cap.", "Capítulo")).toBe("+1 cap. · menos de 1 min");
  });

  it("minutos quebrados contam inteiros, e meio capítulo é meio capítulo", () => {
    expect(resumoDaSessao(10.9, 1, 1.5, null, "cap.", "Capítulo")).toBe(
      "+0.5 cap. · 10 min · ≈ 20 min por capítulo"
    );
  });

  it("sem avanço, nenhuma frase", () => {
    expect(resumoDaSessao(30, 10, 10, 50, "cap.", "Capítulo")).toBeNull();
    expect(resumoDaSessao(30, 10, 9, 50, "cap.", "Capítulo")).toBeNull();
  });
});

describe("o passo e as metas, na escala da unidade", () => {
  it.each([
    ["manga", 5, [3, 5, 10]],
    ["anime", 5, [3, 5, 10]],
    [undefined, 5, [3, 5, 10]],
    ["livro", 10, [10, 25, 50]],
    ["filme", 10, [15, 30, 60]],
  ])("%s salta %s e oferece %j", (tipo, salto, metas) => {
    expect(saltoDaSessao(tipo)).toBe(salto);
    expect(metasDaSessao(tipo)).toEqual(metas);
  });
});

describe("progressoDaMeta", () => {
  it("a barra enche até a meta e para cheia depois dela", () => {
    expect(progressoDaMeta(2, 5)).toEqual({ feito: 2, meta: 5, fracao: 0.4, batida: false });
    expect(progressoDaMeta(7, 5)).toEqual({ feito: 7, meta: 5, fracao: 1, batida: true });
  });

  it("avanço negativo conta como zero; sem meta não há barra", () => {
    expect(progressoDaMeta(-3, 5)).toMatchObject({ feito: 0, fracao: 0 });
    expect(progressoDaMeta(3, null)).toBeNull();
    expect(progressoDaMeta(3, 0)).toBeNull();
    expect(progressoDaMeta(3, "abc")).toBeNull();
  });
});

// ---------- o recibo de fim de sessão ----------
describe("ritmoCurto", () => {
  it("o terceiro número do recibo, com o arredondamento da frase", () => {
    expect(ritmoCurto(31, 5, "cap.")).toBe("≈ 6,2 min/cap");
    expect(ritmoCurto(45, 3, "ep.")).toBe("≈ 15 min/ep");
    expect(ritmoCurto(20, 40, "pág.")).toBe("≈ 0,5 min/pág");
  });

  it.each([
    ["sem minuto inteiro", 0, 5, "cap."],
    ["sem avanço", 31, 0, "cap."],
    ["avanço negativo", 31, -2, "cap."],
    ["filme, que já conta em minutos", 90, 30, "min"],
    ["sem unidade", 31, 5, ""],
  ])("%s não tem ritmo", (_, minutos, lidos, unidade) => {
    expect(ritmoCurto(minutos, lidos, unidade)).toBeNull();
  });
});

describe("tempoDaSessao", () => {
  it.each([
    [0, "menos de 1 min"],
    [59_999, "menos de 1 min"],
    [60_000, "1 min"],
    [31 * 60_000 + 7_000, "31 min"],
    [60 * 60_000, "1 h"],
    [65 * 60_000, "1 h 05 min"],
    [-5, "menos de 1 min"],
    ["abc", "menos de 1 min"],
  ])("%s ms → %s", (ms, texto) => {
    expect(tempoDaSessao(ms)).toBe(texto);
  });
});

describe("o relógio da sessão", () => {
  it("começa no zero, e não no um", () => {
    expect(relogioDaSessao(0)).toBe("00:00");
    expect(relogioDaSessao(300)).toBe("00:00");
    expect(relogioDaSessao(999)).toBe("00:00");
    expect(relogioDaSessao(1000)).toBe("00:01");
  });

  it("conta minutos e segundos, e horas quando chega nelas", () => {
    expect(relogioDaSessao((18 * 60 + 42) * 1000 + 500)).toBe("18:42");
    expect(relogioDaSessao(59 * 60_000 + 59_999)).toBe("59:59");
    expect(relogioDaSessao(60 * 60_000)).toBe("01:00:00");
    expect(relogioDaSessao((65 * 60 + 9) * 1000)).toBe("01:05:09");
  });

  it("valor que não é tempo vira zero", () => {
    expect(relogioDaSessao(-5)).toBe("00:00");
    expect(relogioDaSessao("abc")).toBe("00:00");
    expect(relogioDaSessao(null)).toBe("00:00");
  });
});
