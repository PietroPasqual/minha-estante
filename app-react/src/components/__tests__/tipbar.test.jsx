import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { render, cleanup, screen, fireEvent } from "@testing-library/react";
import { DICAS } from "../../lib/guia";
import Tipbar from "../Tipbar";

// ---------- trocar de dica sem perder todas ----------
// O ✕ desliga as dicas para sempre. Quem só não queria AQUELA dica não
// tinha outra saída, e perdia as outras junto.
beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe("Tipbar", () => {
  it("“Próxima dica” troca o texto e mantém a faixa", () => {
    render(<Tipbar />);
    const antes = document.querySelector(".tipbar > span").textContent;
    fireEvent.click(screen.getByRole("button", { name: "Próxima dica" }));
    const depois = document.querySelector(".tipbar > span").textContent;
    expect(DICAS.length).toBeGreaterThan(1);
    expect(depois).not.toBe(antes);
    expect(localStorage.getItem("estante:dicas-off")).toBeNull();
  });

  it("o ✕ continua desligando as dicas de vez", () => {
    render(<Tipbar />);
    fireEvent.click(screen.getByRole("button", { name: "Não mostrar mais dicas" }));
    expect(document.querySelector(".tipbar")).toBeNull();
    expect(localStorage.getItem("estante:dicas-off")).toBe("1");
  });
});
