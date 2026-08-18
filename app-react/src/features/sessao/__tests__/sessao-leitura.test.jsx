import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async () => ({})),
  criarObra: vi.fn(async (obra) => ({ ...obra, id: "nova" })),
  removerObra: vi.fn(async () => {}),
}));
vi.mock("../../../services/statsService", () => ({
  registrarLeituraNoBanco: vi.fn(async () => ({})),
  leiturasPorSemana: vi.fn(async () => ({ inicios: [], valores: [] })),
  inicioSemana: (data) => data,
}));

import { criarSessaoLeitura } from "../../../lib/sessaoLeitura";
import { useStore } from "../../../store/useStore";
import SessaoLeituraGlobal from "../SessaoLeituraGlobal";

const obra = {
  id: "obra-1",
  name: "Frieren",
  chapter: 12,
  last_chapter: 140,
  cover_url: null,
  status: "lendo",
};

beforeEach(() => {
  localStorage.clear();
  useStore.setState({
    obras: [obra],
    sessaoLeitura: criarSessaoLeitura(obra.id),
    sessaoLeituraAntiga: false,
    modoFocoAberto: true,
    trocaSessaoPendente: null,
    confirmarEncerrarSessao: false,
    painelSessao: { x: null, y: null, minimizado: false },
    eventoSessaoFinalizado: null,
  });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("Modo Foco e painel persistente", () => {
  it("mantém capa, título, progresso e controles essenciais", () => {
    render(<SessaoLeituraGlobal />);
    expect(screen.getByRole("dialog", { name: "Modo Foco" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Frieren" })).toBeTruthy();
    expect(screen.getByText("Capítulo 12 de 140")).toBeTruthy();
    expect(screen.getByLabelText("Aumentar capítulo")).toBeTruthy();
    expect(screen.getByText("Limite de leitura")).toBeTruthy();
    expect(screen.getByText("Cronômetro de pausa")).toBeTruthy();
  });

  it("Escape sai do foco sem encerrar e mostra o painel", () => {
    render(<SessaoLeituraGlobal />);
    fireEvent.keyDown(window, { key: "Escape" });
    expect(useStore.getState().sessaoLeitura).not.toBeNull();
    expect(screen.getByLabelText("Sessão de leitura em andamento")).toBeTruthy();
  });

  it("minimiza, expande e encerra somente depois de confirmação", () => {
    render(<SessaoLeituraGlobal />);
    fireEvent.click(screen.getByRole("button", { name: "Sair do foco" }));
    fireEvent.click(screen.getByRole("button", { name: "Minimizar" }));
    expect(screen.getByRole("button", { name: "Expandir sessão de leitura" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Expandir sessão de leitura" }));
    fireEvent.click(screen.getByRole("button", { name: "Encerrar" }));
    expect(screen.getByRole("dialog", { name: "Encerrar sessão de leitura" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Encerrar", exact: true }));
    expect(useStore.getState().sessaoLeitura).toBeNull();
  });

  it("permite mover o painel por teclado e o mantém em coordenadas válidas", () => {
    render(<SessaoLeituraGlobal />);
    fireEvent.click(screen.getByRole("button", { name: "Sair do foco" }));
    const painel = screen.getByLabelText("Sessão de leitura em andamento");
    const mover = screen.getByRole("button", { name: "Mover painel da sessão" });
    const anterior = Number.parseFloat(painel.style.left);
    fireEvent.keyDown(mover, { key: "ArrowRight" });
    expect(Number.parseFloat(painel.style.left)).toBeGreaterThanOrEqual(anterior);
    expect(Number.parseFloat(painel.style.top)).toBeGreaterThanOrEqual(10);
  });

  it("não cria intervalos duplicados depois de desmontar", () => {
    vi.useFakeTimers();
    const limpar = vi.spyOn(globalThis, "clearInterval");
    const tela = render(<SessaoLeituraGlobal />);
    tela.unmount();
    expect(limpar).toHaveBeenCalled();
  });
});
