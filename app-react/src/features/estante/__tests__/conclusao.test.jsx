import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor } from "@testing-library/react";
import { useStore } from "../../../store/useStore";
import { CONFIRMADO } from "../../../lib/resultado-gravacao";
import ConclusaoModal from "../ConclusaoModal";

// ---------- terminou: nota e resenha num passo só ----------
const obra = { id: "o1", name: "Monster", status: "finalizado", rating: null, resenha: null };

beforeEach(() =>
  useStore.setState({
    obras: [obra],
    conclusaoObra: obra,
    salvarCampos: vi.fn(async () => CONFIRMADO),
    salvarResenha: vi.fn(async () => CONFIRMADO),
    mostrarToast: vi.fn(),
  })
);
afterEach(cleanup);

describe("o passo de conclusão", () => {
  it("grava a nota e a resenha juntas, e fecha", async () => {
    render(<ConclusaoModal />);
    fireEvent.click(screen.getByRole("button", { name: "Nota 9" }));
    fireEvent.change(screen.getByLabelText(/Resenha/), {
      target: { value: "Um dos melhores thrillers." },
    });
    fireEvent.click(screen.getByLabelText("Contém spoiler"));
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(useStore.getState().conclusaoObra).toBeNull());
    expect(useStore.getState().salvarCampos).toHaveBeenCalledWith("o1", { rating: 9 }, "nota");
    expect(useStore.getState().salvarResenha).toHaveBeenCalledWith("o1", {
      resenha: "Um dos melhores thrillers.",
      resenha_spoiler: true,
    });
  });

  it("“Agora não” fecha sem gravar nada", () => {
    render(<ConclusaoModal />);
    fireEvent.click(screen.getByRole("button", { name: "Agora não" }));
    expect(useStore.getState().conclusaoObra).toBeNull();
    expect(useStore.getState().salvarCampos).not.toHaveBeenCalled();
  });
});
