import { describe, it, expect } from "vitest";
import { somaPorUnidade, totalLido } from "./helpers";

// A pasta "FRIEREN" mostrava "2 obras · 30 cap." e o card logo abaixo
// dizia "EP." — o mesmo número com dois nomes. Pior que o rótulo era a
// conta: somar capítulo de mangá com episódio de anime e MINUTO de filme
// dá um número que não quer dizer nada.
describe("somaPorUnidade", () => {
  it("estante de um tipo só continua sendo uma linha, como antes", () => {
    expect(
      somaPorUnidade([
        { tipo: "manga", chapter: 120 },
        { tipo: "manga", chapter: 90 },
      ])
    ).toEqual([{ unidade: "cap.", total: 210 }]);
  });

  it("anime não vira 'cap.'", () => {
    expect(somaPorUnidade([{ tipo: "anime", chapter: 30 }])).toEqual([
      { unidade: "ep.", total: 30 },
    ]);
  });

  // Série, dorama e anime compartilham "ep." — somam junto, e é certo.
  it("tipos diferentes com a mesma unidade somam juntos", () => {
    expect(
      somaPorUnidade([
        { tipo: "anime", chapter: 12 },
        { tipo: "serie", chapter: 88 },
        { tipo: "dorama", chapter: 16 },
      ])
    ).toEqual([{ unidade: "ep.", total: 116 }]);
  });

  // ---------- mangá e livro NÃO se somam mais ----------
  // Eles contavam a mesma coisa até o dono trocar a unidade do livro
  // para PÁGINA (ver TIPOS em helpers.js): ninguém diz "estou no
  // capítulo 12" de um romance.
  //
  // Somá-los agora daria "15 cap." para 10 capítulos e 5 páginas — o
  // mesmo defeito que esta função existe para evitar entre episódio e
  // minuto. Ela separa sozinha, porque agrupa pela UNIDADE e não por uma
  // lista de tipos escrita à mão; este teste é o que garante que
  // continua assim.
  it("mangá e livro saem separados: capítulo não soma com página", () => {
    expect(
      somaPorUnidade([
        { tipo: "manga", chapter: 10 },
        { tipo: "livro", chapter: 5 },
      ])
    ).toEqual([
      { unidade: "cap.", total: 10 },
      { unidade: "pág.", total: 5 },
    ]);
  });

  it("estante misturada sai separada, cada parte com o nome certo", () => {
    expect(
      somaPorUnidade([
        { tipo: "manga", chapter: 120 },
        { tipo: "anime", chapter: 30 },
        { tipo: "filme", chapter: 169 },
      ])
    ).toEqual([
      { unidade: "cap.", total: 120 },
      { unidade: "ep.", total: 30 },
      { unidade: "min", total: 169 },
    ]);
  });

  // A ordem vem de TIPOS, não da estante: senão "cap. · ep." viraria
  // "ep. · cap." só porque você adicionou uma obra nova.
  it("a ordem não depende de quem entrou primeiro na estante", () => {
    const a = somaPorUnidade([
      { tipo: "filme", chapter: 90 },
      { tipo: "manga", chapter: 10 },
    ]);
    const b = somaPorUnidade([
      { tipo: "manga", chapter: 10 },
      { tipo: "filme", chapter: 90 },
    ]);
    expect(a).toEqual(b);
    expect(a.map((x) => x.unidade)).toEqual(["cap.", "min"]);
  });

  it("obra sem tipo cai em mangá, que é o default da coluna", () => {
    expect(somaPorUnidade([{ chapter: 7 }])).toEqual([{ unidade: "cap.", total: 7 }]);
  });

  it("quem não leu nada não entra na conta", () => {
    expect(
      somaPorUnidade([
        { tipo: "manga", chapter: 0 },
        { tipo: "anime", chapter: null },
        { tipo: "serie" },
      ])
    ).toEqual([]);
  });

  it("lista vazia ou ausente não estoura", () => {
    expect(somaPorUnidade([])).toEqual([]);
    expect(somaPorUnidade(null)).toEqual([]);
    expect(somaPorUnidade(undefined)).toEqual([]);
  });
});

describe("totalLido: o texto que vai para a tela", () => {
  it("junta as partes com o mesmo separador do resto do app", () => {
    expect(
      totalLido([
        { tipo: "manga", chapter: 210 },
        { tipo: "serie", chapter: 130 },
      ])
    ).toBe("210 cap. · 130 ep.");
  });

  // Vazio, e não "0 cap.": a linha que chama some inteira em vez de
  // mostrar um número que não informa nada.
  it("estante sem progresso devolve vazio, para a linha sumir", () => {
    expect(totalLido([])).toBe("");
    expect(totalLido([{ tipo: "manga", chapter: 0 }])).toBe("");
  });

  it("tira o decimal desnecessário, como o resto do app", () => {
    expect(totalLido([{ tipo: "manga", chapter: 10.0 }])).toBe("10 cap.");
    expect(totalLido([{ tipo: "manga", chapter: 10.5 }])).toBe("10.5 cap.");
  });
});
