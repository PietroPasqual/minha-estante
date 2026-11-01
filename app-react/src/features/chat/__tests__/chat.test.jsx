import { describe, it, expect, beforeEach, vi, afterEach } from "vitest";
import { render, cleanup, waitFor, fireEvent } from "@testing-library/react";
vi.mock("../../../services/chatService", () => ({
  listarMensagens: vi.fn(async () => [
    { id: "m1", de: "amigo", texto: "oi", created_at: "2026-07-24T12:00:00Z" },
  ]),
  listarMensagensGrupo: vi.fn(async () => []),
  enviarMensagem: vi.fn(async () => {}),
  enviarMensagemGrupo: vi.fn(async () => {}),
  assinarChat: vi.fn(() => () => {}),
}));
vi.mock("../../../services/socialService", () => ({
  outroLado: (a, meu) => (a.de === meu ? a.para : a.de),
  // A aba Amigos ganhou o cartão de sugestões, e ele pergunta ao
  // serviço assim que monta. Vazio aqui: o que este arquivo cobre é a
  // conversa, e o cartão se esconde sozinho quando não há sugestão.
  sugestoesDePerfil: vi.fn(async () => []),
}));
import { useStore } from "../../../store/useStore";
import Conversa from "../Conversa";
import Conversas from "../Conversas";

const comConversa = {
  user: { id: "u1" },
  chatAberto: { tipo: "amigo", id: "amigo", nome: "Duller" },
  nomes: {},
  toast: null,
  amizades: [],
  grupos: [],
  naoLidas: [],
};

describe("Conversa renderiza", () => {
  beforeEach(() => useStore.setState(comConversa));
  afterEach(cleanup);

  it("monta sem quebrar", async () => {
    const { container } = render(<Conversa />);
    await waitFor(() => expect(container.querySelector(".conversa")).toBeTruthy());
  });
});

// A tela preta no celular vinha daqui: rolar até a última mensagem
// lançava erro e derrubava o app inteiro.
describe("chat resiste a ambiente sem scrollIntoView", () => {
  beforeEach(() => useStore.setState(comConversa));
  afterEach(cleanup);

  it("abre e mostra as mensagens mesmo assim", async () => {
    const { container } = render(<Conversa />);
    await waitFor(() => expect(container.querySelector(".conversa")).toBeTruthy());
    expect(container.textContent).toContain("oi");
    expect(container.textContent).toContain("Duller");
  });

  it("mostra a barra de digitar", async () => {
    const { container } = render(<Conversa />);
    await waitFor(() => expect(container.querySelector("#chat-input")).toBeTruthy());
    expect(container.querySelector(".btn-enviar")).toBeTruthy();
  });
});

// O chat virou duas colunas (lista + conversa) em vez de um modal por
// cima de tudo, como Discord/WhatsApp Web.
describe("Conversas: lista ao lado da conversa", () => {
  afterEach(cleanup);

  it("lista amigos e grupos na coluna da esquerda", () => {
    useStore.setState({
      ...comConversa,
      chatAberto: null,
      amizades: [{ id: "a1", de: "u1", para: "u2", status: "aceita" }],
      grupos: [{ id: "g1", nome: "Leitores de Manhwa", emoji: "📚" }],
      nomes: { u2: { nome: "Yorick" } },
    });
    const { container } = render(<Conversas />);
    const itens = [...container.querySelectorAll(".side-item")].map((n) => n.textContent);
    expect(itens.join(" ")).toContain("Yorick");
    expect(itens.join(" ")).toContain("Leitores de Manhwa");
  });

  // As abas Amigos e Conversas viraram uma só: sem conversa escolhida, o
  // miolo mostra o que sobrou da antiga aba Amigos — convidar pelo @nick
  // e responder convites. Se isso sumir, não há mais como fazer amizade.
  it("sem conversa escolhida, mostra os convites no lugar da conversa", () => {
    useStore.setState({
      ...comConversa,
      chatAberto: null,
      amizades: [{ id: "a1", de: "u1", para: "u2", status: "aceita" }],
      nomes: { u2: { nome: "Yorick" } },
    });
    const { container } = render(<Conversas />);
    expect(container.querySelector("#con-nick")).toBeTruthy();
    expect(container.textContent).toContain("Escolha alguém na lista");
  });

  // Com uma conversa aberta, o painel da direita é a conversa e o campo
  // do @nick sai de cena: os atalhos da lista são o caminho de volta.
  it("+ Amigo e + Grupo fecham a conversa e mostram o convite; o número dos convites aparece", () => {
    useStore.setState({
      ...comConversa,
      amizades: [
        { id: "a1", de: "u1", para: "u2", status: "aceita" },
        { id: "a2", de: "u3", para: "u1", status: "pendente" },
      ],
      nomes: { u2: { nome: "Yorick" }, u3: { nome: "Ana" } },
    });
    const { container, getByRole } = render(<Conversas />);
    expect(container.querySelector("#con-nick")).toBeNull();
    const botaoAmigo = getByRole("button", { name: /\+ Amigo/ });
    expect(botaoAmigo.textContent).toContain("1");

    fireEvent.click(getByRole("button", { name: /\+ Grupo/ }));
    expect(useStore.getState().chatAberto).toBeNull();
    expect(container.querySelector("#con-nick")).toBeTruthy();
  });

  // a lista da esquerda absorveu a informação que a aba Amigos repetia
  it("mostra o que cada amigo está lendo embaixo do nome", () => {
    useStore.setState({
      ...comConversa,
      chatAberto: null,
      amizades: [{ id: "a1", de: "u1", para: "u2", status: "aceita" }],
      nomes: { u2: { nome: "Yorick" } },
      atividade: {
        u2: {
          name: "Berserk",
          chapter: 370,
          status: "lendo",
          updated_at: new Date().toISOString(),
        },
      },
    });
    const { container } = render(<Conversas />);
    expect(container.querySelector(".side-sub").textContent).toContain("Berserk");
  });

  it("marca como ativa a conversa aberta", () => {
    useStore.setState({
      ...comConversa,
      chatAberto: { tipo: "amigo", id: "u2", nome: "Yorick" },
      amizades: [{ id: "a1", de: "u1", para: "u2", status: "aceita" }],
      nomes: { u2: { nome: "Yorick" } },
    });
    const { container } = render(<Conversas />);
    const ativo = container.querySelector(".side-item.ativo");
    expect(ativo).toBeTruthy();
    expect(ativo.textContent).toContain("Yorick");
  });

  it("sem amigos nem grupos, some com a coluna vazia e explica o que fazer", () => {
    useStore.setState({ ...comConversa, chatAberto: null, amizades: [], grupos: [] });
    const { container } = render(<Conversas />);
    expect(container.querySelector(".social-side")).toBeNull();
    expect(container.textContent).toContain("Convide alguém pelo @nick");
  });
});
