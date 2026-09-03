import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useStore } from "../store/useStore";
import { useSync } from "./useSync";

// ---------- a fila esperava um `online` que podia nunca vir ----------
// `useSync` chamava `sincronizar()` na montagem, com dependências que são
// todas ações de referência fixa — uma vez só, no início. E no início não
// há sessão: quem a restaura é o `useAuth`, num efeito que roda depois, e
// `sincronizar` desiste na primeira linha quando não há `user`.
//
// Quem abrisse o app com alteração guardada da sessão anterior ficava
// esperando um evento `online`. Num aparelho que já está conectado, esse
// evento pode não acontecer — a alteração ficava parada até a rede
// piscar ou a pessoa fechar e abrir com sorte de ordem.

function AppFalso() {
  useSync();
  return <div>árvore</div>;
}

const sincronizar = vi.fn(async () => {});

beforeEach(() => {
  sincronizar.mockClear();
  useStore.setState({
    user: null,
    sincronizar,
    mostrarToast: vi.fn(),
    gravarCapsPendentes: vi.fn(),
  });
});

afterEach(cleanup);

describe("a sincronização espera a sessão", () => {
  it("não tenta enviar antes de haver usuário", () => {
    render(<AppFalso />);
    expect(sincronizar, "tentou sincronizar sem sessão").not.toHaveBeenCalled();
  });

  // O caso que dava o defeito: o app monta, a sessão chega depois.
  it("envia assim que a sessão é restaurada", () => {
    render(<AppFalso />);
    expect(sincronizar).not.toHaveBeenCalled();

    act(() => useStore.setState({ user: { id: "u1" } }));
    expect(sincronizar, "a fila não subiu quando a sessão chegou").toHaveBeenCalledTimes(1);
  });

  it("quem monta já com sessão sincroniza na hora", () => {
    act(() => useStore.setState({ user: { id: "u1" } }));
    render(<AppFalso />);
    expect(sincronizar).toHaveBeenCalledTimes(1);
  });

  // ---------- e não repete a cada renovação de token ----------
  // O Supabase entrega um objeto `user` NOVO de hora em hora. Se o efeito
  // dependesse do objeto, cada renovação dispararia um envio inteiro.
  it("um user novo com o mesmo id não dispara de novo", () => {
    act(() => useStore.setState({ user: { id: "u1" } }));
    render(<AppFalso />);
    expect(sincronizar).toHaveBeenCalledTimes(1);

    act(() => useStore.setState({ user: { id: "u1", token: "renovado" } }));
    expect(sincronizar, "renovar o token disparou uma sincronização").toHaveBeenCalledTimes(1);
  });

  it("trocar de conta sincroniza a conta nova", () => {
    act(() => useStore.setState({ user: { id: "u1" } }));
    render(<AppFalso />);
    act(() => useStore.setState({ user: { id: "u2" } }));
    expect(sincronizar).toHaveBeenCalledTimes(2);
  });

  it("sair não dispara envio", () => {
    act(() => useStore.setState({ user: { id: "u1" } }));
    render(<AppFalso />);
    sincronizar.mockClear();
    act(() => useStore.setState({ user: null }));
    expect(sincronizar).not.toHaveBeenCalled();
  });
});
