import { describe, it, expect } from "vitest";
import { pesoDe, sortearComPeso, motivoDe } from "./roleta";

const obra = (p = {}) => ({
  id: "1",
  name: "X",
  chapter: 10,
  status: "comecar",
  favorite: false,
  rating: null,
  last_chapter: null,
  pub_status: "lancamento",
  updated_at: new Date().toISOString(),
  ...p,
});

describe("roleta com peso", () => {
  it("obra comum tem peso base", () => {
    expect(pesoDe(obra())).toBe(1);
  });

  it("favorita pesa mais que comum", () => {
    expect(pesoDe(obra({ favorite: true }))).toBeGreaterThan(pesoDe(obra()));
  });

  it("nota alta pesa mais que nota baixa", () => {
    expect(pesoDe(obra({ rating: 10 }))).toBeGreaterThan(pesoDe(obra({ rating: 6 })));
  });

  it("obra atrasada pesa mais", () => {
    expect(pesoDe(obra({ chapter: 10, last_chapter: 60 }))).toBeGreaterThan(pesoDe(obra()));
  });

  it("obra em hiato pesa menos", () => {
    expect(pesoDe(obra({ pub_status: "pausada" }))).toBeLessThan(pesoDe(obra()));
  });

  it("nunca devolve peso zero ou negativo", () => {
    expect(pesoDe(obra({ pub_status: "pausada", rating: 0 }))).toBeGreaterThan(0);
  });

  it("sorteia a de maior peso quando o número aleatório é alto", () => {
    const lista = [obra({ id: "comum" }), obra({ id: "top", favorite: true, rating: 10 })];
    // com aleatório perto de 1, o alvo cai na faixa da última (maior peso)
    expect(sortearComPeso(lista, () => 0.99).id).toBe("top");
  });

  it("sorteia a primeira quando o número aleatório é baixo", () => {
    const lista = [obra({ id: "comum" }), obra({ id: "top", favorite: true })];
    expect(sortearComPeso(lista, () => 0.01).id).toBe("comum");
  });

  it("lista vazia devolve null", () => {
    expect(sortearComPeso([], () => 0.5)).toBeNull();
  });

  it("com uma obra só, sempre devolve ela", () => {
    const u = obra({ id: "unica" });
    expect(sortearComPeso([u], () => 0.5).id).toBe("unica");
  });

  it("favoritas aparecem mais em muitos sorteios", () => {
    const lista = [obra({ id: "comum" }), obra({ id: "fav", favorite: true, rating: 10 })];
    let favs = 0;
    for (let i = 0; i < 1000; i++) {
      if (sortearComPeso(lista, Math.random).id === "fav") favs++;
    }
    expect(favs).toBeGreaterThan(600); // peso ~5.5 contra 1
  });

  it("explica o motivo da escolha", () => {
    expect(motivoDe(obra({ favorite: true }))).toContain("favorita");
    expect(motivoDe(obra({ chapter: 1, last_chapter: 50 }))).toContain("49");
    expect(motivoDe(obra())).toBe("escolha do destino");
  });
});
