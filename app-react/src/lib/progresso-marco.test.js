import { describe, it, expect } from "vitest";
import { progressoDoMarco, marcoDe, proximoMarco } from "./marcos";

// ---------- a fração é do DEGRAU, não do zero ----------
// `dias / proximoMarco` seria a conta óbvia e está errada: ela mede a
// distância desde o zero, e não desde onde a pessoa está. Quem tem 12
// dias já passou dos 10 — o que ele quer saber é o quanto andou dos 10
// para os 25, não que tem "48% de 25".
//
// A consequência aceita, e que é a certa: cruzar um marco RECOMEÇA o
// anel. Aos 9 dias ele está quase cheio; aos 10 ele zera. Isso não é
// perder progresso — é o degrau novo começando, e é o mesmo instante em
// que o app comemora (ver `cruzouMarco`).

describe("a fração é do degrau atual", () => {
  it("antes do primeiro marco, o piso é zero de verdade", () => {
    // ali a pessoa está mesmo começando do zero
    expect(progressoDoMarco(0).fracao).toBe(0);
    expect(progressoDoMarco(5).fracao).toBe(0.5);
    expect(progressoDoMarco(5).de).toBe(0);
    expect(progressoDoMarco(5).ate).toBe(10);
  });

  it("no meio de um degrau, mede a partir do degrau", () => {
    // 12 dias: andou 2 dos 15 que separam 10 de 25
    const p = progressoDoMarco(12);
    expect(p.de).toBe(10);
    expect(p.ate).toBe(25);
    expect(p.faltam).toBe(13);
    expect(p.fracao).toBeCloseTo(2 / 15, 5);
  });

  it("em cima de um marco, o anel recomeça", () => {
    const p = progressoDoMarco(10);
    expect(p.de).toBe(10);
    expect(p.ate).toBe(25);
    expect(p.fracao).toBe(0);
    // e o de véspera está quase cheio — é o par que mostra o recomeço
    expect(progressoDoMarco(9).fracao).toBeCloseTo(0.9, 5);
  });

  it("nunca passa de um, em degrau nenhum", () => {
    for (const d of [0, 1, 9, 10, 24, 25, 49, 50, 99, 100, 799, 800, 5000]) {
      const f = progressoDoMarco(d).fracao;
      expect(f).toBeGreaterThanOrEqual(0);
      expect(f).toBeLessThanOrEqual(1);
    }
  });

  it("`faltam` bate com o que o cabeçalho já dizia no tooltip", () => {
    // o mesmo número, agora visível na tela e não só no `title`
    for (const d of [0, 3, 12, 26, 130]) {
      expect(progressoDoMarco(d).faltam).toBe(proximoMarco(d) - d);
    }
  });

  it("`de` e `ate` são os marcos, sem recalcular por fora", () => {
    for (const d of [0, 7, 10, 33, 512]) {
      expect(progressoDoMarco(d).de).toBe(marcoDe(d));
      expect(progressoDoMarco(d).ate).toBe(proximoMarco(d));
    }
  });

  // O número vem do banco. Um valor estranho não pode virar um anel
  // desenhado para fora de si mesmo.
  it("aguenta lixo sem devolver lixo", () => {
    for (const d of [null, undefined, NaN, -5, "abc"]) {
      const p = progressoDoMarco(d);
      expect(p.fracao).toBe(0);
      expect(p.faltam).toBe(10);
      expect(Number.isFinite(p.ate)).toBe(true);
    }
  });

  it("número em texto funciona, como no resto do arquivo", () => {
    expect(progressoDoMarco("12").fracao).toBeCloseTo(2 / 15, 5);
  });
});
