import { describe, it, expect, beforeEach, vi, afterEach } from "vitest";
import { render, cleanup, waitFor } from "@testing-library/react";
vi.mock("../../../services/chatService", () => ({
  listarMensagens: vi.fn(async () => [{ id: "m1", de: "amigo", texto: "oi", created_at: "2026-07-24T12:00:00Z" }]),
  listarMensagensGrupo: vi.fn(async () => []),
  enviarMensagem: vi.fn(async () => {}), enviarMensagemGrupo: vi.fn(async () => {}),
  assinarChat: vi.fn(() => () => {}),
}));
import { useStore } from "../../../store/useStore";
import ChatModal from "../ChatModal";

describe("ChatModal renderiza", () => {
  beforeEach(() => useStore.setState({
    user: { id: "u1" }, chatAberto: { tipo: "amigo", id: "amigo", nome: "Duller" },
    nomes: {}, toast: null,
  }));
  afterEach(cleanup);

  it("monta sem quebrar", async () => {
    const { container } = render(<ChatModal />);
    await waitFor(() => expect(container.querySelector(".chat-modal")).toBeTruthy());
    console.log("  conteúdo:", container.textContent.slice(0, 60));
  });
});

// A tela preta no celular vinha daqui: rolar até a última mensagem
// lançava erro e derrubava o app inteiro.
describe("chat resiste a ambiente sem scrollIntoView", () => {
  beforeEach(() => useStore.setState({
    user: { id: "u1" }, chatAberto: { tipo: "amigo", id: "amigo", nome: "Duller" },
    nomes: {}, toast: null,
  }));
  afterEach(cleanup);

  it("abre e mostra as mensagens mesmo assim", async () => {
    const { container } = render(<ChatModal />);
    await waitFor(() => expect(container.querySelector(".chat-modal")).toBeTruthy());
    expect(container.textContent).toContain("oi");
    expect(container.textContent).toContain("Duller");
  });

  it("mostra a barra de digitar", async () => {
    const { container } = render(<ChatModal />);
    await waitFor(() => expect(container.querySelector("#chat-input")).toBeTruthy());
    expect(container.querySelector(".btn-enviar")).toBeTruthy();
  });
});
