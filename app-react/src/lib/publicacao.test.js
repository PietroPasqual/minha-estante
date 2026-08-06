import { describe, it, expect } from "vitest";
import { pubDe, noAr, nuncaConferido, atrasadas } from "./publicacao";

const obra = (extra) => ({
  id: Math.random().toString(36).slice(2),
  name: "Obra",
  status: "lendo",
  tags: [],
  updated_at: "2026-01-01",
  ...extra,
});

describe("pubDe: valor da coluna, com defesa", () => {
  it("usa o que está gravado", () => {
    expect(pubDe(obra({ pub_status: "finalizada" }))).toBe("finalizada");
    expect(pubDe(obra({ pub_status: "pausada" }))).toBe("pausada");
  });

  // linha antiga, backup importado, valor fora dos três do CHECK
  it("cai em lançamento quando não há valor ou ele é estranho", () => {
    expect(pubDe(obra({}))).toBe("lancamento");
    expect(pubDe(obra({ pub_status: null }))).toBe("lancamento");
    expect(pubDe(obra({ pub_status: "sei-la" }))).toBe("lancamento");
    expect(pubDe(undefined)).toBe("lancamento");
  });
});

describe("noAr: o que ainda tem coisa saindo", () => {
  it("deixa de fora o que já acabou ou está em hiato", () => {
    const r = noAr([
      obra({ name: "Saindo", pub_status: "lancamento" }),
      obra({ name: "Acabou", pub_status: "finalizada" }),
      obra({ name: "Hiato", pub_status: "pausada" }),
    ]);
    expect(r.map((o) => o.name)).toEqual(["Saindo"]);
  });

  // arquivar é tirar da estante de propósito; não faz sentido reaparecer
  it("arquivada não entra", () => {
    const r = noAr([obra({ name: "Normal" }), obra({ name: "Guardada", tags: ["_arquivada"] })]);
    expect(r.map((o) => o.name)).toEqual(["Normal"]);
  });

  // é o caso mais interessante da tela: você está em dia e esperando
  it("obra que VOCÊ terminou continua entrando se a publicação segue", () => {
    const r = noAr([obra({ name: "Em dia", status: "finalizado", pub_status: "lancamento" })]);
    expect(r.map((o) => o.name)).toEqual(["Em dia"]);
  });

  it("ordena: lendo, depois a fila, depois o resto", () => {
    const r = noAr([
      obra({ name: "C", status: "finalizado" }),
      obra({ name: "B", status: "comecar" }),
      obra({ name: "A", status: "lendo" }),
    ]);
    expect(r.map((o) => o.name)).toEqual(["A", "B", "C"]);
  });

  it("dentro do mesmo status, a mais recente primeiro", () => {
    const r = noAr([
      obra({ name: "Antiga", updated_at: "2026-01-01" }),
      obra({ name: "Nova", updated_at: "2026-06-01" }),
    ]);
    expect(r.map((o) => o.name)).toEqual(["Nova", "Antiga"]);
  });

  it("aguenta lista vazia ou indefinida", () => {
    expect(noAr([])).toEqual([]);
    expect(noAr(undefined)).toEqual([]);
  });
});

// O default da coluna é 'lancamento' e o app React nunca escreveu nela.
// Sem essa checagem, uma estante nunca conferida mostraria TODAS as obras
// como "no ar" — número grande, com cara de dado, e falso.
describe("nuncaConferido: a coluna foi preenchida alguma vez?", () => {
  it("estante inteira no default: ainda não foi conferida", () => {
    expect(nuncaConferido([obra({}), obra({}), obra({ pub_status: "lancamento" })])).toBe(true);
  });

  it("basta UMA obra com outro valor para o dado valer", () => {
    expect(nuncaConferido([obra({}), obra({ pub_status: "finalizada" })])).toBe(false);
  });

  it("estante vazia não promete nada", () => {
    expect(nuncaConferido([])).toBe(true);
  });
});

describe("atrasadas: quantas têm capítulo esperando", () => {
  it("conta só quem tem total conhecido e está atrás dele", () => {
    expect(
      atrasadas([
        obra({ chapter: 10, last_chapter: 20 }), // 10 atrás
        obra({ chapter: 20, last_chapter: 20 }), // em dia
        obra({ chapter: 30, last_chapter: 20 }), // adiantada (dado torto)
        obra({ chapter: 5, last_chapter: null }), // total desconhecido
      ])
    ).toBe(1);
  });
});
