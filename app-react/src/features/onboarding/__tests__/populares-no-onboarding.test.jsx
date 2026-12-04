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

// ---------- três gostos na entrada ----------
// A mesma gaveta do Para você: o que se marca aqui aparece marcado lá.
describe("os três gostos no primeiro passo", () => {
  const chip = (nome) => screen.getByRole("button", { name: nome });
  const gravados = () => JSON.parse(localStorage.getItem("descoberta:u1") || "{}").generos || [];

  it("quem chega com a estante vazia escolhe gêneros, e a escolha vai para o Para você", () => {
    render(<OnboardingInicial />);
    expect(screen.getByRole("group", { name: /Do que você gosta/ })).toBeTruthy();
    fireEvent.click(chip("Fantasia"));
    fireEvent.click(chip("Drama"));
    expect(chip("Fantasia").getAttribute("aria-pressed")).toBe("true");
    expect(chip("Ação").getAttribute("aria-pressed")).toBe("false");
    expect(gravados()).toEqual(["Fantasia", "Drama"]);
    expect(screen.getByRole("status").textContent).toContain("Fantasia e Drama");
  });

  it("passando de três, sai o mais antigo; tocar de novo desmarca", () => {
    render(<OnboardingInicial />);
    ["Ação", "Comédia", "Terror", "Romance"].forEach((g) => fireEvent.click(chip(g)));
    expect(gravados()).toEqual(["Comédia", "Terror", "Romance"]);
    expect(chip("Ação").getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(chip("Terror"));
    expect(gravados()).toEqual(["Comédia", "Romance"]);
  });

  it("o que já estava escolhido no Para você chega marcado", () => {
    localStorage.setItem("descoberta:u1", JSON.stringify({ dispensadas: [], generos: ["Terror"] }));
    render(<OnboardingInicial />);
    expect(chip("Terror").getAttribute("aria-pressed")).toBe("true");
  });

  it("quem já tem estante não é perguntado", () => {
    useStore.setState({ obras: [{ id: "o1", name: "Algo", status: "lendo" }] });
    render(<OnboardingInicial />);
    expect(screen.queryByRole("group", { name: /Do que você gosta/ })).toBeNull();
  });
});
