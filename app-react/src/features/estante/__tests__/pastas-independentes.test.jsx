import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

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

  // Sem conexão as `colecoes` chegam vazias e `carregarPastas` falha.
  // Só sair de uma pasta pode esvaziá-la; o resto continua salvando.
  it("sem conexão, editar uma obra sem tirá-la da pasta continua salvando", async () => {
    const antiga = obra("1", "Antiga");
    useStore.setState({ obras: [antiga], formAberto: antiga, colecoes: [] });
    carregarPastas.mockResolvedValue(false);
    render(<ObraForm />);
    fireEvent.change(screen.getByLabelText("Nome *"), { target: { value: "Outro nome" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));
    await waitFor(() =>
      expect(salvarObra).toHaveBeenCalledWith(
        expect.objectContaining({ name: "Outro nome", serie: "Antiga" })
      )
    );
  });

  it("sem conexão, uma obra nova entra numa pasta existente", async () => {
    useStore.setState({ obras: [obra("1", "Antiga")], colecoes: [] });
    carregarPastas.mockResolvedValue(false);
    render(<ObraForm />);
    fireEvent.change(screen.getByLabelText("Nome *"), { target: { value: "Nova obra" } });
    fireEvent.change(screen.getByLabelText("Pasta"), { target: { value: "Antiga" } });
    fireEvent.click(screen.getByRole("button", { name: "Adicionar", exact: true }));
    await waitFor(() =>
      expect(salvarObra).toHaveBeenCalledWith(
        expect.objectContaining({ name: "Nova obra", serie: "Antiga" })
      )
    );
  });

  // ---------- "+ Nova pasta" dentro do formulário ----------
  // O mesmo `criarPasta` da tela de Pastas; a pasta criada já fica
  // escolhida, e a obra só é salva quando a pessoa salvar a obra.
  describe("Nova pasta no formulário", () => {
    const criarPasta = vi.fn(async (nome) => {
      useStore.setState({ colecoes: [...useStore.getState().colecoes, { nome }] });
      return { nome };
    });
    beforeEach(() => {
      criarPasta.mockClear();
      useStore.setState({ criarPasta, mostrarToast: vi.fn() });
    });
    const abrirCriacao = () => {
      fireEvent.click(screen.getByRole("button", { name: "Nova pasta" }));
      return screen.getByLabelText("Nome da nova pasta");
    };

    it("cria a pasta, já a escolhe e não salva a obra sozinha", async () => {
      render(<ObraForm />);
      const campo = abrirCriacao();
      expect(document.activeElement).toBe(campo);
      fireEvent.change(campo, { target: { value: "  Shounen  " } });
      fireEvent.click(screen.getByRole("button", { name: "Criar" }));
      await waitFor(() => expect(screen.getByLabelText("Pasta").value).toBe("Shounen"));
      expect(criarPasta).toHaveBeenCalledWith("Shounen");
      expect(salvarObra).not.toHaveBeenCalled();
      expect(screen.queryByLabelText("Nome da nova pasta")).toBeNull();
      expect(document.activeElement).toBe(screen.getByLabelText("Pasta"));
      fireEvent.change(screen.getByLabelText("Nome *"), { target: { value: "Naruto" } });
      fireEvent.click(screen.getByRole("button", { name: "Adicionar", exact: true }));
      await waitFor(() =>
        expect(salvarObra).toHaveBeenCalledWith(
          expect.objectContaining({ name: "Naruto", serie: "Shounen" })
        )
      );
    });

    it("Enter cria a pasta", async () => {
      render(<ObraForm />);
      const campo = abrirCriacao();
      fireEvent.change(campo, { target: { value: "Seinen" } });
      fireEvent.keyDown(campo, { key: "Enter" });
      await waitFor(() => expect(screen.getByLabelText("Pasta").value).toBe("Seinen"));
    });

    it("Escape fecha só a criação e devolve o foco ao botão", () => {
      const fecharForm = vi.fn();
      useStore.setState({ fecharForm });
      render(<ObraForm />);
      const campo = abrirCriacao();
      fireEvent.keyDown(campo, { key: "Escape" });
      expect(screen.queryByLabelText("Nome da nova pasta")).toBeNull();
      expect(fecharForm).not.toHaveBeenCalled();
      expect(document.activeElement).toBe(screen.getByRole("button", { name: "Nova pasta" }));
    });

    it("um nome que já existe só escolhe a pasta", () => {
      useStore.setState({ obras: [obra("1", "Antiga")] });
      render(<ObraForm />);
      fireEvent.change(abrirCriacao(), { target: { value: "Antiga" } });
      fireEvent.click(screen.getByRole("button", { name: "Criar" }));
      expect(criarPasta).not.toHaveBeenCalled();
      expect(screen.getByLabelText("Pasta").value).toBe("Antiga");
    });

    it("o erro aparece junto do campo e a escolha não muda", async () => {
      criarPasta.mockResolvedValueOnce({
        erro: "Não foi possível criar a pasta. Tente novamente.",
      });
      render(<ObraForm />);
      const campo = abrirCriacao();
      fireEvent.change(campo, { target: { value: "Nova" } });
      fireEvent.click(screen.getByRole("button", { name: "Criar" }));
      expect(await screen.findByRole("alert")).toHaveProperty(
        "textContent",
        "Não foi possível criar a pasta. Tente novamente."
      );
      expect(campo.getAttribute("aria-invalid")).toBe("true");
      expect(screen.getByLabelText("Pasta").value).toBe("");
    });

    it("nome em branco pede um nome sem chamar a loja", () => {
      render(<ObraForm />);
      abrirCriacao();
      fireEvent.click(screen.getByRole("button", { name: "Criar" }));
      expect(screen.getByRole("alert").textContent).toBe("Dê um nome para a pasta.");
      expect(criarPasta).not.toHaveBeenCalled();
    });

    // ---------- achados da revisão de 13/10 ----------
    it("Escape nos botões da caixinha também não fecha o formulário", () => {
      const fecharForm = vi.fn();
      useStore.setState({ fecharForm });
      render(<ObraForm />);
      abrirCriacao();
      const caixa = () => within(document.getElementById("f-pasta-nova-caixa"));
      fireEvent.keyDown(caixa().getByRole("button", { name: "Cancelar" }), { key: "Escape" });
      expect(screen.queryByLabelText("Nome da nova pasta")).toBeNull();
      abrirCriacao();
      fireEvent.keyDown(caixa().getByRole("button", { name: "Criar" }), { key: "Escape" });
      expect(screen.queryByLabelText("Nome da nova pasta")).toBeNull();
      expect(fecharForm).not.toHaveBeenCalled();
    });

    it("Enter e Escape de quem está compondo no IME não criam nem fecham", () => {
      const fecharForm = vi.fn();
      useStore.setState({ fecharForm });
      render(<ObraForm />);
      const campo = abrirCriacao();
      fireEvent.change(campo, { target: { value: "少年" } });
      fireEvent.keyDown(campo, { key: "Enter", isComposing: true });
      fireEvent.keyDown(campo, { key: "Enter", keyCode: 229 });
      fireEvent.keyDown(campo, { key: "Escape", isComposing: true });
      expect(criarPasta).not.toHaveBeenCalled();
      expect(screen.getByLabelText("Nome da nova pasta")).toBeTruthy();
      expect(fecharForm).not.toHaveBeenCalled();
    });

    // Desabilitar o campo focado joga o foco no `body` no navegador, e o
    // Escape seguinte fechava o formulário inteiro (medido no Chromium).
    it("enquanto cria, nada é desabilitado e o Escape é engolido", async () => {
      let terminar;
      criarPasta.mockImplementationOnce(() => new Promise((r) => (terminar = r)));
      const fecharForm = vi.fn();
      useStore.setState({ fecharForm });
      render(<ObraForm />);
      const campo = abrirCriacao();
      fireEvent.change(campo, { target: { value: "Nova" } });
      fireEvent.keyDown(campo, { key: "Enter" });
      await waitFor(() => expect(campo.readOnly).toBe(true));
      expect(campo.disabled).toBe(false);
      expect(screen.getByRole("button", { name: "Criando…" }).disabled).toBe(false);
      fireEvent.keyDown(campo, { key: "Escape" });
      expect(fecharForm).not.toHaveBeenCalled();
      expect(screen.getByLabelText("Nome da nova pasta")).toBe(campo);
      fireEvent.keyDown(campo, { key: "Enter" });
      expect(criarPasta).toHaveBeenCalledTimes(1);
      await act(async () => terminar({ erro: "Não foi possível criar a pasta. Tente novamente." }));
      expect(document.activeElement).toBe(campo);
      expect(campo.readOnly).toBe(false);
    });

    // Achado do Codex no PR #346: salvar a obra com a pasta ainda em
    // criação a gravava na pasta anterior, e a nova nascia vazia.
    it("enquanto a pasta é criada, a obra não pode ser salva", async () => {
      let terminar;
      criarPasta.mockImplementationOnce(
        (nome) =>
          new Promise((r) => {
            terminar = () => {
              useStore.setState({ colecoes: [{ nome }] });
              r({ nome });
            };
          })
      );
      render(<ObraForm />);
      fireEvent.change(screen.getByLabelText("Nome *"), { target: { value: "Naruto" } });
      const campo = abrirCriacao();
      fireEvent.change(campo, { target: { value: "Shounen" } });
      fireEvent.keyDown(campo, { key: "Enter" });
      const adicionar = screen.getByRole("button", { name: "Adicionar", exact: true });
      await waitFor(() => expect(adicionar.disabled).toBe(true));
      fireEvent.click(adicionar);
      expect(salvarObra).not.toHaveBeenCalled();
      await act(async () => terminar());
      expect(adicionar.disabled).toBe(false);
      fireEvent.click(adicionar);
      await waitFor(() =>
        expect(salvarObra).toHaveBeenCalledWith(
          expect.objectContaining({ name: "Naruto", serie: "Shounen" })
        )
      );
    });

    it("se a pasta já existia em outro aparelho, o erro vira escolha", async () => {
      criarPasta.mockImplementationOnce(async (nome) => {
        useStore.setState({ colecoes: [{ nome }] });
        return { erro: "Já existe uma pasta com esse nome." };
      });
      render(<ObraForm />);
      const campo = abrirCriacao();
      fireEvent.change(campo, { target: { value: "Shounen" } });
      fireEvent.click(screen.getByRole("button", { name: "Criar" }));
      await waitFor(() => expect(screen.getByLabelText("Pasta").value).toBe("Shounen"));
      expect(screen.queryByRole("alert")).toBeNull();
      expect(screen.queryByLabelText("Nome da nova pasta")).toBeNull();
    });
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

  // O `.cards` carrega o respiro do `+` no celular: vazio, ele abria um
  // vão de ~100px entre a meta semanal e a lista compacta.
  it("no compacto, a fileira de pastas vazias só existe quando há uma", () => {
    useStore.setState({ viewMode: "compacto", obras: [obra("1", null)], colecoes: [] });
    const { container, rerender } = render(<Estante />);
    expect(container.querySelector(".cards")).toBeNull();
    act(() => useStore.setState({ colecoes: [{ nome: "Vazia" }] }));
    rerender(<Estante />);
    expect(container.querySelector(".cards.pastas-vazias")).toBeTruthy();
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
    fireEvent.click(screen.getByRole("button", { name: /^Antiga/ }));
    expect(useStore.getState().pastaAberta).toBe("Antiga");
    expect(useStore.getState().pastasAberto).toBe(false);
  });
});

// ---------- o botão de excluir (pedido do dono, 13/10) ----------
describe("excluir pasta pela tela", () => {
  const excluirPasta = vi.fn(async () => ({ ok: true }));
  beforeEach(() => {
    excluirPasta.mockClear();
    useStore.setState({ excluirPasta, colecaoOcupada: new Set() });
  });

  it("na tela da pasta, confirma dizendo o que acontece com as obras", () => {
    useStore.setState({
      obras: [obra("1", "Antiga"), obra("2", "Antiga")],
      colecoes: [{ nome: "Antiga", visibilidade: "link" }],
      pastaAberta: "Antiga",
    });
    render(<Estante />);
    const gatilho = screen.getByRole("button", { name: "Excluir pasta" });
    fireEvent.click(gatilho);
    expect(gatilho.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText(/As 2 obras dela continuam na estante, sem pasta\./)).toBeTruthy();
    expect(screen.getByText(/A lista publicada sai do ar\./)).toBeTruthy();
    // o foco vai para o lado seguro
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Cancelar" }));
    expect(excluirPasta).not.toHaveBeenCalled();
    const confirmar = screen
      .getAllByRole("button", { name: "Excluir pasta" })
      .find((b) => b !== gatilho);
    fireEvent.click(confirmar);
    expect(excluirPasta).toHaveBeenCalledWith("Antiga");
  });

  it("cancelar fecha a confirmação e devolve o foco ao botão", () => {
    useStore.setState({ obras: [], colecoes: [{ nome: "Vazia" }], pastaAberta: "Vazia" });
    render(<Estante />);
    const gatilho = screen.getByRole("button", { name: "Excluir pasta" });
    fireEvent.click(gatilho);
    expect(screen.getByText(/Ela está vazia\./)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByText(/Ela está vazia\./)).toBeNull();
    expect(document.activeElement).toBe(gatilho);
  });

  // Na janela Pastas o Escape fecharia a janela inteira.
  it("na janela Pastas, cada linha exclui a sua e o Escape fecha só a confirmação", () => {
    const fecharPastas = vi.fn();
    useStore.setState({
      obras: [obra("1", "Antiga")],
      colecoes: [{ nome: "Vazia" }],
      pastasAberto: true,
      fecharPastas,
    });
    render(<PastasModal />);
    fireEvent.click(screen.getByRole("button", { name: "Excluir pasta Antiga" }));
    expect(screen.getByText(/A obra dela continua na estante, sem pasta\./)).toBeTruthy();
    fireEvent.keyDown(screen.getByRole("button", { name: "Cancelar" }), { key: "Escape" });
    expect(screen.queryByText(/A obra dela continua/)).toBeNull();
    expect(fecharPastas).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Excluir pasta Vazia" }));
    fireEvent.click(screen.getByRole("button", { name: "Excluir pasta", exact: true }));
    expect(excluirPasta).toHaveBeenCalledWith("Vazia");
  });

  it("enquanto exclui, os botões não repetem a ação nem fecham a confirmação", () => {
    useStore.setState({
      obras: [],
      colecoes: [{ nome: "Vazia" }],
      pastaAberta: "Vazia",
      colecaoOcupada: new Set(["Vazia"]),
    });
    render(<Estante />);
    fireEvent.click(screen.getByRole("button", { name: "Excluir pasta" }));
    const excluindo = screen.getByRole("button", { name: "Excluindo…" });
    expect(excluindo.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(excluindo);
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(excluirPasta).not.toHaveBeenCalled();
    expect(screen.getByText(/Ela está vazia\./)).toBeTruthy();
  });
});
