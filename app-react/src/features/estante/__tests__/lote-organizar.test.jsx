import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent } from "@testing-library/react";
import { useStore } from "../../../store/useStore";
import BarraSelecao from "../BarraSelecao";

// ---------- organizar as marcadas: pasta e #tag ----------
// Juntar quatro temporadas importadas numa pasta era abrir e salvar o
// formulário quatro vezes.
beforeEach(() =>
  useStore.setState({
    selecionadas: ["a", "b"],
    obras: [
      { id: "a", name: "AoT S1", tags: ["acao"] },
      { id: "b", name: "AoT S2", tags: [] },
    ],
    colecoes: [{ nome: "Attack on Titan" }],
    aplicarEmLote: vi.fn(),
    etiquetarEmLote: vi.fn(),
  })
);
afterEach(cleanup);

describe("a barra de seleção organiza as marcadas", () => {
  it("“Pasta…” põe todas na pasta escolhida", async () => {
    render(<BarraSelecao />);
    fireEvent.click(screen.getByRole("button", { name: "Pasta…" }));
    const campo = await screen.findByLabelText("Pasta para as obras marcadas");
    fireEvent.change(campo, { target: { value: "Attack on Titan" } });
    fireEvent.click(screen.getByRole("button", { name: "Aplicar" }));
    expect(useStore.getState().aplicarEmLote).toHaveBeenCalledWith(
      { serie: "Attack on Titan" },
      "campo Pasta"
    );
  });

  it("“#Tag…” etiqueta todas", async () => {
    render(<BarraSelecao />);
    fireEvent.click(screen.getByRole("button", { name: "#Tag…" }));
    fireEvent.change(await screen.findByLabelText("Tag para as obras marcadas"), {
      target: { value: "#shounen" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Aplicar" }));
    expect(useStore.getState().etiquetarEmLote).toHaveBeenCalledWith("#shounen");
  });
});
