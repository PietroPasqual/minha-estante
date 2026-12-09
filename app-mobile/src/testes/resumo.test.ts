import type { Leitura } from "@/nucleo/streak";
import {
  ESPACAMENTO_DA_RECARGA_MS,
  alvoLembrado,
  esquecerRecargas,
  lembrarAlvo,
  resumirSemana,
  valeRecarregar,
} from "@/nucleo/resumo";

const emSaoPaulo = (local: string) => new Date(local).toISOString();

describe("o resumo da semana", () => {
  const agora = new Date("2026-03-11T20:00:00");

  it("soma só o que caiu na semana corrente", () => {
    const historia: Leitura[] = [
      { delta: 3, created_at: emSaoPaulo("2026-03-11T19:00:00") },
      { delta: 2, created_at: emSaoPaulo("2026-03-09T10:00:00") },
      { delta: 9, created_at: emSaoPaulo("2026-03-08T10:00:00") },
    ];
    expect(resumirSemana(historia, agora).lidos).toBe(5);
  });

  // ---------- o caso que a virada à 1h existe para resolver ----------
  // Quem está lendo domingo à noite não pode ver a barra zerar. A leitura
  // das 00:30 de segunda ainda é da semana que acaba; a das 01:30 já é da
  // que começa. Uma soma por data pura erraria as duas.
  it("a leitura das 00:30 de segunda conta na semana que está acabando", () => {
    const naSegundaCedo: Leitura[] = [{ delta: 4, created_at: emSaoPaulo("2026-03-09T00:30:00") }];
    expect(resumirSemana(naSegundaCedo, new Date("2026-03-08T22:00:00")).lidos).toBe(4);
    expect(resumirSemana(naSegundaCedo, new Date("2026-03-09T10:00:00")).lidos).toBe(0);
  });

  it("e a das 01:30 já conta na semana que começa", () => {
    const depoisDaVirada: Leitura[] = [{ delta: 4, created_at: emSaoPaulo("2026-03-09T01:30:00") }];
    expect(resumirSemana(depoisDaVirada, new Date("2026-03-09T10:00:00")).lidos).toBe(4);
  });

  // ---------- "coloca e tira, e o contador semanal contabiliza" ----------
  // O relato do dono sobre a web. Este teste já existiu aqui afirmando 3 —
  // eu tinha travado o defeito e dado a ele um nome que dizia o contrário.
  it("coloca e tira dá zero, com qualquer intervalo entre os dois", () => {
    const historia: Leitura[] = [
      { delta: 3, created_at: emSaoPaulo("2026-03-11T10:00:00") },
      { delta: -3, created_at: emSaoPaulo("2026-03-11T18:30:00") },
    ];
    expect(resumirSemana(historia, agora).lidos).toBe(0);
  });

  it("mas a devolução não apaga o dia da sequência", () => {
    const historia: Leitura[] = [
      { delta: 3, created_at: emSaoPaulo("2026-03-11T10:00:00") },
      { delta: -3, created_at: emSaoPaulo("2026-03-11T18:30:00") },
    ];
    expect(resumirSemana(historia, agora)).toMatchObject({ streak: 1, hojeLido: true });
  });

  it("a devolução desconta do total, e não só do próprio par", () => {
    const historia: Leitura[] = [
      { delta: 10, created_at: emSaoPaulo("2026-03-09T10:00:00") },
      { delta: -3, created_at: emSaoPaulo("2026-03-11T10:00:00") },
    ];
    expect(resumirSemana(historia, agora).lidos).toBe(7);
  });

  it("a barra nunca fica negativa", () => {
    const historia: Leitura[] = [{ delta: -9, created_at: emSaoPaulo("2026-03-11T10:00:00") }];
    expect(resumirSemana(historia, agora).lidos).toBe(0);
  });

  it("a devolução de uma semana não mexe na outra", () => {
    const historia: Leitura[] = [
      { delta: 5, created_at: emSaoPaulo("2026-03-04T10:00:00") },
      { delta: -5, created_at: emSaoPaulo("2026-03-11T10:00:00") },
    ];
    expect(resumirSemana(historia, new Date("2026-03-05T10:00:00")).lidos).toBe(5);
    expect(resumirSemana(historia, agora).lidos).toBe(0);
  });

  it("a semana e os dias que faltam vêm junto", () => {
    const r = resumirSemana([], agora);
    expect(r.semana).toBe("2026-03-09");
    expect(r.diasParaVirar).toBe(5);
  });

  it("história vazia não estoura e não inventa sequência", () => {
    expect(resumirSemana([], agora)).toMatchObject({ lidos: 0, streak: 0, hojeLido: false });
  });

  it("a sequência sai da mesma história", () => {
    const historia: Leitura[] = [
      { delta: 1, created_at: emSaoPaulo("2026-03-11T10:00:00") },
      { delta: 1, created_at: emSaoPaulo("2026-03-10T10:00:00") },
    ];
    expect(resumirSemana(historia, agora)).toMatchObject({ streak: 2, hojeLido: true });
  });
});

describe("o espaçamento da recarga", () => {
  beforeEach(() => esquecerRecargas());

  it("a primeira sempre vale", () => {
    expect(valeRecarregar("ana", 1_000)).toBe(true);
  });

  it("é por conta — trocar de conta não herda a espera da outra", () => {
    expect(valeRecarregar("ana", 0)).toBe(true);
    expect(valeRecarregar("bruno", 0)).toBe(true);
  });

  it("cinco minutos é o espaçamento", () => {
    expect(ESPACAMENTO_DA_RECARGA_MS).toBe(300_000);
  });
});

describe("o alvo da semana, lembrado", () => {
  beforeEach(() => esquecerRecargas());

  it("guarda o último alvo de cada conta", () => {
    expect(alvoLembrado("ana")).toBeNull();
    lembrarAlvo("ana", 40);
    lembrarAlvo("bruno", 12);
    lembrarAlvo("ana", 45);
    expect(alvoLembrado("ana")).toBe(45);
    expect(alvoLembrado("bruno")).toBe(12);
  });

  it("'não sei' não apaga o que se sabia", () => {
    lembrarAlvo("ana", 40);
    for (const vazio of [null, undefined, 0, -3, "", "abc", Number.NaN]) lembrarAlvo("ana", vazio);
    expect(alvoLembrado("ana")).toBe(40);
  });

  it("esquecer as recargas esquece os alvos junto", () => {
    lembrarAlvo("ana", 40);
    esquecerRecargas();
    expect(alvoLembrado("ana")).toBeNull();
  });
});
