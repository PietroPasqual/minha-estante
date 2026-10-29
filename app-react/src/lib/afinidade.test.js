import { describe, it, expect } from "vitest";
import { afinidadeEntre } from "./afinidade";

const o = (id, name, extra = {}) => ({ id, name, tipo: "manga", status: "lendo", ...extra });

describe("afinidadeEntre", () => {
  it("acha as obras em comum pela mesma régua da estante (nome e tipo)", () => {
    const a = afinidadeEntre(
      [o("m1", "Berserk"), o("m2", "Vagabond")],
      [o("d1", "berserk"), o("d2", "Monster"), o("d3", "Vagabond", { tipo: "anime" })]
    );
    expect(a.pares.map((p) => p.dele.id)).toEqual(["d1"]);
  });

  it("favoritas dos dois lados", () => {
    const a = afinidadeEntre(
      [o("m1", "Berserk", { favorite: true }), o("m2", "Monster", { favorite: true })],
      [o("d1", "Berserk", { favorite: true }), o("d2", "Monster")]
    );
    expect(a.favoritas.map((p) => p.dele.name)).toEqual(["Berserk"]);
  });

  it("sintonia só com três ou mais notas em comum, e nota ausente não conta como zero", () => {
    const minhas = [o("1", "A", { rating: 10 }), o("2", "B", { rating: 8 }), o("3", "C")];
    const deles = [
      o("4", "A", { rating: 10 }),
      o("5", "B", { rating: 6 }),
      o("6", "C", { rating: 1 }),
    ];
    expect(afinidadeEntre(minhas, deles).sintonia, "só duas com nota dos dois lados").toBeNull();

    minhas[2].rating = 5;
    // distâncias 0, 2 e 4: média 2 → 80%
    const a = afinidadeEntre(minhas, deles);
    expect(a.sintonia).toBe(80);
    expect(a.amamJuntos.map((p) => p.dele.name)).toEqual(["A"]);
  });

  it("arquivadas ficam de fora", () => {
    const a = afinidadeEntre([o("m1", "Berserk", { tags: ["_arquivada"] })], [o("d1", "Berserk")]);
    expect(a.pares).toHaveLength(0);
  });
});
