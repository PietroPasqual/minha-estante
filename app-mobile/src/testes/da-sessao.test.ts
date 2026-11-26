import { somaDesde, valorDaChave } from "@/nucleo/daSessao";

// ---------- o que vale só para a sessão em que foi lido (Passo 14a, ADR 0048) ----------
describe("o guardado vale só com a mesma chave", () => {
  const guardado = { chave: "ana:obra1:1000", valor: 7 };

  it("mesma chave: o valor guardado", () => {
    expect(valorDaChave(guardado, "ana:obra1:1000", 0)).toBe(7);
  });

  it("outra sessão: o padrão, sem ninguém apagar nada", () => {
    expect(valorDaChave(guardado, "ana:obra1:2000", 0)).toBe(0);
    expect(valorDaChave(guardado, "ana:obra2:1000", 0)).toBe(0);
  });

  it("sessão nenhuma, ou nada guardado: o padrão", () => {
    expect(valorDaChave(guardado, null, 0)).toBe(0);
    expect(valorDaChave(null, "ana:obra1:1000", 0)).toBe(0);
    expect(valorDaChave<string | undefined>(null, null, undefined)).toBeUndefined();
  });

  it("o valor guardado pode ser nulo, e nulo é diferente do padrão", () => {
    // a obra que saiu da estante (null) não é "ainda lendo" (undefined)
    expect(
      valorDaChave<string | null | undefined>({ chave: "o1", valor: null }, "o1", undefined)
    ).toBeNull();
  });
});

describe("a soma desde o começo da sessão", () => {
  const COMECO = Date.parse("2026-10-06T20:00:00.000Z");

  it("só o que veio depois do começo, instante contra instante", () => {
    expect(
      somaDesde(
        [
          { created_at: "2026-10-06T19:59:59.999Z", delta: 5 },
          // o mesmo instante, escrito do jeito do servidor
          { created_at: "2026-10-06T20:00:00+00:00", delta: 1 },
          { created_at: "2026-10-06T17:30:00-03:00", delta: 2 },
          { created_at: "2026-10-06T21:00:00.000Z", delta: -1 },
        ],
        COMECO
      )
    ).toBe(2);
  });

  it("nada lido é zero", () => {
    expect(somaDesde([], COMECO)).toBe(0);
    expect(somaDesde([{ created_at: "2026-10-01T00:00:00Z", delta: 3 }], COMECO)).toBe(0);
  });
});
