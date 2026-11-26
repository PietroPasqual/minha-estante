import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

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
vi.mock("./pages/HomePage", () => ({ default: () => null }));
// O onboarding de verdade busca populares e mexe na meta; aqui só importa
// SE ele está na tela.
vi.mock("./features/onboarding/OnboardingInicial", () => ({
  default: () => <section aria-label="Primeiros passos" />,
}));
vi.mock("./features/guia/GuiaModal", () => ({
  default: () => <section aria-label="Guia da Estante" />,
}));
vi.mock("./features/auth/PortaDeEntrada", () => ({ default: () => <p>Entrar</p> }));
vi.mock("./features/estante/ObraForm", () => ({ default: () => null }));
vi.mock("./components/ToTop", () => ({ default: () => null }));
vi.mock("./components/Toast", () => ({ default: () => null }));
vi.mock("./components/Modal", () => ({
  default: ({ children, rotulo }) => <section aria-label={rotulo}>{children}</section>,
}));

import App from "./App";
import { useStore } from "./store/useStore";
import { guiaEspera } from "./lib/onboarding";

// ---------- um "comece por aqui" de cada vez ----------
// Conta nova: estante vazia (o onboarding aparece) e primeira visita no
// aparelho (o Guia nasce aberto). Os dois juntos eram dois modais
// empilhados, cada um com seus primeiros passos.
const estado = (mudanca) =>
  useStore.setState({
    ...useStore.getInitialState(),
    user: { id: "A" },
    versaoDaSessao: 1,
    obras: [],
    carregando: false,
    guiaAberto: true,
    ...mudanca,
  });

beforeEach(() => {
  localStorage.clear();
  history.replaceState({}, "", "/");
});
afterEach(cleanup);

describe("a regra", () => {
  it("só o Guia da primeira visita espera", () => {
    expect(guiaEspera({ primeiraVisita: false, carregando: true, onboardingNaTela: true })).toBe(
      false
    );
    expect(guiaEspera({ primeiraVisita: true, carregando: true, onboardingNaTela: false })).toBe(
      true
    );
    expect(guiaEspera({ primeiraVisita: true, carregando: false, onboardingNaTela: false })).toBe(
      false
    );
  });
});

describe("na conta nova, o onboarding tem a vez", () => {
  it("o Guia não aparece junto, e fecha sem gravar que foi visto", async () => {
    estado();
    render(<App />);
    await screen.findByRole("region", { name: "Primeiros passos" });
    expect(screen.queryByRole("region", { name: "Guia da Estante" })).toBe(null);
    await waitFor(() => expect(useStore.getState().guiaAberto).toBe(false));
    // volta sozinho na próxima visita
    expect(localStorage.getItem("estante:guia-v1")).toBe(null);
  });

  it("enquanto a estante carrega, o Guia da primeira visita espera", () => {
    estado({ carregando: true });
    render(<App />);
    expect(screen.queryByRole("region", { name: "Guia da Estante" })).toBe(null);
    expect(useStore.getState().guiaAberto).toBe(true);
  });

  it("com o onboarding encerrado, o Guia da primeira visita abre", async () => {
    localStorage.setItem("onboarding:A", JSON.stringify({ iniciado: true, encerrado: true }));
    estado();
    render(<App />);
    await screen.findByRole("region", { name: "Guia da Estante" });
  });

  it("quem já tem obra e não começou o onboarding vê o Guia normalmente", async () => {
    estado({ obras: [{ id: "A1", user_id: "A", name: "X", status: "lendo", chapter: 1 }] });
    render(<App />);
    await screen.findByRole("region", { name: "Guia da Estante" });
    expect(screen.queryByRole("region", { name: "Primeiros passos" })).toBe(null);
  });

  it("aberto pelo botão (chave já gravada), o Guia não espera ninguém", async () => {
    localStorage.setItem("estante:guia-v1", "1");
    estado();
    render(<App />);
    await screen.findByRole("region", { name: "Guia da Estante" });
  });
});
