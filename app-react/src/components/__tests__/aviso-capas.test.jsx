import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent } from "@testing-library/react";
import { _reiniciar } from "../../lib/armazenamento";
import { useStore } from "../../store/useStore";
import AvisoCapas from "../AvisoCapas";

// ---------- capas faltando, avisadas onde a falta aparece ----------
const sem = (id) => ({ id, name: "Obra " + id, cover_url: null, tags: [] });
const com = (id) => ({ id, name: "Obra " + id, cover_url: "https://x.test/c.jpg", tags: [] });

beforeEach(() => {
  _reiniciar();
  localStorage.clear();
  useStore.setState({ capasQuebradas: {}, preenchendoCapas: null, preencherCapas: vi.fn() });
});
afterEach(cleanup);

describe("AvisoCapas", () => {
  it("a partir de três obras sem capa, oferece buscar", () => {
    useStore.setState({ obras: [sem("1"), sem("2"), sem("3"), com("4")] });
    render(<AvisoCapas />);
    expect(screen.getByText(/3 obras estão sem capa/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Buscar capas" }));
    expect(useStore.getState().preencherCapas).toHaveBeenCalled();
  });

  it("com menos de três, não diz nada", () => {
    useStore.setState({ obras: [sem("1"), sem("2"), com("3")] });
    const { container } = render(<AvisoCapas />);
    expect(container.innerHTML).toBe("");
  });

  it("o ✕ cala o aviso neste aparelho", () => {
    useStore.setState({ obras: [sem("1"), sem("2"), sem("3")] });
    render(<AvisoCapas />);
    fireEvent.click(screen.getByRole("button", { name: "Não avisar mais sobre capas" }));
    expect(screen.queryByText(/sem capa/)).toBeNull();
    cleanup();
    render(<AvisoCapas />);
    expect(screen.queryByText(/sem capa/)).toBeNull();
  });

  it("durante a busca, mostra o andamento", () => {
    useStore.setState({ obras: [sem("1")], preenchendoCapas: { feitas: 2, total: 9 } });
    render(<AvisoCapas />);
    expect(screen.getByText(/Procurando capas: 2 de 9/)).toBeTruthy();
  });
});
