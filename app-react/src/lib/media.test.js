import { describe, it, expect } from "vitest";
import { haMaisAoLado } from "./media";

// ---------- Por que esta conta é uma função pura ----------
// A pergunta "ainda há aba escondida para o lado?" nasceu dentro do
// componente, medindo o elemento. Em jsdom TODA medida de rolagem é
// zero, então um teste que perguntasse ao elemento passaria vazio: daria
// verde sem nunca exercitar a conta. Tirando os três números para fora,
// o caso de borda que interessa fica testável.
describe("ainda há conteúdo para o lado", () => {
  it("cabe tudo: não há nada escondido", () => {
    expect(haMaisAoLado({ scrollLeft: 0, clientWidth: 800, scrollWidth: 800 })).toBe(false);
  });

  it("transborda e está no começo: há", () => {
    expect(haMaisAoLado({ scrollLeft: 0, clientWidth: 700, scrollWidth: 900 })).toBe(true);
  });

  it("transborda e está no meio: ainda há", () => {
    expect(haMaisAoLado({ scrollLeft: 100, clientWidth: 700, scrollWidth: 900 })).toBe(true);
  });

  it("chegou ao fim: não há mais", () => {
    expect(haMaisAoLado({ scrollLeft: 200, clientWidth: 700, scrollWidth: 900 })).toBe(false);
  });

  // Com zoom do navegador o `scrollLeft` vira fracionário e a soma fica
  // um triz abaixo do total mesmo com a faixa no fim. Sem a folga de
  // 1px, o esmaecido nunca sumiria — e justamente em quem usa zoom, que
  // é de onde veio o relato.
  it("sobra de menos de um pixel conta como fim", () => {
    expect(haMaisAoLado({ scrollLeft: 199.4, clientWidth: 700, scrollWidth: 900 })).toBe(false);
  });

  // O elemento pode não existir ainda (primeiro desenho, ref vazia).
  it("sem medida nenhuma, não afirma que há mais", () => {
    expect(haMaisAoLado()).toBe(false);
    expect(haMaisAoLado({})).toBe(false);
  });
});
