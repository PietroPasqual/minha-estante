import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import { useStore } from "../../../store/useStore";
import ObraForm from "../ObraForm";

const buscarCapitulos = vi.fn(async () => null);
vi.mock("../../../services/capitulosService", () => ({
  buscarCapitulos: (...a) => buscarCapitulos(...a),
  buscarSugestoes: vi.fn(async () => []),
}));

const abrir = (tipo) => {
  useStore.setState({
    formAberto: { id: "1", name: "Rick and Morty", tipo, chapter: 1, status: "lendo", tags: [] },
    user: { id: "u1" },
  });
  render(<ObraForm />);
};

beforeEach(() => {
  cleanup();
  buscarCapitulos.mockClear();
  useStore.setState({ formAberto: null });
});

// O botão dizia "Buscar capítulos e capa" em toda obra. Com "Série/TV"
// escolhido e nada sendo encontrado, parecia que a busca ignorava o tipo
// e continuava procurando mangá.
describe("o botão de busca fala a língua do tipo", () => {
  it("mangá pede capítulos", () => {
    abrir("manga");
    expect(screen.getByRole("button", { name: /Buscar capítulos e capa/i })).toBeTruthy();
  });

  it("série pede episódios", () => {
    abrir("serie");
    expect(screen.getByRole("button", { name: /Buscar episódios e capa/i })).toBeTruthy();
  });

  it("filme pede minutos", () => {
    abrir("filme");
    expect(screen.getByRole("button", { name: /Buscar minutos e capa/i })).toBeTruthy();
  });
});

// Antes o aviso pedia desculpa por não existir fonte para série. Agora
// existe (o TMDB), então ele deixou de ser desculpa e virou instrução:
// o TMDB indexa muito pelo título original, e é ali que a segunda
// tentativa costuma acertar.
describe("quando não acha, a mensagem ajuda em vez de pedir desculpa", () => {
  it("série manda tentar pelo título original, citando a base certa", async () => {
    abrir("serie");
    fireEvent.click(screen.getByRole("button", { name: /Buscar episódios e capa/i }));
    await waitFor(() =>
      expect(screen.getByText(/TMDB, que acha melhor pelo título original/i)).toBeTruthy()
    );
  });

  it("e não repete mais que as bases só cobrem mangá e anime japonês", async () => {
    abrir("filme");
    fireEvent.click(screen.getByRole("button", { name: /Buscar minutos e capa/i }));
    await waitFor(() => expect(screen.getByText(/TMDB/i)).toBeTruthy());
    expect(screen.queryByText(/cobrem bem mangá e anime japonês/i)).toBeNull();
  });

  it("mangá mantém a mensagem curta, porque ali a fonte cobre", async () => {
    abrir("manga");
    fireEvent.click(screen.getByRole("button", { name: /Buscar capítulos e capa/i }));
    await waitFor(() =>
      expect(screen.getByText(/Não encontrei essa obra com certeza/i)).toBeTruthy()
    );
  });

  it("a busca recebe o tipo escolhido", async () => {
    abrir("serie");
    fireEvent.click(screen.getByRole("button", { name: /Buscar episódios e capa/i }));
    await waitFor(() => expect(buscarCapitulos).toHaveBeenCalledWith("Rick and Morty", "serie"));
  });
});
