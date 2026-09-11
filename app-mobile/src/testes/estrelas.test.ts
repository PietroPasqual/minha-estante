import { NOTA_MAXIMA, PASSO, preenchimentoDe, rotuloDaNota } from "@/componentes/Estrelas";

describe("o preenchimento de cada estrela", () => {
  it.each([
    [0, [0, 0, 0, 0, 0]],
    [0.5, [0.5, 0, 0, 0, 0]],
    [1, [1, 0, 0, 0, 0]],
    [3.5, [1, 1, 1, 0.5, 0]],
    [5, [1, 1, 1, 1, 1]],
  ])("nota %s desenha %s", (nota, esperado) => {
    const desenhado = [1, 2, 3, 4, 5].map((p) => preenchimentoDe(nota as number, p));
    expect(desenhado).toEqual(esperado);
  });

  it("nota acima do máximo não estoura a quinta estrela", () => {
    expect(preenchimentoDe(9, 5)).toBe(1);
  });

  it("nota negativa não preenche nada", () => {
    expect([1, 2, 3, 4, 5].map((p) => preenchimentoDe(-1, p))).toEqual([0, 0, 0, 0, 0]);
  });
});

describe("o rótulo da nota", () => {
  it("sem nota é dito, e não desenhado como zero", () => {
    expect(rotuloDaNota(null)).toBe("sem nota");
    expect(rotuloDaNota(undefined)).toBe("sem nota");
  });

  it("a nota aparece com o máximo junto — 4 sozinho não diz de quanto", () => {
    expect(rotuloDaNota(4)).toBe("4 de 5");
    expect(rotuloDaNota(3.5)).toBe("3.5 de 5");
  });

  it("zero é uma nota, e não a ausência dela", () => {
    expect(rotuloDaNota(0)).toBe("0 de 5");
  });

  it("o passo é meio ponto, como na web", () => {
    expect(PASSO).toBe(0.5);
    expect(NOTA_MAXIMA).toBe(5);
  });
});
