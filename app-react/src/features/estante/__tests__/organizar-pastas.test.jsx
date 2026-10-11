import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useStore } from "../../../store/useStore";
import OrganizarPastaModal from "../OrganizarPastaModal";
import MoverParaPastaModal from "../MoverParaPastaModal";

const salvar = vi.fn();
const mover = vi.fn();
const fechar = vi.fn();
beforeEach(() => {
  vi.clearAllMocks();
  salvar.mockResolvedValue({ ok: true });
  mover.mockResolvedValue({ ok: true });
  useStore.setState({
    obras: [
      { id: "1", name: "Alfa", serie: "Saga", cover_url: "https://x.test/alfa.jpg", tags: [] },
      { id: "2", name: "Zeta", serie: "Saga", cover_url: "https://x.test/zeta.jpg", tags: [] },
      { id: "3", name: "Arquivo", serie: "Saga", tags: ["_arquivada"] },
    ],
    colecoes: [{ nome: "Saga", ordem_obras: ["1", "3", "2"] }, { nome: "Destino" }],
    salvarOrganizacaoPasta: salvar,
    moverParaPasta: mover,
    carregarPastas: vi.fn(async () => true),
    mostrarToast: vi.fn(),
  });
});
afterEach(cleanup);

describe("organizar pasta", () => {
  it("permite escolher as capas e reorganizar sem perder IDs arquivados", async () => {
    render(<OrganizarPastaModal nome="Saga" onClose={fechar} />);
    expect(screen.queryByText("Arquivo")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Destacar capa de Zeta" }));
    fireEvent.click(screen.getByRole("button", { name: "Subir Zeta" }));
    expect(screen.getAllByRole("listitem").map((li) => li.textContent)).toEqual(["1Zeta", "2Alfa"]);
    fireEvent.click(screen.getByRole("button", { name: "Salvar organização" }));
    await waitFor(() =>
      expect(salvar).toHaveBeenCalledWith("Saga", {
        capas_obras: ["2"],
        ordem_obras: ["2", "1", "3"],
      })
    );
    expect(fechar).toHaveBeenCalled();
  });

  it("cancelar descarta o rascunho e falha ao salvar mantém as escolhas", async () => {
    salvar.mockResolvedValueOnce({ erro: "Falha de conexão" });
    render(<OrganizarPastaModal nome="Saga" onClose={fechar} />);
    fireEvent.click(screen.getByRole("button", { name: "Subir Zeta" }));
    fireEvent.click(screen.getByRole("button", { name: "Salvar organização" }));
    await screen.findByRole("alert");
    expect(fechar).not.toHaveBeenCalled();
    expect(screen.getAllByRole("listitem")[0].textContent).toBe("1Zeta");
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(fechar).toHaveBeenCalledTimes(1);
    expect(salvar).toHaveBeenCalledTimes(1);
  });

  it("restaurar A–Z salva a ausência de ordem sem tocar na capa", async () => {
    render(<OrganizarPastaModal nome="Saga" onClose={fechar} />);
    fireEvent.click(screen.getByRole("button", { name: "Restaurar A–Z" }));
    fireEvent.click(screen.getByRole("button", { name: "Salvar organização" }));
    await waitFor(() => expect(salvar).toHaveBeenCalledWith("Saga", { ordem_obras: [] }));
  });
});

it("move apenas os IDs selecionados e mantém o destino após erro", async () => {
  mover.mockResolvedValueOnce({ erro: "Sem conexão" });
  render(<MoverParaPastaModal ids={["1", "2"]} onClose={fechar} />);
  fireEvent.change(screen.getByLabelText("Destino"), { target: { value: "Destino" } });
  fireEvent.click(screen.getByRole("button", { name: "Mover 2 obras" }));
  await screen.findByRole("alert");
  expect(mover).toHaveBeenCalledWith(["1", "2"], "Destino");
  expect(fechar).not.toHaveBeenCalled();
  expect(screen.getByLabelText("Destino").value).toBe("Destino");
  fireEvent.click(screen.getByRole("button", { name: "Mover 2 obras" }));
  await waitFor(() => expect(fechar).toHaveBeenCalled());
});

it("escolher as capas mantém a ordem de leitura e limita a pilha a três escolhas", async () => {
  useStore.setState({
    obras: [
      ...useStore.getState().obras,
      { id: "4", name: "Beta", serie: "Saga", tags: [] },
      { id: "5", name: "Gama", serie: "Saga", tags: [] },
    ],
  });
  render(<OrganizarPastaModal nome="Saga" onClose={fechar} />);
  for (const nome of ["Zeta", "Beta", "Gama"])
    fireEvent.click(screen.getByRole("button", { name: `Destacar capa de ${nome}` }));
  expect(screen.getByRole("button", { name: "Destacar capa de Alfa" }).disabled).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Salvar organização" }));
  await waitFor(() =>
    expect(salvar).toHaveBeenCalledWith("Saga", { capas_obras: ["2", "4", "5"] })
  );
});

it("voltar ao automático limpa só a escolha das capas", async () => {
  useStore.setState({ colecoes: [{ nome: "Saga", capas_obras: ["2"], ordem_obras: ["2", "1"] }] });
  render(<OrganizarPastaModal nome="Saga" onClose={fechar} />);
  fireEvent.click(screen.getByRole("button", { name: "Automático" }));
  fireEvent.click(screen.getByRole("button", { name: "Salvar organização" }));
  await waitFor(() => expect(salvar).toHaveBeenCalledWith("Saga", { capas_obras: [] }));
});
