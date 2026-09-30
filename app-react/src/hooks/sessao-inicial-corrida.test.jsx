import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";
import { create } from "zustand";

const auth = vi.hoisted(() => ({ getSession: vi.fn(), callback: null, unsubscribe: vi.fn() }));
vi.mock("../lib/supabase", () => ({
  sb: {
    auth: {
      getSession: (...args) => auth.getSession(...args),
      onAuthStateChange: (cb) => {
        auth.callback = cb;
        return { data: { subscription: { unsubscribe: auth.unsubscribe } } };
      },
    },
  },
}));
vi.mock("../store/useStore", () => ({
  useStore: create((set) => ({
    user: null,
    setUser: (user) => set({ user }),
    setPerfil: vi.fn(),
    carregarObras: vi.fn(),
    carregarSocial: vi.fn(),
    sincronizarMeta: vi.fn(),
    abrirRecovery: vi.fn(),
  })),
}));
vi.mock("../services/perfilService", () => ({
  buscarPerfil: vi.fn(async () => null),
  reivindicarNick: vi.fn(async () => null),
}));
import { useAuth } from "./useAuth";
import { useStore } from "../store/useStore";

let resolver;
beforeEach(() => {
  useStore.setState({ user: null });
  auth.getSession.mockImplementation(() => new Promise((r) => (resolver = r)));
  auth.unsubscribe.mockClear();
});
afterEach(cleanup);

it("uma sessão inicial atrasada não desfaz um logout mais recente", async () => {
  const { result } = renderHook(useAuth);
  await act(async () => auth.callback("SIGNED_OUT", null));
  await act(async () => resolver({ data: { session: { user: { id: "A" } } } }));
  expect(useStore.getState().user).toBeNull();
  expect(result.current.carregandoSessao).toBe(false);
});

it("a resposta inicial não substitui a conta que acabou de entrar", async () => {
  renderHook(useAuth);
  await act(async () => auth.callback("SIGNED_IN", { user: { id: "B" } }));
  await act(async () => resolver({ data: { session: { user: { id: "A" } } } }));
  expect(useStore.getState().user.id).toBe("B");
});

it("um erro ao restaurar a sessão libera o carregamento", async () => {
  auth.getSession.mockRejectedValueOnce(new Error("storage unavailable"));
  const { result } = renderHook(useAuth);
  await act(async () => {});
  expect(result.current.carregandoSessao).toBe(false);
});

it("a resposta que chega depois de desmontar não altera a sessão", async () => {
  const { unmount } = renderHook(useAuth);
  unmount();
  await act(async () => resolver({ data: { session: { user: { id: "A" } } } }));
  expect(useStore.getState().user).toBeNull();
  expect(auth.unsubscribe).toHaveBeenCalledOnce();
});
