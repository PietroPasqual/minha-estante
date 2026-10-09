import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
const servicos = vi.hoisted(() => ({
  atualizarObra: vi.fn(),
  lerObra: vi.fn(),
  publicarAtividades: vi.fn(),
}));
vi.mock("../../../services/estanteService", () => ({
  ...servicos,
  NotaNaoSalva: class extends Error {},
}));
vi.mock("../../../services/statsService", () => ({
  leiturasDaObra: vi.fn(async () => []),
  leiturasRecentes: vi.fn(async () => []),
  registrarLeituraNoBanco: vi.fn(async () => {}),
}));
vi.mock("../../../services/feedService", () => ({
  publicarAtividades: servicos.publicarAtividades,
}));
import { useStore } from "../../../store/useStore";
import HistoricoModal from "../HistoricoModal";
const original = useStore.getState();
const obra = {
  id: "o1",
  user_id: "u1",
  name: "Obra de teste",
  tipo: "manga",
  chapter: 10,
  status: "finalizado",
  tags: [],
  created_at: "2026-01-01T12:00:00Z",
  resenha: null,
  resenha_spoiler: false,
};
beforeEach(() => {
  vi.clearAllMocks();
  useStore.setState({
    ...original,
    user: { id: "u1" },
    perfil: { feed_tipos: ["resenhou"] },
    obras: [obra],
    historicoObra: obra,
    toast: null,
  });
  servicos.atualizarObra.mockRejectedValue(
    Object.assign(new Error("permission denied"), { code: "42501" })
  );
  servicos.lerObra.mockResolvedValue(obra);
  servicos.publicarAtividades.mockResolvedValue(undefined);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
it("resenha recusada mantém o editor e rascunho para tentar de novo", async () => {
  render(<HistoricoModal />);
  fireEvent.click(screen.getByText("+ Escrever resenha"));
  fireEvent.change(screen.getByPlaceholderText("O que você achou desta obra?"), {
    target: { value: "Meu rascunho fica aqui." },
  });
  fireEvent.click(screen.getByText("Salvar resenha"));
  await waitFor(() => expect(servicos.lerObra).toHaveBeenCalledWith("o1"));
  await waitFor(() => expect(useStore.getState().obras[0].resenha).toBeNull());
  expect(screen.getByPlaceholderText("O que você achou desta obra?").value).toBe(
    "Meu rascunho fica aqui."
  );
  expect(screen.getByText("Salvar resenha")).toBeTruthy();
  expect(servicos.publicarAtividades).not.toHaveBeenCalled();
  expect(useStore.getState().toast.msg).toMatch(/Não foi possível salvar/);
});
