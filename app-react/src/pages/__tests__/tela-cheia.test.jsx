import { describe, it, expect, beforeEach, vi, afterEach } from "vitest";
import { render, cleanup } from "@testing-library/react";

vi.mock("../../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async () => ({})),
  criarObra: vi.fn(async (o) => o),
  removerObra: vi.fn(async () => {}),
}));
vi.mock("../../services/statsService", () => ({
  registrarLeituraNoBanco: vi.fn(async () => ({})),
  leiturasPorSemana: vi.fn(async () => ({ inicios: [], valores: [] })),
  leiturasRecentes: vi.fn(async () => []),
  leiturasDaObra: vi.fn(async () => []),
  inicioSemana: (d) => d,
}));
vi.mock("../../services/chatService", () => ({
  listarMensagens: vi.fn(async () => []),
  listarMensagensGrupo: vi.fn(async () => []),
  enviarMensagem: vi.fn(async () => {}),
  enviarMensagemGrupo: vi.fn(async () => {}),
  assinarChat: () => () => {},
}));

import { useStore } from "../../store/useStore";
import HomePage from "../HomePage";

const base = {
  user: { id: "u1" },
  obras: [],
  carregando: false,
  toast: null,
  selecionadas: [],
  amigoAberto: null,
  amigoPerfilAberto: null,
  chatAberto: null,
  amizades: [],
  grupos: [],
  nomes: {},
  naoLidas: [],
};

// A conversa só ocupa a janela inteira (painel rolando por dentro, campo
// de escrever sempre à vista) porque o CSS pendura tudo nesta classe. Se
// ela sumir do elemento raiz, o layout volta a crescer com o histórico e
// empurra o campo de escrever para fora da tela — sem quebrar nada, o que
// faria o estrago passar despercebido.
describe("classe tela-cheia da aba de conversas", () => {
  beforeEach(() => useStore.setState(base));
  afterEach(cleanup);

  const raiz = () => document.querySelector("#app-view");

  const conversa = { tipo: "amigo", id: "u2", nome: "Yorick" };

  it("marca a raiz quando há uma conversa aberta", () => {
    useStore.setState({ ...base, secao: "social", abaSocial: "amigos", chatAberto: conversa });
    render(<HomePage />);
    expect(raiz().classList.contains("tela-cheia")).toBe(true);
  });

  // sem conversa a mesma aba mostra os convites, que são conteúdo comum:
  // prender a altura ali cortaria a lista de convites
  it("não marca na mesma aba sem conversa escolhida", () => {
    useStore.setState({ ...base, secao: "social", abaSocial: "amigos", chatAberto: null });
    render(<HomePage />);
    expect(raiz().classList.contains("tela-cheia")).toBe(false);
  });

  it("não marca nas outras abas do social", () => {
    useStore.setState({ ...base, secao: "social", abaSocial: "grupos", chatAberto: conversa });
    render(<HomePage />);
    expect(raiz().classList.contains("tela-cheia")).toBe(false);
  });

  it("não marca na estante", () => {
    useStore.setState({ ...base, secao: "lib", abaSocial: "amigos", chatAberto: conversa });
    render(<HomePage />);
    expect(raiz().classList.contains("tela-cheia")).toBe(false);
  });

  it("não marca enquanto se olha o perfil de um amigo", () => {
    useStore.setState({
      ...base,
      secao: "social",
      abaSocial: "amigos",
      chatAberto: conversa,
      amigoPerfilAberto: { id: "u2", nome: "Yorick" },
    });
    render(<HomePage />);
    expect(raiz().classList.contains("tela-cheia")).toBe(false);
  });
});
