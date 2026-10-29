import { describe, it, expect, vi, afterEach } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor } from "@testing-library/react";

const rankingSemanalDosAmigos = vi.hoisted(() => vi.fn());
vi.mock("../../../services/socialService", () => ({
  resumoDosAmigos: vi.fn(async () => ({})),
  outroLado: (a, meu) => (a.de === meu ? a.para : a.de),
  estantesDe: async () => ({}),
}));
vi.mock("../../../services/rankingSemanalService", () => ({
  rankingSemanalDosAmigos: (...a) => rankingSemanalDosAmigos(...a),
}));
import { useStore } from "../../../store/useStore";
const { default: Ranking } = await import("../Ranking");

// ---------- o placar que zera toda segunda ----------
// No acumulado da vida inteira, quem usa o app há dois anos nunca perde.
const montar = () => {
  useStore.setState({
    user: { id: "eu" },
    amizades: [{ de: "eu", para: "a", status: "aceita" }],
    nomes: { a: { nome: "Ana" } },
    obras: [],
  });
  render(<Ranking />);
  fireEvent.click(screen.getByRole("radio", { name: "Esta semana" }));
};

afterEach(cleanup);

describe("o recorte “Esta semana”", () => {
  it("ordena pelo que cada um leu desde segunda", async () => {
    rankingSemanalDosAmigos.mockResolvedValue({ a: { manga: 12 }, eu: { manga: 3 } });
    montar();
    await waitFor(() => expect(screen.getByText("12 XP")).toBeTruthy());
    const nomes = [...document.querySelectorAll(".rank-nome")].map((n) => n.textContent);
    expect(nomes[0]).toContain("Ana");
  });

  it("sem a função no banco, diz que ainda não está disponível em vez de mostrar zeros", async () => {
    rankingSemanalDosAmigos.mockResolvedValue(null);
    montar();
    await waitFor(() =>
      expect(screen.getByText(/placar da semana ainda não está disponível/)).toBeTruthy()
    );
    expect(document.querySelector(".rank-linha")).toBeNull();
  });
});
