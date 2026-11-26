import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor } from "@testing-library/react";

const sugestoesDePerfil = vi.hoisted(() => vi.fn(async () => []));
vi.mock("../../../services/socialService", () => ({
  sugestoesDePerfil: (...a) => sugestoesDePerfil(...a),
  outroLado: (a, m) => (a.de === m ? a.para : a.de),
}));
const salvarPerfil = vi.hoisted(() => vi.fn());
vi.mock("../../../services/perfilService", () => ({
  salvarPerfil: (...a) => salvarPerfil(...a),
}));

import { useStore } from "../../../store/useStore";
import SugestoesCard from "../SugestoesCard";

// ---------- o convite para aparecer nas sugestões ----------
// A função só sugere quem tem perfil e estante em "Qualquer pessoa", e o
// padrão é "amigos": o card sumia em silêncio e ninguém descobria que
// ele existia.
const montar = (perfil) =>
  useStore.setState({
    user: { id: "eu" },
    seguindo: new Set(),
    perfil,
    mostrarToast: vi.fn(),
  });

beforeEach(() => {
  vi.clearAllMocks();
  sugestoesDePerfil.mockResolvedValue([]);
});
afterEach(cleanup);

describe("o convite das sugestões", () => {
  it("quem está fechado vê o convite, e um toque abre os dois eixos", async () => {
    montar({ user_id: "eu", visibilidade: "amigos", estante_visivel: "amigos" });
    salvarPerfil.mockResolvedValue({
      user_id: "eu",
      visibilidade: "publico",
      estante_visivel: "publico",
    });
    render(<SugestoesCard />);
    fireEvent.click(await screen.findByRole("button", { name: "Aparecer nas sugestões" }));
    await waitFor(() =>
      expect(salvarPerfil).toHaveBeenCalledWith("eu", {
        visibilidade: "publico",
        estante_visivel: "publico",
      })
    );
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Aparecer nas sugestões" })).toBeNull()
    );
  });

  it("quem já está aberto e não tem sugestões não vê nada", async () => {
    montar({ user_id: "eu", visibilidade: "publico", estante_visivel: "publico" });
    const { container } = render(<SugestoesCard />);
    await waitFor(() => expect(sugestoesDePerfil).toHaveBeenCalled());
    expect(container.innerHTML).toBe("");
  });

  it("se salvar falhar, volta ao que era e avisa", async () => {
    const antes = { user_id: "eu", visibilidade: "amigos", estante_visivel: "amigos" };
    montar(antes);
    salvarPerfil.mockRejectedValue(new Error("offline"));
    render(<SugestoesCard />);
    fireEvent.click(await screen.findByRole("button", { name: "Aparecer nas sugestões" }));
    await waitFor(() => expect(useStore.getState().mostrarToast).toHaveBeenCalled());
    expect(useStore.getState().perfil).toEqual(antes);
  });

  // ---------- o que se decide fica à vista; o que só acalma, atrás do "Mais" ----------
  // O consentimento depende de saber QUEM passa a ver O QUÊ. Encurtar o
  // parágrafo não pode esconder isso atrás de um toque.
  it("a frase de quem passa a ver o quê está à vista, e o resto fica recolhido", async () => {
    montar({ user_id: "eu", visibilidade: "amigos", estante_visivel: "amigos" });
    const { container } = render(<SugestoesCard />);
    await screen.findByRole("button", { name: "Aparecer nas sugestões" });
    const dicaVisivel = container.querySelector(".sugestao-convite > .label-hint");
    expect(dicaVisivel.textContent).toMatch(/qualquer pessoa\s+logada passa a ver os dois/);
    expect(dicaVisivel.textContent).toMatch(/perfil e sua estante/);
    const mais = container.querySelector("details.detalhe");
    expect(mais.open).toBe(false);
    expect(mais.textContent).toMatch(/só as que você marcou como públicas/);
    expect(mais.textContent).toMatch(/voltar atrás em Perfil/);
  });
});
