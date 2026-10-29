import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent } from "@testing-library/react";
import { useStore } from "../../store/useStore";
import AvisoPresas from "../AvisoPresas";

beforeEach(() =>
  useStore.setState({
    presasNaFila: 2,
    tentarPresasDeNovo: vi.fn(),
    descartarPresas: vi.fn(),
  })
);
afterEach(cleanup);

describe("o aviso das alterações recusadas", () => {
  it("diz quantas são e oferece tentar de novo", () => {
    render(<AvisoPresas />);
    expect(screen.getByText(/2 alterações feitas sem conexão/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(useStore.getState().tentarPresasDeNovo).toHaveBeenCalled();
  });

  it("descartar pede um segundo toque", () => {
    render(<AvisoPresas />);
    fireEvent.click(screen.getByRole("button", { name: "Descartar" }));
    expect(useStore.getState().descartarPresas).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Confirmar descarte" }));
    expect(useStore.getState().descartarPresas).toHaveBeenCalled();
  });
});
