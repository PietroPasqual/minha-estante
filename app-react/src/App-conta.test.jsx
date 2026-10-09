import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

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
vi.mock("./features/estante/ObraForm", () => ({ default: () => null }));
vi.mock("./components/ToTop", () => ({ default: () => null }));
vi.mock("./components/Toast", () => ({ default: () => null }));
vi.mock("./components/Modal", () => ({
  default: ({ children, rotulo }) => <section aria-label={rotulo}>{children}</section>,
}));

import App from "./App";
import { useStore } from "./store/useStore";

const obraDe = (dono) => ({
  id: `${dono}1`,
  user_id: dono,
  name: `Obra privada de ${dono}`,
  resenha: `Resenha privada de ${dono}`,
  tipo: "manga",
  status: "lendo",
  chapter: 10,
});

beforeEach(() => {
  localStorage.clear();
  history.replaceState({}, "", "/");
  leiturasDaObra.mockReset().mockResolvedValue([]);
  useStore.setState({
    ...useStore.getInitialState(),
    user: { id: "A" },
    versaoDaSessao: 1,
    obras: [obraDe("A")],
    carregando: true,
    guiaAberto: false,
    historicoObra: obraDe("A"),
    recomendando: obraDe("A"),
  });
});
afterEach(cleanup);

describe("as telas privadas acompanham a identidade da sessão", () => {
  it.each(["direta", "logout/login"])(
    "remove histórico e recomendação já montados na troca %s",
    async (caminho) => {
      render(<App />);
      await screen.findByRole("region", { name: "Histórico de Obra privada de A" });
      await screen.findByRole("region", { name: "Recomendar obra" });
      fireEvent.click(screen.getByText("Editar"));
      fireEvent.change(screen.getByPlaceholderText("O que você achou desta obra?"), {
        target: { value: "Rascunho ainda não salvo de A" },
      });

      if (caminho === "logout/login") {
        act(() => useStore.getState().setUser(null));
        expect(screen.getByText("Entrar")).toBeTruthy();
      }
      act(() => useStore.getState().setUser({ id: "B" }));

      expect(screen.queryAllByText("Obra privada de A")).toHaveLength(0);
      expect(screen.queryByText("Resenha privada de A")).toBeNull();
      expect(screen.queryByDisplayValue("Rascunho ainda não salvo de A")).toBeNull();
      expect(screen.queryByRole("region", { name: "Recomendar obra" })).toBeNull();
      expect(useStore.getState().historicoObra).toBeNull();
      expect(useStore.getState().recomendando).toBeNull();
    }
  );

  it("uma leitura atrasada de A não entra no histórico aberto por B", async () => {
    let responderA;
    leiturasDaObra.mockImplementationOnce(() => new Promise((resolve) => (responderA = resolve)));
    render(<App />);
    await waitFor(() => expect(leiturasDaObra).toHaveBeenCalledWith("A1"));

    act(() => {
      useStore.getState().setUser({ id: "B" });
      useStore.getState().abrirHistorico(obraDe("B"));
    });
    await screen.findByRole("region", { name: "Histórico de Obra privada de B" });
    await screen.findByText(/Ainda não há histórico desta obra/);
    await act(async () => responderA([{ delta: 777, created_at: "2026-10-01T12:00:00Z" }]));

    expect(screen.queryByText("777")).toBeNull();
    expect(screen.queryByText("Resenha privada de A")).toBeNull();
    expect(screen.getByText(/Ainda não há histórico desta obra/)).toBeTruthy();
    expect(useStore.getState().historicoObra.user_id).toBe("B");
  });

  it("a renovação de token conserva o editor e não refaz sua leitura", async () => {
    render(<App />);
    await screen.findByText("Editar");
    fireEvent.click(screen.getByText("Editar"));
    fireEvent.change(screen.getByPlaceholderText("O que você achou desta obra?"), {
      target: { value: "Rascunho em andamento" },
    });
    act(() => useStore.getState().setUser({ id: "A", email: "renovada@exemplo.com" }));
    expect(screen.getByDisplayValue("Rascunho em andamento")).toBeTruthy();
    expect(leiturasDaObra).toHaveBeenCalledTimes(1);
  });

  it("a página descarta rascunhos mesmo se A→B→A acontecer antes do render", async () => {
    useStore.setState({ historicoObra: null, recomendando: null });
    render(<App />);
    fireEvent.change(screen.getByLabelText("Rascunho local da página"), {
      target: { value: "Privado de A" },
    });
    act(() => useStore.getState().setUser({ id: "A", email: "novo@exemplo.com" }));
    expect(screen.getByDisplayValue("Privado de A")).toBeTruthy();

    act(() => {
      useStore.getState().setUser({ id: "B" });
      useStore.getState().setUser({ id: "A" });
    });
    expect(screen.getByLabelText("Rascunho local da página").value).toBe("");
  });
});
