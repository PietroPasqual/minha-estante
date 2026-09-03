import { describe, it, expect, beforeEach, vi, afterEach } from "vitest";
import { render, cleanup, fireEvent, waitFor, screen } from "@testing-library/react";

const enviarMensagem = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("../../../services/chatService", () => ({
  listarMensagens: vi.fn(async () => []),
  listarMensagensGrupo: vi.fn(async () => []),
  enviarMensagem: (...a) => enviarMensagem(...a),
  enviarMensagemGrupo: vi.fn(async () => {}),
  assinarChat: vi.fn(() => () => {}),
}));
vi.mock("../../../services/socialService", () => ({
  outroLado: (a, meu) => (a.de === meu ? a.para : a.de),
}));

import { useStore } from "../../../store/useStore";
import Conversa from "../Conversa";

const base = {
  user: { id: "u1" },
  chatAberto: { tipo: "amigo", id: "amigo", nome: "Duller" },
  nomes: {},
  toast: null,
  amizades: [],
  grupos: [],
  naoLidas: [],
};

beforeEach(() => {
  enviarMensagem.mockClear();
  useStore.setState(base);
});
afterEach(cleanup);

const campo = async () => {
  render(<Conversa />);
  return await waitFor(() => screen.getByLabelText("Mensagem"));
};

// ---------- o Enter que confirma o IME não é o de enviar ----------
// Quem escreve em japonês, chinês ou coreano digita em romaji, vê a
// lista de candidatos e aperta Enter para ESCOLHER um deles. Esse Enter
// chega como `keydown` igualzinho ao de enviar — e a mensagem saía pela
// metade, com o texto ainda em composição. Num app de mangá isso não é
// hipótese distante.
describe("Enter no chat", () => {
  it("envia quando não há IME no meio", async () => {
    const c = await campo();
    fireEvent.change(c, { target: { value: "oi" } });
    fireEvent.keyDown(c, { key: "Enter" });
    await waitFor(() => expect(enviarMensagem).toHaveBeenCalledWith("amigo", "oi"));
  });

  it("não envia enquanto o IME está compondo", async () => {
    const c = await campo();
    fireEvent.change(c, { target: { value: "にほんご" } });
    fireEvent.keyDown(c, { key: "Enter", isComposing: true });
    expect(enviarMensagem).not.toHaveBeenCalled();
    // e o que foi digitado continua lá para a pessoa terminar
    expect(c.value).toBe("にほんご");
  });
});

// ---------- `Date.now()` empata ----------
// Duas mensagens no mesmo milissegundo nasciam com o MESMO id, e a
// consequência aparece no caminho de ERRO: quando um envio falha, a tela
// remove a mensagem otimista com
// `filter(x => x.id !== otimista.id)` — e com o id repetido isso apaga
// as DUAS, inclusive a que já tinha chegado ao banco.
//
// O relógio é congelado de propósito: com `Date.now()` livre, o teste
// dependeria de as duas mensagens caírem no mesmo milissegundo para
// falhar, e passaria em máquina lenta mesmo com o defeito no lugar.
describe("a mensagem otimista tem id próprio", () => {
  it("a que falhou some sozinha, sem levar a que deu certo", async () => {
    vi.spyOn(Date, "now").mockReturnValue(1_700_000_000_000);
    const c = await campo();

    fireEvent.change(c, { target: { value: "uma" } });
    fireEvent.keyDown(c, { key: "Enter" });
    await waitFor(() => expect(enviarMensagem).toHaveBeenCalledTimes(1));

    enviarMensagem.mockRejectedValueOnce(new Error("caiu a rede"));
    fireEvent.change(c, { target: { value: "outra" } });
    fireEvent.keyDown(c, { key: "Enter" });
    await waitFor(() => expect(enviarMensagem).toHaveBeenCalledTimes(2));

    await waitFor(() => expect(screen.queryByText("outra")).toBeNull());
    expect(
      screen.queryByText("uma"),
      "a mensagem que deu certo sumiu junto com a que falhou"
    ).toBeTruthy();

    Date.now.mockRestore();
  });
});
