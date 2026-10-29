import { describe, it, expect } from "vitest";
import { ritmoDaSessao } from "./ritmoDaSessao";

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
