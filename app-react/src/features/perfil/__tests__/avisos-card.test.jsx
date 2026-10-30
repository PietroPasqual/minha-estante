import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor } from "@testing-library/react";

const removerInscricaoPush = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("../../../services/perfilService", () => ({
  salvarInscricaoPush: vi.fn(async () => {}),
  removerInscricaoPush: (...a) => removerInscricaoPush(...a),
}));

const nav = vi.hoisted(() => ({ permissao: "granted", pausados: false }));
const avisoDeTeste = vi.hoisted(() => vi.fn(async () => true));
vi.mock("../../../lib/notificacao", () => ({
  suportaNotificacao: () => true,
  permissaoAtual: () => nav.permissao,
  pedirPermissao: vi.fn(async () => nav.permissao),
  pushConfigurado: () => false,
  inscreverPush: vi.fn(),
  avisosPausados: () => nav.pausados,
  pausarAvisos: vi.fn((p) => (nav.pausados = p)),
  avisoDeTeste: (...a) => avisoDeTeste(...a),
  endpointDestaInscricao: vi.fn(async () => "https://push/1"),
}));

import { useStore } from "../../../store/useStore";
import AvisosCard from "../AvisosCard";

const obra = (id, extra) => ({ id, name: id, tags: [], ...extra });

const montar = (obras = []) => {
  useStore.setState({ user: { id: "u1" }, obras, toast: null });
  return render(<AvisosCard />);
};

beforeEach(() => {
  nav.permissao = "granted";
  nav.pausados = false;
  vi.clearAllMocks();
});
afterEach(cleanup);

// ---------- um interruptor de verdade ----------
// "Ativados" travava para sempre: depois de permitir, não havia como
// desligar pelo app.
describe("pausar e retomar os avisos", () => {
  it("tocar em 'Ativados' pausa e apaga a inscrição deste aparelho", async () => {
    montar();
    fireEvent.click(screen.getByRole("button", { name: /Ativados/ }));
    await waitFor(() => expect(removerInscricaoPush).toHaveBeenCalledWith("u1", "https://push/1"));
    expect(screen.getByRole("button", { name: /Pausados/ })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Pausados/ }));
    await waitFor(() => expect(screen.getByRole("button", { name: /Ativados/ })).toBeTruthy());
  });

  it("bloqueado no navegador continua sem ação pelo app", () => {
    nav.permissao = "denied";
    montar();
    expect(screen.getByRole("button", { name: /Bloqueados/ }).disabled).toBe(true);
  });

  it("o aviso de teste só aparece com os avisos ligados", () => {
    montar();
    fireEvent.click(screen.getByRole("button", { name: "Enviar aviso de teste" }));
    expect(avisoDeTeste).toHaveBeenCalled();
  });
});

describe("quantas obras são vigiadas", () => {
  it("conta as mesmas da conferida: mangá e anime em leitura ou em lançamento", () => {
    montar([
      obra("a", { tipo: "manga", status: "lendo" }),
      obra("b", { tipo: "anime", status: "finalizado", pub_status: "lancamento" }),
      obra("c", { tipo: "livro", status: "lendo" }),
      obra("d", { tipo: "manga", status: "finalizado", pub_status: "finalizado" }),
    ]);
    expect(screen.getByText(/Vigiando 2 obras/)).toBeTruthy();
  });
});
