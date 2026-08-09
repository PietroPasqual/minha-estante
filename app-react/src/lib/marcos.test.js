import { describe, it, expect } from "vitest";
import { escadaAte, marcoDe, proximoMarco, nivelDe, cruzouMarco, NIVEL_MAXIMO } from "./marcos";

// ---------- a escada pedida ----------
// 10, 25, 50, e daí dobrando: 100, 200, 400, 800, 1600...
// O começo não dobra de propósito — no início a sequência é frágil, e
// com a duplicação pura a primeira comemoração levaria mais de três
// meses.

describe("a escada de marcos", () => {
  it("é a que foi pedida", () => {
    expect(escadaAte(1600)).toEqual([10, 25, 50, 100, 200, 400, 800, 1600]);
  });

  it("não tem fim: continua dobrando", () => {
    expect(escadaAte(6400).slice(-3)).toEqual([1600, 3200, 6400]);
  });

  it("com sequência curta, ainda não há degrau nenhum", () => {
    expect(escadaAte(9)).toEqual([]);
  });
});

describe("o marco alcançado", () => {
  // Zero e não `null`: a tela precisa de um número para comparar, e quem
  // tem 9 dias realmente não conquistou nada ainda.
  it("antes do primeiro degrau é zero", () => {
    for (const d of [0, 1, 9]) expect(marcoDe(d)).toBe(0);
  });

  it("no degrau exato, é o próprio degrau", () => {
    expect(marcoDe(10)).toBe(10);
    expect(marcoDe(50)).toBe(50);
    expect(marcoDe(1600)).toBe(1600);
  });

  it("entre degraus, é o de trás", () => {
    expect(marcoDe(24)).toBe(10);
    expect(marcoDe(99)).toBe(50);
    expect(marcoDe(1599)).toBe(800);
  });

  it("lixo na entrada vira zero em vez de quebrar", () => {
    for (const v of [null, undefined, "", NaN, "abc"]) expect(marcoDe(v)).toBe(0);
  });
});

describe("o próximo degrau", () => {
  it("de quem ainda não chegou ao primeiro é o primeiro", () => {
    expect(proximoMarco(0)).toBe(10);
    expect(proximoMarco(9)).toBe(10);
  });

  it("segue a escada nos degraus curtos", () => {
    expect(proximoMarco(10)).toBe(25);
    expect(proximoMarco(25)).toBe(50);
    expect(proximoMarco(50)).toBe(100);
  });

  it("e dobra depois disso", () => {
    expect(proximoMarco(100)).toBe(200);
    expect(proximoMarco(1600)).toBe(3200);
  });

  // Sem isto, quem chegasse ao fim de uma lista escrita à mão ficaria
  // sem próximo degrau para sempre — e ninguém perceberia.
  it("nunca acaba", () => {
    let n = 5;
    for (let i = 0; i < 40; i++) {
      const p = proximoMarco(n);
      expect(p, `parou de crescer em ${n}`).toBeGreaterThan(n);
      n = p;
    }
    expect(n).toBeGreaterThan(1e6);
  });
});

describe("o nível que a tela pinta", () => {
  it("é a posição na escada", () => {
    expect(nivelDe(9)).toBe(0);
    expect(nivelDe(10)).toBe(1);
    expect(nivelDe(25)).toBe(2);
    expect(nivelDe(50)).toBe(3);
    expect(nivelDe(100)).toBe(4);
  });

  // Ao contrário da escada, o nível tem teto: passar dele geraria uma
  // classe CSS que não existe, e a chama voltaria ao normal justamente
  // em quem mais leu.
  it("tem teto, e não passa dele", () => {
    expect(nivelDe(1600)).toBe(NIVEL_MAXIMO);
    expect(nivelDe(100000)).toBe(NIVEL_MAXIMO);
    expect(nivelDe(1e9)).toBe(NIVEL_MAXIMO);
  });
});

// ---------- a comemoração é no momento da mudança ----------
// Foi o que o usuário escolheu: anima quando o marco é cruzado, não toda
// vez que o app abre estando acima dele. Por isso a pergunta compara o
// ANTES com o DEPOIS, em vez de olhar só o número de hoje.
describe("cruzar um degrau", () => {
  it("de 9 para 10 cruza o primeiro", () => {
    expect(cruzouMarco(9, 10)).toBe(10);
  });

  it("ficar no mesmo degrau não cruza nada", () => {
    expect(cruzouMarco(10, 11)).toBe(0);
    expect(cruzouMarco(24, 24)).toBe(0);
  });

  // Voltar não comemora: quem perdeu a sequência e recomeça não cruza
  // de novo o que já tinha.
  it("cair de degrau não cruza", () => {
    expect(cruzouMarco(100, 1)).toBe(0);
  });

  // Importar um backup, ou um dia acertar o relógio, pode pular vários
  // degraus de uma vez. O que se comemora é o MAIOR alcançado, não uma
  // fila de animações.
  it("pular vários degraus comemora o maior", () => {
    expect(cruzouMarco(5, 220)).toBe(200);
  });
});
