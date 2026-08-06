import { describe, it, expect } from "vitest";
import { trocarObra, porObra, trocarVarias, trocarTodas, semObra } from "./obras";

const lista = () => [
  { id: "1", name: "A", chapter: 1, status: "lendo", tags: [] },
  { id: "2", name: "B", chapter: 5, status: "lendo", tags: [] },
  { id: "3", name: "C", chapter: 9, status: "lendo", tags: [] },
];

// A propriedade que sustenta a memoização do Card: só a obra alterada
// vira objeto novo. Se alguém trocar isto por um `.map()` que recria
// tudo, o ganho some sem nada avisar na tela.
describe("trocarObra preserva as outras obras", () => {
  it("só a alterada é objeto novo", () => {
    const antes = lista();
    const depois = trocarObra(antes, "2", { chapter: 6 });

    expect(depois[1]).not.toBe(antes[1]);
    expect(depois[1].chapter).toBe(6);
    expect(depois[0]).toBe(antes[0]);
    expect(depois[2]).toBe(antes[2]);
  });

  it("os campos que não estavam na mudança sobrevivem", () => {
    const depois = trocarObra(lista(), "2", { chapter: 6 });
    expect(depois[1]).toEqual({ id: "2", name: "B", chapter: 6, status: "lendo", tags: [] });
  });

  it("mexe em mais de um campo de uma vez", () => {
    const depois = trocarObra(lista(), "1", { chapter: 30, status: "finalizado" });
    expect(depois[0]).toMatchObject({ chapter: 30, status: "finalizado" });
  });

  // O array novo à toa fazia todo `useMemo([obras])` — a lista filtrada,
  // o agrupamento em pastas — recalcular sem motivo.
  it("id inexistente devolve o MESMO array", () => {
    const antes = lista();
    expect(trocarObra(antes, "nao-existe", { chapter: 1 })).toBe(antes);
  });

  it("mudança que não muda nada devolve o MESMO array", () => {
    const antes = lista();
    expect(trocarObra(antes, "2", { chapter: 5 })).toBe(antes);
    expect(trocarObra(antes, "2", { chapter: 5, status: "lendo" })).toBe(antes);
    expect(trocarObra(antes, "2", {})).toBe(antes);
    expect(trocarObra(antes, "2", null)).toBe(antes);
  });

  // `releituras` e `tags` são arrays novos a cada chamada. Comparar item
  // a item diria "igual" e a tela não atualizaria — a comparação é rasa
  // de propósito.
  it("array novo com o mesmo conteúdo CONTA como mudança", () => {
    const antes = lista();
    const depois = trocarObra(antes, "1", { tags: [] });
    expect(depois).not.toBe(antes);
    expect(depois[0]).not.toBe(antes[0]);
  });

  it("lista vazia ou ausente não estoura", () => {
    expect(trocarObra([], "1", { chapter: 2 })).toEqual([]);
    expect(trocarObra(null, "1", { chapter: 2 })).toEqual([]);
    expect(trocarObra(undefined, "1", { chapter: 2 })).toEqual([]);
  });

  it("buraco na lista não derruba a busca", () => {
    const com = [null, { id: "2", chapter: 5 }];
    expect(trocarObra(com, "2", { chapter: 6 })[1].chapter).toBe(6);
  });
});

// `reverterObra` recoloca o que o banco REALMENTE tem. Mesclar seria
// errado: um campo que o servidor não tem sobreviveria à mesclagem, e o
// ponto da função é descartá-lo.
describe("porObra troca o objeto inteiro", () => {
  it("substitui em vez de mesclar", () => {
    const antes = lista();
    const depois = porObra(antes, "2", { id: "2", name: "B" });
    expect(depois[1]).toEqual({ id: "2", name: "B" });
    expect(depois[1].chapter).toBeUndefined();
  });

  it("as outras seguem idênticas", () => {
    const antes = lista();
    const depois = porObra(antes, "2", { id: "2" });
    expect(depois[0]).toBe(antes[0]);
    expect(depois[2]).toBe(antes[2]);
  });

  it("id inexistente ou objeto igual devolve o MESMO array", () => {
    const antes = lista();
    expect(porObra(antes, "nao-existe", { id: "x" })).toBe(antes);
    expect(porObra(antes, "2", antes[1])).toBe(antes);
  });
});

describe("trocarVarias", () => {
  it("mexe só nas que estão no mapa", () => {
    const antes = lista();
    const depois = trocarVarias(antes, { "1": { chapter: 10 }, "3": { chapter: 30 } });

    expect(depois[0].chapter).toBe(10);
    expect(depois[2].chapter).toBe(30);
    expect(depois[1]).toBe(antes[1]);
  });

  it("aceita Map, que é o que o store já monta", () => {
    const antes = lista();
    const depois = trocarVarias(antes, new Map([["2", { status: "finalizado" }]]));
    expect(depois[1].status).toBe("finalizado");
    expect(depois[0]).toBe(antes[0]);
  });

  it("um array novo só, não um por obra alterada", () => {
    const antes = lista();
    const depois = trocarVarias(antes, { "1": { chapter: 10 }, "2": { chapter: 20 } });
    expect(depois).not.toBe(antes);
    expect(depois).toHaveLength(3);
  });

  it("mapa vazio, nulo, ou que não muda nada devolve o MESMO array", () => {
    const antes = lista();
    expect(trocarVarias(antes, {})).toBe(antes);
    expect(trocarVarias(antes, null)).toBe(antes);
    expect(trocarVarias(antes, { "1": { chapter: 1 } })).toBe(antes);
    expect(trocarVarias(antes, { "nao-existe": { chapter: 9 } })).toBe(antes);
  });
});

describe("trocarTodas: a mesma mudança em vários ids", () => {
  it("aplica o mesmo campo em todos os marcados", () => {
    const antes = lista();
    const depois = trocarTodas(antes, ["1", "3"], { status: "finalizado" });

    expect(depois[0].status).toBe("finalizado");
    expect(depois[2].status).toBe("finalizado");
    expect(depois[1]).toBe(antes[1]);
  });

  it("lista de ids vazia devolve o MESMO array", () => {
    const antes = lista();
    expect(trocarTodas(antes, [], { status: "x" })).toBe(antes);
    expect(trocarTodas(antes, null, { status: "x" })).toBe(antes);
  });

  it("id repetido não aplica duas vezes nem quebra", () => {
    const depois = trocarTodas(lista(), ["1", "1"], { chapter: 7 });
    expect(depois[0].chapter).toBe(7);
    expect(depois).toHaveLength(3);
  });
});

describe("semObra", () => {
  it("tira a obra e mantém as outras idênticas", () => {
    const antes = lista();
    const depois = semObra(antes, "2");

    expect(depois).toHaveLength(2);
    expect(depois[0]).toBe(antes[0]);
    expect(depois[1]).toBe(antes[2]);
  });

  // Apagar uma obra que já sumiu (outro aparelho apagou antes) não pode
  // fazer a estante inteira redesenhar.
  it("obra que já não estava devolve o MESMO array", () => {
    const antes = lista();
    expect(semObra(antes, "nao-existe")).toBe(antes);
    expect(semObra([], "1")).toEqual([]);
  });
});
