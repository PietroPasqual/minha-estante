import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { renderHook, cleanup, waitFor } from "@testing-library/react";
import { _reiniciar } from "../lib/armazenamento";
import {
  CHAVE_DEMONSTRACAO,
  guardarObrasDaDemonstracao,
  obrasDaDemonstracao,
} from "../lib/demonstracaoGuardada";
import { useStore } from "../store/useStore";
import { useObrasDaDemonstracao, CHAVE } from "./useObrasDaDemonstracao";

// ---------- no primeiro login depois da demonstração, oferecer ----------
beforeEach(() => {
  _reiniciar();
  localStorage.clear();
  useStore.setState({ user: null, carregando: false, mostrarToast: vi.fn(), fecharToast: vi.fn() });
});
afterEach(cleanup);

describe("useObrasDaDemonstracao", () => {
  it("a chave repetida no gancho é a mesma da lib", () => {
    expect(CHAVE).toBe(CHAVE_DEMONSTRACAO);
  });

  it("com sessão e estante carregada, oferece trazer as obras — uma vez só", async () => {
    guardarObrasDaDemonstracao([{ id: "demo-nova-1", name: "Frieren" }]);
    useStore.setState({ user: { id: "u1" } });
    renderHook(() => useObrasDaDemonstracao());
    const toast = useStore.getState().mostrarToast;
    await waitFor(() => expect(toast).toHaveBeenCalledTimes(1));
    expect(toast.mock.calls[0][0]).toMatch(/1 obra na demonstração/);
    expect(toast.mock.calls[0][3].label).toBe("Trazer");
    expect(obrasDaDemonstracao(), "a oferta vale uma vez").toEqual([]);
  });

  it("não pergunta antes de a estante carregar, nem sem sessão", async () => {
    guardarObrasDaDemonstracao([{ id: "demo-nova-1", name: "Frieren" }]);
    renderHook(() => useObrasDaDemonstracao());
    useStore.setState({ user: { id: "u1" }, carregando: true });
    renderHook(() => useObrasDaDemonstracao());
    await new Promise((r) => setTimeout(r, 20));
    expect(useStore.getState().mostrarToast).not.toHaveBeenCalled();
  });

  it("sem demonstração guardada, não diz nada", async () => {
    useStore.setState({ user: { id: "u1" } });
    renderHook(() => useObrasDaDemonstracao());
    await new Promise((r) => setTimeout(r, 20));
    expect(useStore.getState().mostrarToast).not.toHaveBeenCalled();
  });
});
