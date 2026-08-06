import { describe, it, expect, vi } from "vitest";
import { render } from "@testing-library/react";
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
import Conversa from "../../features/chat/Conversa";

// O painel de conversa fica montado o tempo todo na aba Conversas, e
// passa por momentos SEM conversa escolhida (ao entrar na aba, ao voltar
// da conversa no celular). Nesses instantes ele não pode quebrar.
describe("conversa sem nada escolhido", () => {
  it("chatAberto null não derruba o componente", () => {
    useStore.setState({ user: { id: "u1" }, chatAberto: null, nomes: {}, toast: null });
    let erro = null;
    try {
      render(<Conversa />);
    } catch (e) {
      erro = e.message;
    }
    expect(erro).toBeNull();
  });

  it("mostra o convite para escolher alguém", () => {
    useStore.setState({ user: { id: "u1" }, chatAberto: null, nomes: {}, toast: null });
    const { container } = render(<Conversa />);
    expect(container.querySelector(".conversa-vazia")).toBeTruthy();
  });
});
