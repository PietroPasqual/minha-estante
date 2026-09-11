import { agruparPorDia, interpretarTotal, porExtenso } from "@/nucleo/historico";

const em = (local: string) => new Date(local).toISOString();

// ---------- o histórico é por DIA, e não por toque ----------
// Ler 12 capítulos numa tarde vira doze linhas idênticas, e a lista deixa
// de contar a história.
describe("o histórico da obra", () => {
  it("junta as leituras do mesmo dia numa linha", () => {
    expect(
      agruparPorDia([
        { delta: 3, created_at: em("2026-03-11T10:00:00") },
        { delta: 9, created_at: em("2026-03-11T22:00:00") },
      ])
    ).toEqual([{ dia: "2026-03-11", total: 12 }]);
  });

  it("o dia mais recente vem primeiro", () => {
    const dias = agruparPorDia([
      { delta: 1, created_at: em("2026-03-09T10:00:00") },
      { delta: 1, created_at: em("2026-03-11T10:00:00") },
      { delta: 1, created_at: em("2026-03-10T10:00:00") },
    ]);
    expect(dias.map((d) => d.dia)).toEqual(["2026-03-11", "2026-03-10", "2026-03-09"]);
  });

  it("a devolução se resolve dentro do dia dela", () => {
    expect(
      agruparPorDia([
        { delta: 5, created_at: em("2026-03-11T10:00:00") },
        { delta: -2, created_at: em("2026-03-11T20:00:00") },
      ])
    ).toEqual([{ dia: "2026-03-11", total: 3 }]);
  });

  it("um dia que só teve devolução não vira linha de leitura", () => {
    expect(
      agruparPorDia([
        { delta: 3, created_at: em("2026-03-10T10:00:00") },
        { delta: -3, created_at: em("2026-03-11T10:00:00") },
      ])
    ).toEqual([{ dia: "2026-03-10", total: 3 }]);
  });

  // O dia é o do relógio de quem lê: uma leitura das 22h em São Paulo cai
  // no dia seguinte em UTC, e a linha apareceria com a data de amanhã.
  it("a leitura da noite fica no dia em que ela aconteceu", () => {
    expect(agruparPorDia([{ delta: 1, created_at: em("2026-03-11T22:30:00") }])[0]?.dia).toBe(
      "2026-03-11"
    );
  });

  it("lista vazia não estoura", () => {
    expect(agruparPorDia([])).toEqual([]);
  });
});

describe("a data por extenso", () => {
  it("hoje é dito por nome", () => {
    expect(porExtenso("2026-03-11", "2026-03-11")).toBe("hoje");
  });

  it("no mesmo ano o ano some", () => {
    expect(porExtenso("2026-03-09", "2026-03-11")).toBe("9 de mar");
  });

  it("em outro ano o ano aparece — senão dezembro vira ontem", () => {
    expect(porExtenso("2025-12-30", "2026-03-11")).toBe("30 de dez de 2025");
  });
});

// ---------- campo vazio apaga o total, e não grava zero ----------
// "0 capítulos no total" é uma obra que não existe. Quem limpa o campo está
// dizendo "não sei o total", que é nulo.
describe("o capítulo final digitado", () => {
  it.each([
    ["", null],
    ["   ", null],
    ["0", null],
    ["-5", null],
    ["abc", null],
    ["300", 300],
    ["1,5", 1.5],
    ["1.5", 1.5],
    [" 42 ", 42],
  ])("%s vira %s", (texto, esperado) => {
    expect(interpretarTotal(texto as string)).toBe(esperado);
  });
});
