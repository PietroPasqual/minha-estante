import { describe, it, expect } from "vitest";
import { porMesDeLeitura } from "./streak";

const ler = (dia, delta) => ({ delta, created_at: `${dia}T12:00:00.000Z` });

describe("as leituras agrupadas por mês", () => {
  it("devolve sempre a janela inteira, do mais antigo ao mais novo", () => {
    const m = porMesDeLeitura([], 6, "2026-08-06");
    expect(m.map((x) => x.mes)).toEqual([
      "2026-03",
      "2026-04",
      "2026-05",
      "2026-06",
      "2026-07",
      "2026-08",
    ]);
    expect(m[m.length - 1].atual).toBe(true);
    expect(m.filter((x) => x.atual)).toHaveLength(1);
  });

  // O ponto de existir esta função em vez de reusar `historico.porMes`:
  // aquela OMITE mês vazio. Num gráfico de seis meses, quatro colunas
  // escondem justamente o buraco que a pessoa quer ver.
  it("mês sem leitura entra com zero em vez de sumir", () => {
    const m = porMesDeLeitura([ler("2026-04-10", 5)], 6, "2026-08-06");
    expect(m).toHaveLength(6);
    expect(m.find((x) => x.mes === "2026-04").total).toBe(5);
    expect(m.find((x) => x.mes === "2026-06").total).toBe(0);
  });

  it("soma os deltas do mês e conta os dias distintos", () => {
    const m = porMesDeLeitura(
      [ler("2026-07-01", 3), ler("2026-07-01", 4), ler("2026-07-20", 10)],
      6,
      "2026-08-06"
    );
    const jul = m.find((x) => x.mes === "2026-07");
    expect(jul.total).toBe(17);
    // duas leituras no mesmo dia contam UM dia — é o que separa
    // "virei a noite" de "li todo dia"
    expect(jul.dias).toBe(2);
  });

  it("recuar o capítulo não conta como leitura", () => {
    const m = porMesDeLeitura([ler("2026-07-01", 5), ler("2026-07-02", -3)], 6, "2026-08-06");
    const jul = m.find((x) => x.mes === "2026-07");
    expect(jul.total).toBe(5);
    expect(jul.dias).toBe(1);
  });

  it("leitura fora da janela fica de fora", () => {
    const m = porMesDeLeitura([ler("2025-12-10", 40)], 6, "2026-08-06");
    expect(m.every((x) => x.total === 0)).toBe(true);
  });

  // ---------- a virada de ano ----------
  it("atravessa o Ano-Novo sem pular mês", () => {
    const m = porMesDeLeitura([ler("2025-12-10", 9)], 6, "2026-02-15");
    expect(m.map((x) => x.mes)).toEqual([
      "2025-09",
      "2025-10",
      "2025-11",
      "2025-12",
      "2026-01",
      "2026-02",
    ]);
    expect(m.find((x) => x.mes === "2025-12").total).toBe(9);
    // o ano vem junto para a tela poder desambiguar "dez" de "jan"
    expect(m[0].ano).toBe(2025);
    expect(m[m.length - 1].ano).toBe(2026);
  });

  // A conta é feita em (ano, mês) inteiros de propósito: `setMonth` em
  // 31 de março cai em 3 de março, porque fevereiro não tem dia 31 —
  // e o gráfico mostraria fevereiro duas vezes e pularia um mês.
  it("mês de 31 dias não escorrega para o mês seguinte", () => {
    const m = porMesDeLeitura([], 3, "2026-03-31");
    expect(m.map((x) => x.mes)).toEqual(["2026-01", "2026-02", "2026-03"]);
  });

  it("dezembro olhando para trás não vira ano negativo", () => {
    const m = porMesDeLeitura([], 14, "2026-01-05");
    expect(m[0].mes).toBe("2024-12");
    expect(m[0].label).toBe("dez");
  });

  it("aguenta lista vazia, nula e lixo", () => {
    expect(porMesDeLeitura(null, 3, "2026-08-06")).toHaveLength(3);
    expect(porMesDeLeitura(undefined, 3, "2026-08-06").every((x) => x.total === 0)).toBe(true);
    const m = porMesDeLeitura(
      [{ delta: "x", created_at: "2026-08-01T00:00:00Z" }],
      3,
      "2026-08-06"
    );
    expect(m.every((x) => x.total === 0)).toBe(true);
  });
});
