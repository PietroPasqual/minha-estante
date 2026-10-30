import { describe, it, expect, beforeEach } from "vitest";
import { _reiniciar } from "./armazenamento";
import {
  filaConta,
  filaGravar,
  filaLer,
  filaPresas,
  filaLiberarPresas,
  filaDescartarPresas,
} from "./fila";

// ---------- a saída visível da quarentena ----------
const op = (opId, extra = {}) => ({ opId, t: "update", id: "o" + opId, userId: "u1", ...extra });

beforeEach(() => {
  _reiniciar();
  localStorage.clear();
  filaConta("u1");
  filaGravar(
    [
      op("1", { quarentena: true, tentativas: 7 }),
      op("2"),
      op("3", { quarentena: true, userId: "outra" }),
    ],
    "u1"
  );
});

describe("as operações presas na quarentena", () => {
  it("conta só as da própria conta", () => {
    expect(filaPresas("u1")).toBe(1);
  });

  it("“Tentar de novo” devolve ao ciclo, zerando as tentativas", () => {
    filaLiberarPresas("u1");
    const a = filaLer("u1").find((o) => o.opId === "1");
    expect(a.quarentena).toBe(false);
    expect(a.tentativas).toBe(0);
    expect(filaPresas("u1")).toBe(0);
  });

  it("“Descartar” tira só as presas desta conta, e nada mais", () => {
    filaDescartarPresas("u1");
    expect(
      filaLer("u1")
        .map((o) => o.opId)
        .sort()
    ).toEqual(["2", "3"]);
  });
});
