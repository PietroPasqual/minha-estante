import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { useStore } from "../../../store/useStore";
import ObraForm from "../ObraForm";

vi.mock("../../../services/capitulosService", () => ({
  buscarCapitulos: vi.fn(async () => null),
  buscarSugestoes: vi.fn(async () => []),
}));

const abrir = (obra) => {
  useStore.setState({ formAberto: { id: "1", name: "X", tipo: "manga", chapter: 1, status: "lendo", tags: [], ...obra }, user: { id: "u1" } });
  render(<ObraForm />);
  fireEvent.click(screen.getByText(/Mais detalhes/));
};

beforeEach(() => { cleanup(); useStore.setState({ formAberto: null }); });

describe("campo de volumes no formulário", () => {
  it("mostra o mapa salvo no formato de texto", () => {
    abrir({ volumes: [{ v: 1, de: 1, ate: 4 }, { v: 2, de: 5, ate: 10 }] });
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

  // série e anime contam por episódio e temporada: volume não se aplica
  it("não aparece em obra com temporadas", () => {
    abrir({ tipo: "serie" });
    expect(screen.queryByLabelText(/Volumes/)).toBeNull();
  });
});
