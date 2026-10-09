import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const { leiturasDaObra, moduloFormulario } = vi.hoisted(() => ({
  leiturasDaObra: vi.fn(),
  moduloFormulario: { carregamentos: 0, liberar: null },
}));
vi.mock("./services/statsService", () => ({ leiturasDaObra }));
vi.mock("./hooks/useAuth", async () => {
  const { useStore } = await import("./store/useStore");
  return { useAuth: () => ({ user: useStore((s) => s.user), carregandoSessao: false }) };
});
vi.mock("./hooks/useSync", () => ({ useSync: () => {} }));
vi.mock("./hooks/useRealtimeObras", () => ({ useRealtimeObras: () => {} }));
vi.mock("./hooks/useMensagens", () => ({ useMensagens: () => {} }));
vi.mock("./hooks/useNovidades", () => ({ useNovidades: () => {} }));
vi.mock("./hooks/useAtualizacao", () => ({ useAtualizacao: () => {} }));
vi.mock("./hooks/useIdiomaDoDocumento", () => ({ useIdiomaDoDocumento: () => {} }));
vi.mock("./hooks/useCorDaTela", () => ({ useCorDaTela: () => "vermelho" }));
vi.mock("./pages/HomePage", async () => {
  const { useState } = await import("react");
  return {
    default: function PaginaPrivada() {
      const [rascunho, setRascunho] = useState("");
      return (
        <input
          aria-label="Rascunho local da página"
          value={rascunho}
          onChange={(e) => setRascunho(e.target.value)}
        />
      );
    },
  };
});
vi.mock("./features/auth/PortaDeEntrada", () => ({ default: () => <p>Entrar</p> }));
vi.mock("./features/estante/ObraForm", async () => {
  moduloFormulario.carregamentos++;
  await new Promise((resolve) => (moduloFormulario.liberar = resolve));
  const { useState } = await import("react");
  const { useStore } = await import("./store/useStore");
  return {
    default: function FormularioAdiado() {
      const user = useStore((s) => s.user);
      const [texto, setTexto] = useState("");
      return (
        <input
          aria-label={`Formulário de ${user.id}`}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
        />
      );
    },
  };
});
vi.mock("./components/ToTop", () => ({ default: () => null }));
vi.mock("./components/Toast", () => ({ default: () => null }));
vi.mock("./components/Modal", () => ({
  default: ({ children, rotulo }) => <section aria-label={rotulo}>{children}</section>,
}));

import App from "./App";
import { useStore } from "./store/useStore";

afterEach(cleanup);

describe("o formulário adiado acompanha a navegação e a conta", () => {
  it("só carrega ao abrir; cancelar e trocar de conta durante o download não reabrem o formulário", async () => {
    localStorage.clear();
    history.replaceState({}, "", "/");
    useStore.setState({
      ...useStore.getInitialState(),
      user: { id: "A" },
      versaoDaSessao: 1,
      carregando: true,
      guiaAberto: false,
    });
    render(<App />);
    expect(moduloFormulario.carregamentos).toBe(0);
    act(() => useStore.getState().abrirForm());
    await waitFor(() => expect(moduloFormulario.carregamentos).toBe(1));
    expect(screen.queryByLabelText("Formulário de A")).toBeNull();
    act(() => useStore.getState().fecharForm());
    act(() => useStore.getState().setUser({ id: "B" }));
    await act(async () => moduloFormulario.liberar());
    expect(screen.queryByLabelText(/Formulário de/)).toBeNull();
    expect(useStore.getState().formAberto).toBeNull();

    act(() => useStore.getState().abrirForm());
    const campoB = await screen.findByLabelText("Formulário de B");
    fireEvent.change(campoB, { target: { value: "Rascunho privado de B" } });
    act(() => useStore.getState().setUser({ id: "B", email: "renovada@exemplo.com" }));
    expect(screen.getByDisplayValue("Rascunho privado de B")).toBeTruthy();
    act(() => useStore.getState().setUser({ id: "A" }));
    expect(screen.queryByDisplayValue("Rascunho privado de B")).toBeNull();
    act(() => useStore.getState().abrirForm());
    expect((await screen.findByLabelText("Formulário de A")).value).toBe("");
    expect(moduloFormulario.carregamentos).toBe(1);
  });
});
