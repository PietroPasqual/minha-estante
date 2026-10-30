import { describe, it, expect, beforeEach, vi, afterEach } from "vitest";
import { render, cleanup, waitFor, screen, fireEvent } from "@testing-library/react";

const listarMensagens = vi.hoisted(() => vi.fn());
vi.mock("../../../services/chatService", () => ({
  listarMensagens: (...a) => listarMensagens(...a),
  listarMensagensGrupo: vi.fn(async () => []),
  enviarMensagem: vi.fn(async () => {}),
  enviarMensagemGrupo: vi.fn(async () => {}),
  assinarChat: vi.fn(() => () => {}),
  marcarLidaNoServidor: vi.fn(async () => {}),
}));
vi.mock("../../../services/socialService", () => ({
  outroLado: (a, meu) => (a.de === meu ? a.para : a.de),
}));

import { useStore } from "../../../store/useStore";
import Conversa from "../Conversa";

// ---------- a recomendação vira cartão ----------
const montar = (obras = []) => {
  useStore.setState({
    user: { id: "eu" },
    nomes: { ana: { nome: "Ana" } },
    grupos: [],
    obras,
    chatAberto: { tipo: "amigo", id: "ana", nome: "Ana" },
    importarDoAmigo: vi.fn(),
  });
  render(<Conversa />);
};

beforeEach(() => {
  vi.clearAllMocks();
  listarMensagens.mockResolvedValue([
    {
      id: "m1",
      de: "ana",
      texto: "📚 Recomendo: Frieren · Anime (dei 10/10)\n💬 Assiste!",
      created_at: "2026-10-01T10:00:00Z",
    },
  ]);
});
afterEach(cleanup);

describe("a recomendação recebida no chat", () => {
  it("mostra o recado e guarda a obra na Fila com um toque", async () => {
    montar();
    await waitFor(() => expect(screen.getByText("“Assiste!”")).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "＋ Fila" }));
    expect(useStore.getState().importarDoAmigo).toHaveBeenCalledWith(
      expect.objectContaining({ name: "Frieren", tipo: "anime" }),
      "ana"
    );
  });

  it("quem já tem a obra vê “✓ Na sua estante”", async () => {
    montar([{ id: "x", name: "Frieren", tipo: "anime", chapter: 3 }]);
    await waitFor(() => expect(screen.getByText("✓ Na sua estante")).toBeTruthy());
    expect(screen.queryByRole("button", { name: "＋ Fila" })).toBeNull();
  });
});
