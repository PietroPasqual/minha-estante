import {
  ESTRELAS,
  NOTA_MAXIMA,
  PASSO,
  preenchimentoDe,
  rotuloDaNota,
} from "@/componentes/Estrelas";

// ---------- cinco estrelas, dez pontos ----------
// Cada METADE vale um ponto, que é o que o `components/Estrelas.jsx` da web
// desenha e o que `obras_rating_check` permite. A primeira versão disto
// gravava 0,5 a 5,0 — quem desse 4 estrelas no app veria 2 na web, e 4 na
// web viraria 5 cheias no app. Nada estourava: os dois lados só mostravam a
// nota errada da mesma linha.
describe("o preenchimento de cada estrela", () => {
  const desenho = (nota: number) =>
    Array.from({ length: ESTRELAS }, (_, i) => preenchimentoDe(nota, i + 1));

  it.each([
    [0, [0, 0, 0, 0, 0]],
    [1, [0.5, 0, 0, 0, 0]],
    [2, [1, 0, 0, 0, 0]],
    [3, [1, 0.5, 0, 0, 0]],
    [7, [1, 1, 1, 0.5, 0]],
    [8, [1, 1, 1, 1, 0]],
    [10, [1, 1, 1, 1, 1]],
  ])("nota %s desenha %s", (nota, esperado) => {
    expect(desenho(nota as number)).toEqual(esperado);
  });

  it("nota acima do máximo não estoura a quinta estrela", () => {
    expect(preenchimentoDe(99, ESTRELAS)).toBe(1);
  });

  it("nota negativa não preenche nada", () => {
    expect(desenho(-1)).toEqual([0, 0, 0, 0, 0]);
  });

  // Quatro estrelas cheias é 8, e não 4. É o par que estava trocado.
  it("quatro estrelas cheias valem 8 pontos", () => {
    expect(desenho(8).filter((p) => p === 1)).toHaveLength(4);
    expect(desenho(4).filter((p) => p === 1)).toHaveLength(2);
  });
});

describe("a escala", () => {
  it("são cinco estrelas para dez pontos, de um em um", () => {
    expect(ESTRELAS).toBe(5);
    expect(NOTA_MAXIMA).toBe(10);
    expect(PASSO).toBe(1);
    expect(ESTRELAS * 2).toBe(NOTA_MAXIMA);
  });
});

describe("o rótulo da nota", () => {
  it("sem nota é dito, e não desenhado como zero", () => {
    expect(rotuloDaNota(null)).toBe("sem nota");
    expect(rotuloDaNota(undefined)).toBe("sem nota");
  });

  it("a nota aparece com o máximo junto — 8 sozinho não diz de quanto", () => {
    expect(rotuloDaNota(8)).toBe("8 de 10");
  });

  it("zero é uma nota, e não a ausência dela", () => {
    expect(rotuloDaNota(0)).toBe("0 de 10");
  });
});
