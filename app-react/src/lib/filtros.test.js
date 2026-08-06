import { describe, it, expect } from "vitest";
import { filtrarObras, contarFiltros } from "./filtros";

// Datas FIXAS e distintas: com new Date() as obras caíam no mesmo
// milissegundo (ou não) e a ordem por "recentes" variava entre rodadas,
// deixando o teste instável. Aqui a ordem esperada é sempre a mesma.
const o = (p) => ({
  name: "X",
  status: "lendo",
  favorite: false,
  tags: [],
  tipo: "manga",
  rating: null,
  serie: null,
  chapter: 1,
  last_chapter: null,
  updated_at: "2026-01-01T12:00:00.000Z",
  ...p,
});

const acervo = [
  o({
    name: "Solo Leveling",
    tags: ["acao", "sistema"],
    rating: 10,
    tipo: "manga",
    updated_at: "2026-01-04T12:00:00.000Z",
  }),
  o({
    name: "Vincenzo",
    tags: ["acao"],
    rating: 8,
    tipo: "dorama",
    status: "finalizado",
    updated_at: "2026-01-03T12:00:00.000Z",
  }),
  o({
    name: "Duna",
    tags: ["sistema"],
    rating: 6,
    tipo: "livro",
    updated_at: "2026-01-02T12:00:00.000Z",
  }),
  o({ name: "Sem tags", tags: [], updated_at: "2026-01-01T12:00:00.000Z" }),
];

describe("filtros combinados", () => {
  it("uma tag filtra normalmente", () => {
    const r = filtrarObras(acervo, { tags: ["acao"] });
    expect(r.map((x) => x.name)).toEqual(["Solo Leveling", "Vincenzo"]);
  });

  it("duas tags no modo E exigem as duas", () => {
    const r = filtrarObras(acervo, { tags: ["acao", "sistema"], modoTag: "e" });
    expect(r.map((x) => x.name)).toEqual(["Solo Leveling"]);
  });

  it("duas tags no modo OU aceitam qualquer uma", () => {
    const r = filtrarObras(acervo, { tags: ["acao", "sistema"], modoTag: "ou" });
    expect(r).toHaveLength(3);
  });

  it("combina tag com tipo de mídia", () => {
    const r = filtrarObras(acervo, { tags: ["acao"], tipo: "dorama" });
    expect(r.map((x) => x.name)).toEqual(["Vincenzo"]);
  });

  it("combina tag, aba e nota mínima", () => {
    const r = filtrarObras(acervo, { tags: ["acao"], aba: "finalizado", notaMin: 8 });
    expect(r.map((x) => x.name)).toEqual(["Vincenzo"]);
  });

  it("nota mínima descarta obras sem nota", () => {
    expect(filtrarObras(acervo, { notaMin: 6 })).toHaveLength(3);
  });

  it("busca por #tag é exata", () => {
    expect(filtrarObras(acervo, { busca: "#acao" })).toHaveLength(2);
  });

  it("busca por texto olha nome, tag e pasta", () => {
    expect(filtrarObras(acervo, { busca: "solo" }).map((x) => x.name)).toEqual(["Solo Leveling"]);
  });

  it("sem critérios devolve tudo", () => {
    expect(filtrarObras(acervo, {})).toHaveLength(4);
  });

  it("ordena por nota quando pedido", () => {
    const r = filtrarObras(acervo, { ordem: "nota" });
    expect(r[0].name).toBe("Solo Leveling");
  });

  it("não altera a lista original", () => {
    const copia = [...acervo];
    filtrarObras(acervo, { ordem: "az" });
    expect(acervo).toEqual(copia);
  });

  it("conta os filtros ativos", () => {
    expect(contarFiltros({ tags: ["a", "b"], tipo: "manga", notaMin: 8, busca: " " })).toBe(4);
    expect(contarFiltros({})).toBe(0);
  });
});
