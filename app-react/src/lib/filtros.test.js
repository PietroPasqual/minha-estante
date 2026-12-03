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

  // ---------- o favorito vem na frente, e só em "Recentes" ----------
  // "Na estante tem que deixar os favoritos no topo" — na ordenação
  // padrão, que foi a escolha do dono quando perguntado. Quem pede A–Z
  // pede o alfabeto, e ver os favoritos furando a fila ali seria a
  // lista desobedecendo.
  it("em Recentes, o favorito antigo passa na frente do novo sem estrela", () => {
    const lista = [
      o({ name: "Nova", updated_at: "2026-02-02T12:00:00.000Z" }),
      o({ name: "Velha favorita", favorite: true, updated_at: "2020-01-01T12:00:00.000Z" }),
    ];
    expect(filtrarObras(lista, {}).map((x) => x.name)).toEqual(["Velha favorita", "Nova"]);
  });

  it("entre favoritos, e entre os outros, continua valendo a data", () => {
    const lista = [
      o({ name: "Fav antiga", favorite: true, updated_at: "2026-01-01T12:00:00.000Z" }),
      o({ name: "Comum antiga", updated_at: "2026-01-02T12:00:00.000Z" }),
      o({ name: "Fav nova", favorite: true, updated_at: "2026-03-03T12:00:00.000Z" }),
      o({ name: "Comum nova", updated_at: "2026-04-04T12:00:00.000Z" }),
    ];
    expect(filtrarObras(lista, {}).map((x) => x.name)).toEqual([
      "Fav nova",
      "Fav antiga",
      "Comum nova",
      "Comum antiga",
    ]);
  });

  it("as outras três ordenações não sabem o que é favorito", () => {
    const lista = [
      o({ name: "Aaa", rating: 5, chapter: 1, last_chapter: 2 }),
      o({ name: "Zzz", favorite: true, rating: 10, chapter: 1, last_chapter: 100 }),
    ];
    expect(filtrarObras(lista, { ordem: "az" }).map((x) => x.name)).toEqual(["Aaa", "Zzz"]);
    // nota e atraso já põem a Zzz na frente pelos critérios DELAS — o
    // que o teste guarda é que a estrela não inverte a Aaa para cima
    // quando ela é quem ganha o critério
    const notas = filtrarObras(
      [o({ name: "Aaa", rating: 10 }), o({ name: "Zzz", favorite: true, rating: 1 })],
      { ordem: "nota" }
    );
    expect(notas.map((x) => x.name)).toEqual(["Aaa", "Zzz"]);
  });
});

// ---------- "#Drama" acha "drama", e "#acao" acha "ação" ----------
// A tag é a mesma em qualquer maiúscula, com ou sem acento e com espaço
// nas pontas — a régua é a do lib/tags.js, a mesma que monta a lista de
// chips do painel.
describe("tag sem diferenciar maiúscula nem acento", () => {
  const lista = [o({ name: "Um", tags: ["drama"] }), o({ name: "Dois", tags: ["Drama "] })];

  it("o filtro de tags e a busca por #tag casam qualquer grafia", () => {
    expect(filtrarObras(lista, { tags: ["DRAMA"] })).toHaveLength(2);
    expect(filtrarObras(lista, { busca: "#Drama" })).toHaveLength(2);
  });

  it("e acento também não separa", () => {
    const comAcento = [o({ name: "Um", tags: ["ação"] }), o({ name: "Dois", tags: ["Acao"] })];
    expect(filtrarObras(comAcento, { tags: ["ACAO"] })).toHaveLength(2);
    expect(filtrarObras(comAcento, { busca: "#ação" })).toHaveLength(2);
  });
});
