import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, act, fireEvent, waitFor } from "@testing-library/react";

let capturarOnMsg;
const listarMensagens = vi.fn();
const enviarMensagem = vi.fn(async () => {});
vi.mock("../../../services/chatService", () => ({
  listarMensagens: (...a) => listarMensagens(...a),
  listarMensagensGrupo: vi.fn(async () => []),
  enviarMensagem: (...a) => enviarMensagem(...a),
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

const comConversa = {
  user: { id: "u1" },
  chatAberto: { tipo: "amigo", id: "amigo", nome: "Duller" },
  nomes: {},
  toast: null,
  amizades: [],
  grupos: [],
  naoLidas: [],
};

beforeEach(() => {
  capturarOnMsg = null;
  listarMensagens.mockReset();
  enviarMensagem.mockClear();
});
afterEach(cleanup);

// Uma mensagem chegando pelo canal de tempo real ANTES de o histórico
// responder não pode sumir quando o histórico finalmente chega — o
// `.then((m) => setMsgs(m))` do histórico substituía a lista inteira.
describe("mensagem em tempo real que chega antes do histórico não some", () => {
  it("mescla o histórico com o que o tempo real já tinha entregue", async () => {
    let resolverHistorico;
    listarMensagens.mockReturnValue(new Promise((r) => (resolverHistorico = r)));

    useStore.setState(comConversa);
    const { container } = render(<Conversa />);

    await waitFor(() => expect(capturarOnMsg).toBeTruthy());

    // chega enquanto o painel ainda mostra "carregando…" — o histórico
    // (abaixo) só vai responder depois
    act(() => {
      capturarOnMsg({
        id: "nova",
        de: "amigo",
        texto: "cheguei primeiro",
        created_at: "2026-07-24T12:00:05Z",
      });
    });

    // só agora o histórico (mais antigo, sem a mensagem nova) responde
    await act(async () => {
      resolverHistorico([
        { id: "m1", de: "amigo", texto: "oi", created_at: "2026-07-24T12:00:00Z" },
      ]);
    });

    await waitFor(() => expect(container.textContent).toContain("oi"));
    expect(container.textContent).toContain("cheguei primeiro");
  });
});

// Todo outro lugar de texto livre (post, repost, comentário, resenha) já
// passava pelo filtro — o chat era o único que faltava.
describe("Conversa — filtro de baixo calão", () => {
  it("com palavrão, não envia e avisa com a palavra censurada", async () => {
    listarMensagens.mockResolvedValue([]);
    useStore.setState(comConversa);
    const { container } = render(<Conversa />);
    await waitFor(() => expect(container.querySelector("#chat-input")).toBeTruthy());

    fireEvent.change(container.querySelector("#chat-input"), { target: { value: "isso é bosta" } });
    fireEvent.click(container.querySelector(".btn-enviar"));

    await waitFor(() => expect(useStore.getState().toast).toBeTruthy());
    expect(useStore.getState().toast.msg).toContain("b***a");
    expect(enviarMensagem).not.toHaveBeenCalled();
    expect(container.querySelector("#chat-input").value).toBe("isso é bosta");
  });
});
