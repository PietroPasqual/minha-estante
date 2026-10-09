import { afterEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";

const { leiturasDaObra } = vi.hoisted(() => ({ leiturasDaObra: vi.fn() }));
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
vi.mock("./features/estante/ObraForm", () => {
  throw new Error("Failed to fetch dynamically imported module");
});
vi.mock("./components/ToTop", () => ({ default: () => null }));
vi.mock("./components/Toast", () => ({ default: () => null }));
vi.mock("./components/Modal", () => ({
  default: ({ children, rotulo }) => <section aria-label={rotulo}>{children}</section>,
}));

import App from "./App";
import { useStore } from "./store/useStore";

afterEach(() => {
  cleanup();
  sessionStorage.clear();
  vi.restoreAllMocks();
});

it("uma falha persistente do pedaço fecha só o formulário e conserva a página", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  localStorage.clear();
  // Já houve uma recarga nesta visita: adiar tenta novamente, mas não
  // entra num ciclo de recargas quando o pedaço continua indisponível.
  sessionStorage.setItem("estanty-recarga-pedaco", "1");
  history.replaceState({}, "", "/");
  useStore.setState({
    ...useStore.getInitialState(),
    user: { id: "A" },
    versaoDaSessao: 1,
    carregando: true,
    guiaAberto: false,
  });
  render(<App />);
  fireEvent.change(screen.getByLabelText("Rascunho local da página"), {
    target: { value: "Página preservada" },
  });
  act(() => useStore.getState().abrirForm());
  await screen.findByRole("alertdialog", { name: "Algo deu errado" });
  expect(screen.getByDisplayValue("Página preservada")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Voltar" }));
  expect(screen.queryByRole("alertdialog")).toBeNull();
  expect(useStore.getState().formAberto).toBeNull();
  expect(screen.getByDisplayValue("Página preservada")).toBeTruthy();
});
