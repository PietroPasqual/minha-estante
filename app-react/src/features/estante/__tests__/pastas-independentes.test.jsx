import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("../../../services/capitulosService", () => ({
  buscarCapitulos: vi.fn(async () => null),
  buscarVolumes: vi.fn(async () => null),
  buscarSugestoes: vi.fn(async () => []),
  esperaDoAniList: () => 0,
}));
vi.mock("../../../services/midiasService", () => ({ vincular: vi.fn(async () => null) }));

import { useStore } from "../../../store/useStore";
import { _reiniciar } from "../../../lib/armazenamento";
import { chaveRascunhoObra, salvarRascunhoObra } from "../../../lib/rascunhoObra";
import ObraForm from "../ObraForm";
import Estante from "../Estante";
import PastasModal from "../PastasModal";

const carregarPastas = vi.fn(async () => true);
const salvarObra = vi.fn(async () => true);
const obra = (id, serie) => ({
  id,
  serie,
  name: "Obra " + id,
  tipo: "manga",
  status: "lendo",
  chapter: 1,
  tags: [],
});

beforeEach(() => {
  localStorage.clear();
  _reiniciar();
  vi.clearAllMocks();
  carregarPastas.mockResolvedValue(true);
  useStore.setState({
    user: { id: "u1" },
    obras: [],
    colecoes: [],
    carregarPastas,
    carregarColecoes: vi.fn(),
    salvarObra,
    formAberto: {},
    pastaAberta: null,
    pastasAberto: false,
    carregando: false,
    aba: "todos",
    busca: "",
    filtroTipo: "",
    tagsAtivas: [],
    notaMin: 0,
    viewMode: "lista",
    mostrarArquivadas: false,
    selecionadas: [],
    confirmarId: null,
    novidades: {},
  });
});
afterEach(cleanup);

describe("criação de pastas separada da obra", () => {
  it("salva progresso e anotações offline sem mudar a pasta legada", async () => {
    const antiga = { ...obra("1", " Antiga "), notes: "Antes" };
    useStore.setState({ obras: [antiga], formAberto: antiga });
    carregarPastas.mockResolvedValue(false);
    render(<ObraForm />);
    await waitFor(() => expect(carregarPastas).toHaveBeenCalled());
    carregarPastas.mockClear();
    fireEvent.change(document.getElementById("f-chap"), { target: { value: "2" } });
    fireEvent.change(screen.getByLabelText("Anotações"), { target: { value: "Depois" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));
    await waitFor(() =>
      expect(salvarObra).toHaveBeenCalledWith(
        expect.objectContaining({ chapter: 2, serie: " Antiga ", notes: "Depois" })
      )
    );
    expect(carregarPastas).not.toHaveBeenCalled();
  });

  it("não remove a última obra da pasta legada sem preservar o cadastro", async () => {
    const antiga = obra("1", "Antiga");
    useStore.setState({ obras: [antiga], formAberto: antiga });
    carregarPastas.mockResolvedValue(false);
    render(<ObraForm />);
    fireEvent.change(screen.getByLabelText("Pasta"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));
    await waitFor(() =>
      expect(screen.getByText("Não foi possível carregar as pastas. Tente novamente.")).toBeTruthy()
    );
    expect(salvarObra).not.toHaveBeenCalled();
  });

  it("adicionar em pasta legada ainda exige preservar o cadastro", async () => {
    useStore.setState({ obras: [obra("1", "Antiga")] });
    carregarPastas.mockResolvedValue(false);
    render(<ObraForm />);
    fireEvent.change(screen.getByLabelText("Nome *"), { target: { value: "Nova obra" } });
    fireEvent.change(screen.getByLabelText("Pasta"), { target: { value: "Antiga" } });
    fireEvent.click(screen.getByRole("button", { name: "Adicionar", exact: true }));
    await waitFor(() =>
      expect(screen.getByText("Não foi possível carregar as pastas. Tente novamente.")).toBeTruthy()
    );
    expect(salvarObra).not.toHaveBeenCalled();
  });

  it("mover entre pastas cadastradas não depende da rede", async () => {
    const antiga = obra("1", "Antiga");
    useStore.setState({
      obras: [antiga],
      formAberto: antiga,
      colecoes: [{ nome: "Antiga" }, { nome: "Nova" }],
    });
    carregarPastas.mockResolvedValue(false);
    render(<ObraForm />);
    fireEvent.change(screen.getByLabelText("Pasta"), { target: { value: "Nova" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));
    await waitFor(() =>
      expect(salvarObra).toHaveBeenCalledWith(expect.objectContaining({ serie: "Nova" }))
    );
  });

  it("não move a última obra se não conseguir preservar sua pasta antiga", async () => {
    const antiga = obra("1", "Antiga");
    useStore.setState({ obras: [antiga], formAberto: antiga, colecoes: [{ nome: "Nova" }] });
    carregarPastas.mockResolvedValue(false);
    render(<ObraForm />);
    fireEvent.change(screen.getByLabelText("Pasta"), { target: { value: "Nova" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));
    await waitFor(() =>
      expect(screen.getByText("Não foi possível carregar as pastas. Tente novamente.")).toBeTruthy()
    );
    expect(salvarObra).not.toHaveBeenCalled();
  });

  it("o formulário oferece pastas antigas, criadas e arquivadas, sem campo de criação", async () => {
    useStore.setState({
      obras: [obra("1", "Antiga"), { ...obra("2", "Arquivo"), tags: ["_arquivada"] }],
      colecoes: [{ nome: "Vazia" }],
    });
    render(<ObraForm />);
    const select = screen.getByRole("combobox", { name: "Pasta" });
    expect([...select.options].map((o) => o.textContent)).toEqual([
      "Sem pasta",
      "Antiga",
      "Arquivo",
      "Vazia",
    ]);
    expect(screen.queryByRole("textbox", { name: /Pasta/ })).toBeNull();
    fireEvent.change(screen.getByLabelText("Nome *"), { target: { value: "Nova obra" } });
    fireEvent.change(select, { target: { value: "Vazia" } });
    fireEvent.click(screen.getByRole("button", { name: "Adicionar", exact: true }));
    await waitFor(() =>
      expect(salvarObra).toHaveBeenCalledWith(
        expect.objectContaining({ name: "Nova obra", serie: "Vazia" })
      )
    );
  });

  it("editar conserva o nome exato da pasta antiga", async () => {
    const antiga = obra("1", " Antiga ");
    useStore.setState({ obras: [antiga], formAberto: antiga, colecoes: [{ nome: antiga.serie }] });
    render(<ObraForm />);
    expect(screen.getByLabelText("Pasta").value).toBe(" Antiga ");
    fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));
    await waitFor(() =>
      expect(salvarObra).toHaveBeenCalledWith(expect.objectContaining({ serie: " Antiga " }))
    );
  });

  it("o cadastro aberto dentro da pasta já seleciona seu destino", () => {
    salvarRascunhoObra(chaveRascunhoObra("u1", {}), { nome: "Outra obra", pasta: "Antiga" });
    useStore.setState({ pastaAberta: "Vazia", colecoes: [{ nome: "Vazia" }] });
    useStore.getState().abrirForm(null);
    render(<ObraForm />);
    expect(screen.getByLabelText("Pasta").value).toBe("Vazia");
    expect(screen.getByLabelText("Nome *").value).toBe("");
  });

  it("uma pasta com uma obra e uma pasta vazia continuam acessíveis", () => {
    useStore.setState({ obras: [obra("1", "Antiga")], colecoes: [{ nome: "Vazia" }] });
    render(<Estante />);
    expect(screen.getByRole("button", { name: "Abrir pasta Antiga com 1 obras" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Abrir pasta Vazia com 0 obras" }));
    expect(screen.getByText("Esta pasta está vazia")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Adicionar obra" }));
    expect(useStore.getState().formAberto).toEqual({ serie: "Vazia" });
  });

  it("pastas vazias não mascaram o resultado de buscas, status e arquivo", () => {
    useStore.setState({ colecoes: [{ nome: "Vazia" }], busca: "inexistente" });
    const { rerender } = render(<Estante />);
    expect(screen.queryByRole("button", { name: /Abrir pasta/ })).toBeNull();
    act(() => useStore.setState({ busca: "", aba: "lendo" }));
    rerender(<Estante />);
    expect(screen.queryByRole("button", { name: /Abrir pasta/ })).toBeNull();
    act(() => useStore.setState({ aba: "todos", mostrarArquivadas: true }));
    rerender(<Estante />);
    expect(screen.queryByRole("button", { name: /Abrir pasta/ })).toBeNull();
  });

  it("a tela de pastas cria separadamente e abre a pasta antiga", async () => {
    const criarPasta = vi.fn(async () => ({ nome: "Nova" }));
    useStore.setState({ criarPasta, obras: [obra("1", "Antiga")], pastasAberto: true });
    render(<PastasModal />);
    fireEvent.change(screen.getByLabelText("Nome da nova pasta"), { target: { value: "Nova" } });
    fireEvent.click(screen.getByRole("button", { name: "Criar pasta" }));
    await waitFor(() => expect(criarPasta).toHaveBeenCalledWith("Nova"));
    expect(salvarObra).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /Antiga/ }));
    expect(useStore.getState().pastaAberta).toBe("Antiga");
    expect(useStore.getState().pastasAberto).toBe(false);
  });
});
