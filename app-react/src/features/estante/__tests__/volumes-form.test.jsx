import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import { useStore } from "../../../store/useStore";
import ObraForm from "../ObraForm";

const buscarVolumes = vi.hoisted(() => vi.fn(async () => null));
vi.mock("../../../services/capitulosService", () => ({
  buscarCapitulos: vi.fn(async () => null),
  buscarSugestoes: vi.fn(async () => []),
  buscarVolumes,
}));

const abrir = (obra) => {
  useStore.setState({
    formAberto: {
      id: "1",
      name: "X",
      tipo: "manga",
      chapter: 1,
      status: "lendo",
      tags: [],
      ...obra,
    },
    user: { id: "u1" },
  });
  render(<ObraForm />);
  fireEvent.click(screen.getByText(/Mais detalhes/));
};

beforeEach(() => {
  cleanup();
  localStorage.clear();
  useStore.setState({ formAberto: null });
});

describe("campo de volumes no formulário", () => {
  it("mostra o mapa salvo no formato de texto", () => {
    abrir({
      volumes: [
        { v: 1, de: 1, ate: 4 },
        { v: 2, de: 5, ate: 10 },
      ],
    });
    expect(screen.getByLabelText(/Volumes/).value).toBe("1:1-4, 2:5-10");
  });

  it("resume o mapa enquanto se digita", () => {
    abrir({});
    fireEvent.change(screen.getByLabelText(/Volumes/), { target: { value: "1:1-4, 2:5-10" } });
    expect(screen.getByText(/2 volumes, cobrindo até o capítulo 10/i)).toBeTruthy();
  });

  it("avisa sobreposição sem impedir de salvar", () => {
    abrir({});
    fireEvent.change(screen.getByLabelText(/Volumes/), { target: { value: "1:1-6, 2:5-10" } });
    expect(screen.getByText(/sobrep/i)).toBeTruthy();
    expect(screen.getByRole("button", { name: /Salvar alterações/i }).disabled).toBe(false);
  });

  // o atalho que motivou tudo: terminei o volume 2, o app põe o capítulo 10
  it("botão do volume marca o último capítulo dele", () => {
    abrir({ chapter: 1 });
    fireEvent.change(screen.getByLabelText(/Volumes/), { target: { value: "1:1-4, 2:5-10" } });
    fireEvent.click(screen.getByTitle(/Marca o capítulo 10/));
    expect(screen.getByLabelText(/Capítulo atual/i).value).toBe("10");
  });

  // A mesma estrutura serve para série, só com outro nome: "temporada 2
  // vai do episódio 13 ao 24" tem a mesma forma.
  it("em série o campo vira Temporadas, com exemplo de episódio", () => {
    abrir({ tipo: "serie" });
    const campo = screen.getByLabelText(/Temporadas/);
    expect(campo.placeholder).toBe("1:1-12, 2:13-24");
    expect(screen.queryByLabelText(/^Volumes/)).toBeNull();
  });

  it("em série o atalho fala em temporada", () => {
    abrir({ tipo: "serie" });
    fireEvent.change(screen.getByLabelText(/Temporadas/), { target: { value: "1:1-12, 2:13-24" } });
    expect(screen.getByText(/Terminei a temporada/i)).toBeTruthy();
  });
});

// O MangaDex guarda quais capítulos formam cada volume. Poupa digitar
// "1:1-4, 2:5-10, 3:11-18" para uma coleção inteira.
describe("buscar o mapa de volumes pronto", () => {
  it("preenche o campo com o mapa achado", async () => {
    buscarVolumes.mockResolvedValueOnce({
      titulo: "Berserk",
      mapa: [
        { v: 1, de: 1, ate: 4 },
        { v: 2, de: 5, ate: 10 },
      ],
    });
    abrir({});
    fireEvent.click(screen.getByRole("button", { name: /Buscar volumes/i }));
    await waitFor(() => expect(screen.getByLabelText(/Volumes/).value).toBe("1:1-4, 2:5-10"));
  });

  it("não achar não apaga o que já estava escrito", async () => {
    buscarVolumes.mockResolvedValueOnce(null);
    abrir({ volumes: [{ v: 1, de: 1, ate: 4 }] });
    fireEvent.click(screen.getByRole("button", { name: /Buscar volumes/i }));
    await waitFor(() => expect(buscarVolumes).toHaveBeenCalled());
    expect(screen.getByLabelText(/Volumes/).value).toBe("1:1-4");
  });

  // o catálogo é de obra escrita; série e anime usam temporada
  it("o botão não aparece em série", () => {
    abrir({ tipo: "serie" });
    expect(screen.queryByRole("button", { name: /Buscar volumes/i })).toBeNull();
  });
});
