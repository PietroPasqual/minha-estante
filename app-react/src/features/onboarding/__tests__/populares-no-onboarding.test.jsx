import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

vi.mock("../../../lib/instalacaoPwa", () => ({
  observarInstalacaoPwa: () => () => {},
  pedirInstalacaoPwa: vi.fn(async () => ({ instalado: false, disponivel: false })),
}));
const popularesDeSempre = vi.hoisted(() => vi.fn());
vi.mock("../../../services/feedService", () => ({
  popularesDeSempre: (...a) => popularesDeSempre(...a),
}));

import { _reiniciar } from "../../../lib/armazenamento";
import { useStore } from "../../../store/useStore";
import OnboardingInicial from "../OnboardingInicial";

// ---------- começar sem digitar ----------
// Quem não tinha lista no AniList nem no MyAnimeList só podia começar
// pelo formulário inteiro. As populares do próprio Estanty viram uma
// grade de toque no primeiro passo.
const POPULARES = [
  { midia_id: "m1", titulo: "Frieren", tipo: "anime", capa_url: null },
  { midia_id: "m2", titulo: "Berserk", tipo: "manga", capa_url: null },
];

beforeEach(() => {
  vi.clearAllMocks();
  _reiniciar();
  localStorage.clear();
  popularesDeSempre.mockResolvedValue(POPULARES);
  useStore.setState({
    user: { id: "u1" },
    obras: [],
    formAberto: null,
    abrirForm: vi.fn(),
    atualizarMeta: vi.fn(),
    mudarCap: vi.fn(),
    mostrarToast: vi.fn(),
    adicionarDoCatalogo: vi.fn(),
  });
});
afterEach(cleanup);

describe("as populares no primeiro passo", () => {
  it("aparecem para quem chega com a estante vazia", async () => {
    render(<OnboardingInicial />);
    expect(await screen.findByRole("button", { name: "Adicionar Frieren" })).toBeTruthy();
  });

  it("tocar numa capa adiciona a obra", async () => {
    render(<OnboardingInicial />);
    fireEvent.click(await screen.findByRole("button", { name: "Adicionar Berserk" }));
    expect(useStore.getState().adicionarDoCatalogo).toHaveBeenCalledWith(
      expect.objectContaining({ midia_id: "m2" })
    );
  });

  it("a obra adicionada fica marcada, e a grade continua aberta para escolher mais", async () => {
    render(<OnboardingInicial />);
    await screen.findByRole("button", { name: "Adicionar Frieren" });
    useStore.setState({ obras: [{ id: "o1", name: "Frieren", tipo: "anime", status: "comecar" }] });
    expect(await screen.findByRole("button", { name: "Frieren, já na estante" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Adicionar Berserk" })).toBeTruthy();
  });

  it("quem já tem estante não recebe a grade", () => {
    useStore.setState({ obras: [{ id: "o1", name: "Algo", status: "lendo" }] });
    render(<OnboardingInicial />);
    expect(popularesDeSempre).not.toHaveBeenCalled();
  });
});
