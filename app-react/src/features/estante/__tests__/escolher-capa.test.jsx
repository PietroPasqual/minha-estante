import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor } from "@testing-library/react";

const buscarSugestoes = vi.hoisted(() => vi.fn());
vi.mock("../../../services/capitulosService", () => ({
  buscarSugestoes: (...a) => buscarSugestoes(...a),
}));

import EscolherCapa from "../EscolherCapa";

// ---------- escolher a capa entre as encontradas ----------
beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe("EscolherCapa", () => {
  it("mostra até quatro capas distintas e usa a escolhida", async () => {
    buscarSugestoes.mockResolvedValue([
      { capa: "https://x.test/1.jpg" },
      { capa: "https://x.test/1.jpg" },
      { capa: null },
      { capa: "https://x.test/2.jpg" },
      { capa: "https://x.test/3.jpg" },
      { capa: "https://x.test/4.jpg" },
      { capa: "https://x.test/5.jpg" },
    ]);
    const aoEscolher = vi.fn();
    render(<EscolherCapa nome="Berserk" tipo="manga" atual="" aoEscolher={aoEscolher} />);
    fireEvent.click(screen.getByRole("button", { name: "Escolher entre capas encontradas" }));
    await waitFor(() =>
      expect(screen.getAllByRole("button", { name: /Usar a capa/ })).toHaveLength(4)
    );
    fireEvent.click(screen.getByRole("button", { name: "Usar a capa 2" }));
    expect(aoEscolher).toHaveBeenCalledWith("https://x.test/2.jpg");
    expect(buscarSugestoes).toHaveBeenCalledWith("Berserk", "manga", 8);
  });

  it("sem nome, pede o nome; sem capa nenhuma, diz o que fazer", async () => {
    const { rerender } = render(
      <EscolherCapa nome="" tipo="manga" atual="" aoEscolher={vi.fn()} />
    );
    fireEvent.click(screen.getByRole("button", { name: "Escolher entre capas encontradas" }));
    expect(screen.getByText("Digite o nome primeiro.")).toBeTruthy();
    buscarSugestoes.mockResolvedValue([{ capa: null }]);
    rerender(<EscolherCapa nome="Obscura" tipo="manga" atual="" aoEscolher={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Escolher entre capas encontradas" }));
    await waitFor(() => expect(screen.getByText(/Não achei capas/)).toBeTruthy());
  });
});
