import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, waitFor, fireEvent } from "@testing-library/react";

const listaPublica = vi.hoisted(() => vi.fn(async () => []));
vi.mock("../../../services/colecaoService", () => ({
  listaPublica: (...a) => listaPublica(...a),
}));
vi.mock("../../../services/publicaService", () => ({
  estantePublica: vi.fn(async () => []),
  aparenciaPublica: vi.fn(async () => null),
}));
vi.mock("../../../services/socialService", () => ({ registrarVisitaShare: vi.fn() }));

import { useStore } from "../../../store/useStore";
import ListaPublica from "../ListaPublica";

// A capa tipográfica escreve o nome da obra (com `aria-hidden`), e o
// `getByText` também a encontra. O que se procura aqui é o nome no texto.
const semCapa = { ignore: ".capa-titulo, script, style" };

// ---------- a lista vira recomendação que se leva ----------
const linha = (id, name) => ({
  id,
  name,
  chapter: 1,
  status: "lendo",
  tipo: "manga",
  updated_at: "2026-01-01T00:00:00Z",
  colecao: "Clássicos",
  dono: "Ana",
});

const montar = async (estado) => {
  useStore.setState({
    user: null,
    colecoes: [],
    obras: [],
    importarDoAmigo: vi.fn(),
    mostrarToast: vi.fn(),
    ...estado,
  });
  listaPublica.mockResolvedValue([linha("1", "Berserk"), linha("2", "Monster")]);
  render(<ListaPublica shareId="tok" />);
  await waitFor(() => expect(screen.getByText("Monster", semCapa)).toBeTruthy());
};

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe("a lista pública para quem visita logado", () => {
  it("salva de uma vez só o que falta na Fila", async () => {
    const importarDoAmigo = vi.fn(async () => {});
    await montar({
      user: { id: "v" },
      obras: [{ id: "m", name: "Berserk", tipo: "manga", chapter: 300 }],
      importarDoAmigo,
    });
    expect(screen.getByText("1 já na sua estante")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Salvar a que falta/ }));
    await waitFor(() => expect(importarDoAmigo).toHaveBeenCalledTimes(1));
    expect(importarDoAmigo.mock.calls[0][0].name).toBe("Monster");
  });

  it("o dono vendo a própria lista não ganha botão", async () => {
    await montar({ user: { id: "dono" }, colecoes: [{ nome: "Clássicos", share_id: "tok" }] });
    expect(screen.queryByRole("button", { name: /Salvar/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "＋ Fila" })).toBeNull();
  });

  it("quem não está logado só lê", async () => {
    await montar({});
    expect(screen.queryByRole("button", { name: /Salvar/ })).toBeNull();
  });
});
