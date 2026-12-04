import { describe, it, expect } from "vitest";
import { aplicarRetrato, inserirObra, trocarObra, porObra, trocarVarias, semObra } from "./obras";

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
    const depois = trocarVarias(antes, { 1: { chapter: 10 }, 3: { chapter: 30 } });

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
    const depois = trocarVarias(antes, { 1: { chapter: 10 }, 2: { chapter: 20 } });
    expect(depois).not.toBe(antes);
    expect(depois).toHaveLength(3);
  });

  it("mapa vazio, nulo, ou que não muda nada devolve o MESMO array", () => {
    const antes = lista();
    expect(trocarVarias(antes, {})).toBe(antes);
    expect(trocarVarias(antes, null)).toBe(antes);
    expect(trocarVarias(antes, { 1: { chapter: 1 } })).toBe(antes);
    expect(trocarVarias(antes, { "nao-existe": { chapter: 9 } })).toBe(antes);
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

// ---------- a obra que entrava duas vezes ----------
// Foto do dono: uma série adicionada virou dois cartões idênticos. Dois
// caminhos inserem a mesma obra (a resposta do `criarObra` e o aviso do
// Realtime), e quando o aviso chega primeiro os dois inserem.
describe("inserirObra", () => {
  const a = { id: "1", name: "A" };
  const b = { id: "2", name: "B" };

  it("põe na frente quando é nova", () => {
    expect(inserirObra([b], a)).toEqual([a, b]);
  });

  it("não duplica quando o id já está na lista", () => {
    const lista = inserirObra([a, b], { ...a });
    expect(lista.map((o) => o.id)).toEqual(["1", "2"]);
  });

  // Troca em vez de ignorar: quem chega depois é a versão do servidor,
  // com o que o banco preencheu.
  it("troca pelo que chegou, sem mudar a ordem", () => {
    const lista = inserirObra([a, b], { id: "1", name: "A do servidor" });
    expect(lista[0].name).toBe("A do servidor");
    expect(lista.map((o) => o.id)).toEqual(["1", "2"]);
  });

  it("aguenta lista estranha e obra sem id", () => {
    expect(inserirObra(null, a)).toEqual([a]);
    expect(inserirObra([a], null)).toEqual([a]);
    expect(inserirObra([a], { name: "sem id" })).toEqual([a]);
  });
});

it("reconcilia Realtime antes e depois do fallback temporário sem perder edições pendentes", () => {
  const id = "12345678-1234-4123-8123-123456789012";
  const remota = { id, name: "Synthetic work", chapter: 0 };
  const local = { id: `tmp_${id}`, name: "Synthetic work", chapter: 4 };
  expect(inserirObra([remota], local)).toEqual([local]);
  expect(inserirObra([local], remota)).toEqual([local]);
});

// ---------- o retrato do banco depois de o canal ficar fora do ar ----------
describe("aplicarRetrato", () => {
  const a = { id: "a", name: "A", chapter: 1, notes: "anotação" };
  const b = { id: "b", name: "B", chapter: 5 };

  it("nada mudou: devolve a MESMA lista (nada redesenha)", () => {
    const tela = [a, b];
    const r = aplicarRetrato({ antes: tela, atuais: tela, recebidas: [{ ...a }, { ...b }] });
    expect(r).toBe(tela);
  });

  it("mudou em outro aparelho: funde, e não perde o que a linha não traz", () => {
    const tela = [a, b];
    const semNota = { id: "a", name: "A", chapter: 7 };
    const r = aplicarRetrato({ antes: tela, atuais: tela, recebidas: [semNota, b] });
    expect(r[0].chapter).toBe(7);
    expect(r[0].notes, "a anotação sumiu com a recuperação").toBe("anotação");
    expect(r[1], "a obra que não mudou virou objeto novo").toBe(b);
  });

  it("criada em outro aparelho: entra", () => {
    const tela = [a];
    const c = { id: "c", name: "C", chapter: 0 };
    const r = aplicarRetrato({ antes: tela, atuais: tela, recebidas: [a, c] });
    expect(r.map((o) => o.id).sort()).toEqual(["a", "c"]);
  });

  it("apagada em outro aparelho: sai", () => {
    const tela = [a, b];
    const r = aplicarRetrato({ antes: tela, atuais: tela, recebidas: [a] });
    expect(r.map((o) => o.id)).toEqual(["a"]);
  });

  it("criada SEM rede (tmp_) não é apagada só porque o banco ainda não a conhece", () => {
    const offline = { id: "tmp_123", name: "Offline" };
    const tela = [a, offline];
    const r = aplicarRetrato({ antes: tela, atuais: tela, recebidas: [a] });
    expect(r.map((o) => o.id)).toEqual(["a", "tmp_123"]);
  });

  it("mexida aqui enquanto a busca viajava: a versão local vence", () => {
    const antes = [a];
    const mexida = { ...a, chapter: 2 };
    const r = aplicarRetrato({ antes, atuais: [mexida], recebidas: [{ ...a, chapter: 1 }] });
    expect(r[0].chapter).toBe(2);
  });

  it("criada aqui enquanto a busca viajava: fica", () => {
    const nova = { id: "n", name: "Nova" };
    const r = aplicarRetrato({ antes: [a], atuais: [nova, a], recebidas: [a] });
    expect(r.map((o) => o.id)).toEqual(["n", "a"]);
  });

  it("apagada aqui enquanto a busca viajava: não volta", () => {
    const r = aplicarRetrato({ antes: [a, b], atuais: [a], recebidas: [a, b] });
    expect(r.map((o) => o.id)).toEqual(["a"]);
  });

  it("capítulo em voo neste aparelho: o do retrato não entra, o resto sim", () => {
    const tela = [a];
    const r = aplicarRetrato({
      antes: tela,
      atuais: tela,
      recebidas: [{ ...a, chapter: 0, name: "A renomeada" }],
      manterCap: () => false,
    });
    expect(r[0].chapter, "o retrato puxou o capítulo de volta").toBe(1);
    expect(r[0].name).toBe("A renomeada");
  });
});
