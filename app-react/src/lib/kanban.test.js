import { describe, it, expect } from "vitest";
import { colunaNoPonto, pontoDoArraste } from "./kanban";

const r = (l, t, w, h) => ({ left: l, top: t, right: l + w, bottom: t + h });

// as três colunas do quadro, lado a lado, como no navegador
const COLUNAS = [
  { col: "comecar", rect: r(246, 624, 255, 180) },
  { col: "lendo", rect: r(513, 624, 254, 180) },
  { col: "finalizado", rect: r(779, 624, 255, 180) },
];

describe("coluna onde o cartão foi solto", () => {
  it("acha a coluna sob o ponto", () => {
    expect(colunaNoPonto(907, 684, COLUNAS)).toBe("finalizado");
    expect(colunaNoPonto(600, 700, COLUNAS)).toBe("lendo");
  });

  it("a borda ainda conta como dentro", () => {
    expect(colunaNoPonto(779, 624, COLUNAS)).toBe("finalizado");
    expect(colunaNoPonto(1034, 804, COLUNAS)).toBe("finalizado");
  });

  it("soltar no vão entre colunas não muda nada", () => {
    expect(colunaNoPonto(505, 700, COLUNAS)).toBeNull();
  });

  it("soltar fora do quadro não muda nada", () => {
    expect(colunaNoPonto(907, 200, COLUNAS)).toBeNull();
    expect(colunaNoPonto(50, 700, COLUNAS)).toBeNull();
  });

  it("sem coordenadas, não inventa coluna", () => {
    expect(colunaNoPonto(undefined, 700, COLUNAS)).toBeNull();
    expect(colunaNoPonto(NaN, NaN, COLUNAS)).toBeNull();
    expect(colunaNoPonto(907, 684, [])).toBeNull();
  });
});

describe("ponto do fim do arraste", () => {
  it("prefere o evento nativo", () => {
    expect(pontoDoArraste({ clientX: 10, clientY: 20 }, { point: { x: 999, y: 999 } })).toEqual({
      x: 10,
      y: 20,
    });
  });

  it("cai no toque quando o evento não traz clientX", () => {
    expect(pontoDoArraste({ changedTouches: [{ clientX: 5, clientY: 6 }] }, null)).toEqual({
      x: 5,
      y: 6,
    });
  });

  it("por último, usa o ponto do Motion", () => {
    expect(pontoDoArraste({}, { point: { x: 7, y: 8 } })).toEqual({ x: 7, y: 8 });
  });

  it("zero é coordenada válida, não ausência", () => {
    expect(pontoDoArraste({ clientX: 0, clientY: 0 }, { point: { x: 50, y: 50 } })).toEqual({
      x: 0,
      y: 0,
    });
  });
});
