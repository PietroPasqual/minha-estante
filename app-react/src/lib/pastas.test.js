import { describe, it, expect } from "vitest";
import { agruparEmPastas } from "./pastas";

const obra = (id, serie = null) => ({ id, name: "Obra " + id, serie });

describe("pilhas de coleção", () => {
  it("duas ou mais da mesma coleção viram uma pilha", () => {
    const r = agruparEmPastas([obra("1", "Berserk"), obra("2", "Berserk")]);
    expect(r).toHaveLength(1);
    expect(r[0].tipo).toBe("pasta");
    expect(r[0].membros).toHaveLength(2);
  });

  it("sozinha na coleção continua sendo obra", () => {
    const r = agruparEmPastas([obra("1", "Berserk"), obra("2")]);
    expect(r.map((e) => e.tipo)).toEqual(["obra", "obra"]);
  });

  it("a pilha entra na posição da primeira, preservando a ordenação", () => {
    const r = agruparEmPastas([
      obra("1"), obra("2", "Miura"), obra("3"), obra("4", "Miura"),
    ]);
    expect(r.map((e) => e.tipo)).toEqual(["obra", "pasta", "obra"]);
    expect(r[1].serie).toBe("Miura");
  });

  it("coleções diferentes não se misturam", () => {
    const r = agruparEmPastas([
      obra("1", "A"), obra("2", "A"), obra("3", "B"), obra("4", "B"),
    ]);
    expect(r).toHaveLength(2);
    expect(r.map((e) => e.serie)).toEqual(["A", "B"]);
  });

  it("cada obra aparece uma vez só", () => {
    const r = agruparEmPastas([obra("1", "A"), obra("2", "A"), obra("3", "A")]);
    const ids = r.flatMap((e) => (e.tipo === "pasta" ? e.membros.map((m) => m.id) : [e.it.id]));
    expect(ids).toEqual(["1", "2", "3"]);
    expect(new Set(ids).size).toBe(3);
  });

  it("lista vazia ou ausente não quebra", () => {
    expect(agruparEmPastas([])).toEqual([]);
    expect(agruparEmPastas(null)).toEqual([]);
  });
});
