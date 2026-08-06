import { describe, it, expect } from "vitest";
import { diaLocal, somarDias, segundaDaSemana } from "./datas";

// Os testes constroem as datas por COMPONENTES locais (new Date(ano,
// mês, dia, hora)), então valem em qualquer fuso — inclusive no CI, que
// roda em UTC e onde o defeito original era invisível.

describe("diaLocal", () => {
  it("devolve o dia do relógio de quem está usando", () => {
    expect(diaLocal(new Date(2026, 7, 5, 23, 30))).toBe("2026-08-05");
    expect(diaLocal(new Date(2026, 7, 5, 0, 5))).toBe("2026-08-05");
  });

  // O defeito que motivou o arquivo: às 23h30 no Brasil, o
  // toISOString().slice(0,10) já dizia dia 6.
  it("não pula para o dia seguinte à noite", () => {
    const noite = new Date(2026, 7, 5, 23, 30);
    expect(diaLocal(noite)).toBe("2026-08-05");
    expect(diaLocal(noite)).not.toBe(
      noite.toISOString().slice(0, 10) === "2026-08-06" ? "2026-08-06" : ""
    );
  });

  it("mês e dia sempre com dois dígitos", () => {
    expect(diaLocal(new Date(2026, 0, 9, 10))).toBe("2026-01-09");
  });

  it("aceita texto ISO", () => {
    const iso = new Date(2026, 7, 5, 15, 0).toISOString();
    expect(diaLocal(iso)).toBe("2026-08-05");
  });

  it("data impossível de ler devolve o começo do texto, sem NaN na tela", () => {
    expect(diaLocal("2026-08-05 sei lá")).toBe("2026-08-05");
    expect(diaLocal("banana")).toBe("banana");
  });
});

describe("somarDias", () => {
  it("anda para frente e para trás", () => {
    expect(somarDias("2026-08-05", 1)).toBe("2026-08-06");
    expect(somarDias("2026-08-05", -1)).toBe("2026-08-04");
    expect(somarDias("2026-08-05", 0)).toBe("2026-08-05");
  });

  it("vira o mês e o ano", () => {
    expect(somarDias("2026-08-31", 1)).toBe("2026-09-01");
    expect(somarDias("2026-01-01", -1)).toBe("2025-12-31");
    expect(somarDias("2024-02-28", 1)).toBe("2024-02-29"); // bissexto
  });

  // Ancorado ao meio-dia: somar 24h em cima da meia-noite erra na virada
  // do horário de verão, quando o dia tem 23 ou 25 horas.
  it("atravessa uma semana inteira sem se perder", () => {
    let d = "2026-10-15";
    for (let i = 0; i < 7; i++) d = somarDias(d, 1);
    expect(d).toBe("2026-10-22");
  });

  it("entrada estragada volta como veio", () => {
    expect(somarDias("banana", 1)).toBe("banana");
  });
});

describe("segundaDaSemana", () => {
  it("acha a segunda de qualquer dia da semana", () => {
    // 2026-08-03 é uma segunda-feira
    expect(segundaDaSemana(new Date(2026, 7, 3, 10))).toBe("2026-08-03");
    expect(segundaDaSemana(new Date(2026, 7, 5, 10))).toBe("2026-08-03");
    expect(segundaDaSemana(new Date(2026, 7, 9, 10))).toBe("2026-08-03"); // domingo
  });

  // O defeito de verdade: a conta achava a segunda em horário local e
  // formatava em UTC. Entre 21h e meia-noite a chave mudava no meio da
  // semana, a meta zerava na tela, e o que fosse lido nesse intervalo
  // era gravado numa chave que sumia na manhã seguinte.
  it("a chave da semana NÃO muda conforme a hora do dia", () => {
    const manha = segundaDaSemana(new Date(2026, 7, 3, 10, 0));
    const noite = segundaDaSemana(new Date(2026, 7, 3, 21, 30));
    const outraNoite = segundaDaSemana(new Date(2026, 7, 5, 22, 10));
    expect(noite).toBe(manha);
    expect(outraNoite).toBe(manha);
  });
});
