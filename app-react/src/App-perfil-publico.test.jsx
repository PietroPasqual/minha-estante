import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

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
vi.mock("./hooks/usePerfilPorEndereco", () => ({ usePerfilPorEndereco: () => {} }));
vi.mock("./pages/HomePage", () => ({ default: () => <p>App de quem tem conta</p> }));
// A porta de entrada de verdade é pesada (apresentação, demonstração); o
// que importa aqui é COMO o App a chama.
vi.mock("./features/auth/PortaDeEntrada", () => ({
  default: ({ portaInicial = null, aoVoltar = null }) => (
    <div>
      <p>Porta de entrada: {portaInicial || "apresentação"}</p>
      {aoVoltar && (
        <button type="button" onClick={aoVoltar}>
          ← Voltar
        </button>
      )}
    </div>
  ),
}));
vi.mock("./components/ToTop", () => ({ default: () => null }));
vi.mock("./components/Toast", () => ({ default: () => null }));
vi.mock("./services/publicaService", async (original) => ({
  ...(await original()),
  perfilPorNick: vi.fn(),
  estantePorNick: vi.fn(async () => []),
}));

import App from "./App";
import { useStore } from "./store/useStore";
import { perfilPorNick, PerfilPublicoIndisponivel } from "./services/publicaService";

const PIETRO = {
  nick: "pietro",
  nome: "Pietro",
  avatarUrl: null,
  bio: "Bio do Pietro",
  titulo: null,
  cor: null,
  moldura: null,
  molduraCor: null,
  insignias: [],
  mostrarNivel: true,
  statusEmoji: null,
  statusTexto: null,
  estanteAberta: false,
  destaques: [],
  totais: null,
};

beforeEach(() => {
  localStorage.clear();
  perfilPorNick.mockReset().mockResolvedValue(PIETRO);
  useStore.setState({ ...useStore.getInitialState(), user: null });
});
afterEach(() => {
  cleanup();
  history.replaceState({}, "", "/");
});

// ---------- “N pode precisar de login” ----------
describe("estanty.com.br/<nick> sem conta", () => {
  it("abre o perfil, e não a porta de entrada", async () => {
    history.replaceState({}, "", "/pietro");
    render(<App />);
    expect(await screen.findByText("Bio do Pietro")).toBeTruthy();
    expect(screen.queryByText(/Porta de entrada/)).toBeNull();
    expect(perfilPorNick).toHaveBeenCalledWith("pietro");
  });

  it("“Criar minha conta” vai ao cadastro, e o Voltar devolve ao perfil", async () => {
    history.replaceState({}, "", "/pietro");
    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: "Criar minha conta" }));
    expect(screen.getByText("Porta de entrada: cadastro")).toBeTruthy();
    // O caminho fica na barra: depois de entrar, o perfil abre no app.
    expect(location.pathname).toBe("/pietro");

    fireEvent.click(screen.getByRole("button", { name: "← Voltar" }));
    expect(await screen.findByText("Bio do Pietro")).toBeTruthy();
  });

  it("“Entrar” no topo vai ao login", async () => {
    history.replaceState({}, "", "/pietro");
    render(<App />);
    await screen.findByText("Bio do Pietro");
    fireEvent.click(screen.getByRole("button", { name: "Entrar" }));
    expect(screen.getByText("Porta de entrada: login")).toBeTruthy();
  });

  // Antes de o SQL rodar, a tela é a de antes: a porta com o aviso do @.
  it("banco sem a função: a porta de entrada de antes, sem “Voltar”", async () => {
    perfilPorNick.mockRejectedValue(new PerfilPublicoIndisponivel());
    history.replaceState({}, "", "/pietro");
    render(<App />);
    expect(await screen.findByText("Porta de entrada: apresentação")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "← Voltar" })).toBeNull();
  });

  it("a raiz continua sendo a porta de entrada, sem perguntar nada", async () => {
    history.replaceState({}, "", "/");
    render(<App />);
    expect(await screen.findByText("Porta de entrada: apresentação")).toBeTruthy();
    expect(perfilPorNick).not.toHaveBeenCalled();
  });

  it("endereço do site (/ajuda) não vira perfil", async () => {
    history.replaceState({}, "", "/ajuda");
    render(<App />);
    expect(await screen.findByText("Porta de entrada: apresentação")).toBeTruthy();
    expect(perfilPorNick).not.toHaveBeenCalled();
  });
});

describe("com conta, o perfil abre dentro do app", () => {
  it("não monta a página do visitante", async () => {
    useStore.setState({ user: { id: "eu" } });
    history.replaceState({}, "", "/pietro");
    render(<App />);
    expect(await screen.findByText("App de quem tem conta")).toBeTruthy();
    await waitFor(() => expect(perfilPorNick).not.toHaveBeenCalled());
  });
});
