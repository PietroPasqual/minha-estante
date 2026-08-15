import { describe, it, expect } from "vitest";
import { diasParaVirar } from "./meta";

// ---------- quanto tempo ainda resta na semana ----------
// A barra dizia só "12 / 30", e esse número significa coisas opostas na
// terça e no domingo. Estes testes guardam a outra metade.
//
// Os horários são LOCAIS de propósito — `new Date(2026, 7, 15, 12)` é
// meio-dia no relógio de quem roda. É o mesmo cuidado que o lib/datas.js
// registra: a conta antiga achava a segunda em horário local e formatava
// em UTC, e a semana trocava às 21h.
describe("os dias que faltam até a virada", () => {
  // 10/08/2026 é segunda; a virada seguinte é 17/08 à 1h
  const em = (...args) => diasParaVirar(new Date(...args));

  it("logo depois de virar, a semana inteira está pela frente", () => {
    expect(em(2026, 7, 10, 1, 0)).toBe(7);
    expect(em(2026, 7, 10, 9, 0)).toBe(7);
  });

  it("no sábado à tarde sobram dois dias", () => {
    expect(em(2026, 7, 15, 12)).toBe(2);
  });

  it("domingo à noite é o último dia, não zero", () => {
    expect(em(2026, 7, 16, 20)).toBe(1);
  });

  // ---------- a madrugada de domingo para segunda ----------
  // Este é o intervalo que a virada de 1h existe para proteger: já é
  // segunda no calendário, mas a semana da meta ainda é a de trás, e
  // quem está lendo ainda tem tempo.
  it("00:30 de segunda ainda pertence à semana que acaba", () => {
    expect(em(2026, 7, 17, 0, 30)).toBe(1);
  });

  it("nunca devolve negativo", () => {
    for (const h of [0, 1, 6, 12, 23]) {
      for (const d of [10, 11, 12, 13, 14, 15, 16]) {
        expect(em(2026, 7, d, h)).toBeGreaterThan(0);
      }
    }
  });

  // A conta anda para trás junto com o calendário: cada dia que passa
  // tira exatamente um do total, sem repetir nem pular.
  it("cai de um em um ao longo da semana", () => {
    const seq = [10, 11, 12, 13, 14, 15, 16].map((d) => em(2026, 7, d, 12));
    expect(seq).toEqual([7, 6, 5, 4, 3, 2, 1]);
  });

  // Vira o mês no meio do caminho: 31/08/2026 é segunda, então a semana
  // de 24/08 termina num dia que não existe se a conta for só `+7` no
  // número do dia sem deixar o Date normalizar.
  it("atravessa a virada de mês", () => {
    expect(diasParaVirar(new Date(2026, 7, 30, 12))).toBe(1); // domingo 30/08
    expect(diasParaVirar(new Date(2026, 7, 26, 12))).toBe(5); // quarta 26/08
  });
});
