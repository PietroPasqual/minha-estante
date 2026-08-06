import { describe, it, expect } from "vitest";
import { agruparStats } from "../statsPerfil";
import { STATUS } from "../../../lib/helpers";

const obra = (p = {}) => ({
  id: Math.random().toString(36).slice(2),
  name: "Obra",
  tipo: "manga",
  status: "lendo",
  tags: [],
  favorite: false,
  rating: null,
  ...p,
});

const MANGA = ["manga", "livro"];

describe("agruparStats: contagem por status", () => {
  // O bug que este passo conserta: `porStatus` era um objeto literal com
  // três chaves, e a contagem fazia `if (porStatus[o.status] !== undefined)`.
  // Uma obra em pausa não era contada — em silêncio — e o total do
  // cartão deixava de bater com a estante.
  it("tem uma chave para CADA status, não uma lista escrita à mão", () => {
    const r = agruparStats([], MANGA);
    expect(Object.keys(r.porStatus).sort()).toEqual(Object.keys(STATUS).sort());
  });

  it("conta obra em pausa", () => {
    const r = agruparStats(
      [
        obra({ status: "lendo" }),
        obra({ status: "em_pausa" }),
        obra({ status: "em_pausa" }),
        obra({ status: "finalizado" }),
      ],
      MANGA
    );

    expect(r.porStatus.em_pausa).toBe(2);
    expect(r.porStatus.lendo).toBe(1);
    expect(r.total).toBe(4);
  });

  // O que o cartão desenha tem que somar o que a estante mostra, senão a
  // barra de distribuição mente.
  it("a soma dos status bate com o total ativo", () => {
    const obras = [
      obra({ status: "lendo" }),
      obra({ status: "comecar" }),
      obra({ status: "em_pausa" }),
      obra({ status: "finalizado" }),
    ];
    const r = agruparStats(obras, MANGA);
    const soma = Object.values(r.porStatus).reduce((a, b) => a + b, 0);
    expect(soma).toBe(r.total - r.arquivadas);
  });

  it("arquivada continua fora da contagem por status", () => {
    const r = agruparStats(
      [obra({ status: "em_pausa" }), obra({ status: "em_pausa", tags: ["_arquivada"] })],
      MANGA
    );

    expect(r.porStatus.em_pausa).toBe(1);
    expect(r.arquivadas).toBe(1);
    expect(r.total).toBe(2);
  });

  // Backup antigo, dado importado, linha estranha: não pode derrubar o
  // cartão nem inventar chave.
  it("status desconhecido não entra nem quebra", () => {
    const r = agruparStats([obra({ status: "sei_la" }), obra({ status: "lendo" })], MANGA);
    expect(r.porStatus.sei_la).toBeUndefined();
    expect(r.porStatus.lendo).toBe(1);
    expect(r.total).toBe(2);
  });

  it("só conta as obras do grupo de tipos pedido", () => {
    const r = agruparStats(
      [obra({ status: "em_pausa", tipo: "manga" }), obra({ status: "em_pausa", tipo: "anime" })],
      MANGA
    );
    expect(r.porStatus.em_pausa).toBe(1);
  });
});

// ---------- Releituras no cartão ----------
describe("agruparStats: releituras", () => {
  it("soma as vezes e conta as obras separadamente", () => {
    const r = agruparStats(
      [
        obra({ releituras: ["a", "b", "c"] }),
        obra({ releituras: ["a"] }),
        obra({ releituras: [] }),
        obra({}), // sem a coluna no banco
      ],
      MANGA
    );
    expect(r.releituras).toEqual({ vezes: 4, obras: 2 });
  });

  // Ter lido três vezes é um fato do passado, e arquivar não o desfaz —
  // diferente de `porStatus`, que fala do que está acontecendo agora.
  it("obra arquivada continua contando", () => {
    const r = agruparStats([obra({ tags: ["_arquivada"], releituras: ["a", "b"] })], MANGA);
    expect(r.releituras.vezes).toBe(2);
    expect(r.arquivadas).toBe(1);
  });

  it("só entra no grupo do tipo certo", () => {
    const r = agruparStats(
      [obra({ tipo: "manga", releituras: ["a"] }), obra({ tipo: "anime", releituras: ["a", "b"] })],
      MANGA
    );
    expect(r.releituras).toEqual({ vezes: 1, obras: 1 });
  });

  it("estante sem releitura nenhuma devolve zero, e não undefined", () => {
    expect(agruparStats([obra({})], MANGA).releituras).toEqual({ vezes: 0, obras: 0 });
  });

  it("as campeãs vêm ordenadas, no máximo três", () => {
    const r = agruparStats(
      [
        obra({ name: "A", releituras: ["1"] }),
        obra({ name: "B", releituras: ["1", "2", "3"] }),
        obra({ name: "C", releituras: ["1", "2"] }),
        obra({ name: "D", releituras: ["1"] }),
      ],
      MANGA
    );
    expect(r.campeas.map((x) => x.obra.name)).toEqual(["B", "C", "A"]);
  });
});
