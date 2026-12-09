import { describe, it, expect } from "vitest";
import {
  metasDaSessao,
  progressoDaMeta,
  resumoDaSessao,
  ritmoDaSessao,
  saltoDaSessao,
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
