import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, act, waitFor } from "@testing-library/react";

let capturarOnMsg;
const listarMensagens = vi.fn();
vi.mock("../../../services/chatService", () => ({
  listarMensagens: (...a) => listarMensagens(...a),
  listarMensagensGrupo: vi.fn(async () => []),
  enviarMensagem: vi.fn(async () => {}),
  enviarMensagemGrupo: vi.fn(async () => {}),
  assinarChat: (cfg, onMsg) => {
    capturarOnMsg = onMsg;
    return () => {};
  },
}));
vi.mock("../../../services/socialService", () => ({
  outroLado: (a, meu) => (a.de === meu ? a.para : a.de),
}));

import { useStore } from "../../../store/useStore";
import Conversa from "../Conversa";

const base = { user: { id: "u1" }, nomes: {}, toast: null, amizades: [], grupos: [], naoLidas: [] };
const abrir = (id, nome) =>
  act(() => useStore.setState({ ...base, chatAberto: { tipo: "amigo", id, nome } }));

beforeEach(() => {
  capturarOnMsg = null;
  listarMensagens.mockReset();
});
afterEach(cleanup);

// ---------- trocar de conversa não pode arrastar a anterior ----------
// Defeito visto no site em produção: ao mudar de conversa, a anterior
// continuava na tela, e só um F5 resolvia — que é o único jeito de
// remontar o componente, porque a coluna da direita é a MESMA para todas
// as conversas.
//
// A causa era o histórico MESCLAR com o que já estava na tela em vez de
// substituir. A mescla existe por um bom motivo (ver
// `conversa-corrida.test.jsx`), mas partia de uma lista que podia ser de
// outra pessoa.
describe("ao trocar de conversa, a anterior não fica na tela", () => {
  it("nem enquanto o histórico novo carrega, nem depois que ele chega", async () => {
    listarMensagens.mockResolvedValue([
      { id: "a1", de: "duller", texto: "papo do Duller", created_at: "2026-07-24T12:00:00Z" },
    ]);
    abrir("duller", "Duller");
    const { container } = render(<Conversa />);
    await waitFor(() => expect(container.textContent).toContain("papo do Duller"));

    // A segunda conversa demora a responder: é exatamente a janela em que
    // a pessoa fica olhando para a tela.
    let resolverSegundo;
    listarMensagens.mockReturnValue(new Promise((r) => (resolverSegundo = r)));
    abrir("nina", "Nina");

    await waitFor(() => expect(listarMensagens).toHaveBeenCalledTimes(2));
    expect(
      container.textContent,
      "a conversa anterior ficou na tela durante o carregamento"
    ).not.toContain("papo do Duller");

    await act(async () => {
      resolverSegundo([
        { id: "b1", de: "nina", texto: "papo da Nina", created_at: "2026-07-24T13:00:00Z" },
      ]);
    });

    await waitFor(() => expect(container.textContent).toContain("papo da Nina"));
    expect(
      container.textContent,
      "o histórico novo mesclou com o da conversa anterior"
    ).not.toContain("papo do Duller");
  });

  // A mescla continua valendo DENTRO da conversa certa: o que o tempo
  // real entregou para a Nina enquanto o histórico dela vinha a caminho
  // não pode sumir junto com o que era do Duller.
  it("mas a mensagem que o tempo real entregou para a conversa NOVA sobrevive", async () => {
    listarMensagens.mockResolvedValue([
      { id: "a1", de: "duller", texto: "papo do Duller", created_at: "2026-07-24T12:00:00Z" },
    ]);
    abrir("duller", "Duller");
    const { container } = render(<Conversa />);
    await waitFor(() => expect(container.textContent).toContain("papo do Duller"));

    let resolverSegundo;
    listarMensagens.mockReturnValue(new Promise((r) => (resolverSegundo = r)));
    abrir("nina", "Nina");
    await waitFor(() => expect(listarMensagens).toHaveBeenCalledTimes(2));

    act(() => {
      capturarOnMsg({
        id: "b2",
        de: "nina",
        texto: "cheguei antes do histórico",
        created_at: "2026-07-24T13:00:05Z",
      });
    });

    await act(async () => {
      resolverSegundo([
        { id: "b1", de: "nina", texto: "papo da Nina", created_at: "2026-07-24T13:00:00Z" },
      ]);
    });

    await waitFor(() => expect(container.textContent).toContain("papo da Nina"));
    expect(container.textContent).toContain("cheguei antes do histórico");
    expect(container.textContent).not.toContain("papo do Duller");
  });
});
