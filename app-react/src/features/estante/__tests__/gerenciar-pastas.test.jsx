import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const contexto = vi.hoisted(() => ({ estado: {} }));
vi.mock("../../../store/useStore", () => ({ useStore: (seletor) => seletor(contexto.estado) }));

import GerenciarPastas from "../GerenciarPastas";

const pastas = [
  { id: "a", nome: "Biblioteca", parent_id: null },
  { id: "b", nome: "Mangás", parent_id: "a" },
];

beforeEach(() => {
  Object.assign(contexto.estado, {
    pastasHierarquicas: pastas,
    obras: [{ id: "1", pasta_id: "b" }],
    pastaAtualId: null,
    fecharGerenciadorPastas: vi.fn(),
    abrirPastaHierarquica: vi.fn(),
    criarPastaHierarquica: vi.fn(async () => true),
    renomearPastaHierarquica: vi.fn(async () => true),
    moverPastaHierarquica: vi.fn(async () => true),
    excluirPastaHierarquica: vi.fn(async () => true),
  });
});
afterEach(cleanup);

describe("gerenciador de pastas", () => {
  it("cria pasta raiz ou subpasta pelo mesmo formulário", async () => {
    render(<GerenciarPastas />);
    fireEvent.change(screen.getByLabelText("Nova pasta"), { target: { value: "Ficção" } });
    fireEvent.change(screen.getByLabelText("Dentro de"), { target: { value: "a" } });
    fireEvent.click(screen.getByRole("button", { name: "Criar" }));
    await waitFor(() =>
      expect(contexto.estado.criarPastaHierarquica).toHaveBeenCalledWith("Ficção", "a")
    );
  });

  it("renomeia sem criar uma segunda pasta", async () => {
    render(<GerenciarPastas />);
    fireEvent.click(screen.getAllByRole("button", { name: "Renomear" })[0]);
    const campo = screen.getByLabelText("Novo nome");
    fireEvent.change(campo, { target: { value: "Minha biblioteca" } });
    fireEvent.click(within(campo.closest("form")).getByRole("button", { name: "Renomear" }));
    await waitFor(() =>
      expect(contexto.estado.renomearPastaHierarquica).toHaveBeenCalledWith(
        "a",
        "Minha biblioteca"
      )
    );
  });

  it("move pasta somente para um destino válido", async () => {
    render(<GerenciarPastas />);
    fireEvent.click(screen.getAllByRole("button", { name: "Mover" })[1]);
    const confirmacao = screen.getByLabelText("Mover Mangás");
    fireEvent.change(within(confirmacao).getByRole("combobox"), { target: { value: "" } });
    fireEvent.click(within(confirmacao).getByRole("button", { name: "Mover" }));
    await waitFor(() =>
      expect(contexto.estado.moverPastaHierarquica).toHaveBeenCalledWith("b", null)
    );
  });

  it("mostra contagem e exige uma estratégia antes de excluir", async () => {
    render(<GerenciarPastas />);
    fireEvent.click(screen.getAllByRole("button", { name: "Excluir" })[0]);
    const confirmacao = screen.getByLabelText("Excluir Biblioteca");
    expect(within(confirmacao).getByText(/1 obra será afetada/i)).toBeTruthy();
    expect(within(confirmacao).getByText(/1 subpasta/i)).toBeTruthy();
    fireEvent.click(within(confirmacao).getByRole("button", { name: "Deixar obras sem pasta" }));
    await waitFor(() =>
      expect(contexto.estado.excluirPastaHierarquica).toHaveBeenCalledWith("a", "sem_pasta")
    );
  });

  it("abre a pasta escolhida e fecha o modal", () => {
    render(<GerenciarPastas />);
    fireEvent.click(screen.getByRole("button", { name: "Biblioteca" }));
    expect(contexto.estado.abrirPastaHierarquica).toHaveBeenCalledWith("a");
    expect(contexto.estado.fecharGerenciadorPastas).toHaveBeenCalled();
  });
});
