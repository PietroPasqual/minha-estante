import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";

const { atualizarObra } = vi.hoisted(() => ({
  atualizarObra: vi.fn(async (id, campos) => ({ id, ...campos })),
}));
vi.mock("../../../services/statsService", () => ({
  leiturasDaObra: vi.fn(async () => []),
  leiturasPorSemana: vi.fn(async () => ({ inicios: [], valores: [] })),
  leiturasRecentes: vi.fn(async () => []),
  registrarLeituraNoBanco: vi.fn(async () => {}),
  inicioSemana: (d) => d,
}));
vi.mock("../../../services/estanteService", () => ({
  atualizarObra: (...a) => atualizarObra(...a),
  lerObra: vi.fn(async () => null),
  listarObras: vi.fn(async () => []),
  criarObra: vi.fn(async (o) => ({ ...o, id: "novo" })),
  removerObra: vi.fn(async () => {}),
}));
vi.mock("../../../services/feedService", () => ({
  publicarAtividades: vi.fn(async () => {}),
  paginaDoFeed: vi.fn(async () => []),
  repostsDaPagina: vi.fn(async () => ({})),
}));

import { useStore } from "../../../store/useStore";
import HistoricoModal from "../HistoricoModal";

const obraBase = {
  id: "1",
  user_id: "u1",
  name: "Berserk",
  tipo: "manga",
  chapter: 364,
  status: "finalizado",
  created_at: "2025-01-10T12:00:00.000Z",
  resenha: null,
  resenha_spoiler: false,
};

const montar = (p = {}) =>
  useStore.setState({
    user: { id: "u1" },
    perfil: { user_id: "u1", feed_tipos: null },
    historicoObra: { ...obraBase, ...p },
    obras: [{ ...obraBase, ...p }],
    toast: null,
  });

afterEach(cleanup);
beforeEach(() => {
  atualizarObra.mockClear();
});

describe("Sua resenha no histórico", () => {
  it("sem resenha, mostra o botão de escrever", () => {
    montar();
    render(<HistoricoModal />);
    expect(screen.getByText("+ Escrever resenha")).toBeTruthy();
  });

  it("com resenha, mostra o texto e o botão de editar", () => {
    montar({ resenha: "Uma obra-prima." });
    render(<HistoricoModal />);
    expect(screen.getByText("Uma obra-prima.")).toBeTruthy();
    expect(screen.getByText("Editar")).toBeTruthy();
  });

  it("marcada como spoiler, mostra o aviso na leitura", () => {
    montar({ resenha: "O final é chocante.", resenha_spoiler: true });
    render(<HistoricoModal />);
    expect(screen.getByText(/marcada como spoiler/)).toBeTruthy();
  });

  it("escrever e salvar chama salvarResenha com o texto certo", async () => {
    montar();
    render(<HistoricoModal />);
    fireEvent.click(screen.getByText("+ Escrever resenha"));

    const area = screen.getByPlaceholderText("O que você achou desta obra?");
    fireEvent.change(area, { target: { value: "Recomendo muito." } });
    fireEvent.click(screen.getByText("Salvar resenha"));

    await waitFor(() =>
      expect(atualizarObra).toHaveBeenCalledWith("1", {
        resenha: "Recomendo muito.",
        resenha_spoiler: false,
      })
    );
  });

  it("resenha vazia não deixa salvar", () => {
    montar();
    render(<HistoricoModal />);
    fireEvent.click(screen.getByText("+ Escrever resenha"));
    expect(screen.getByText("Salvar resenha").disabled).toBe(true);
  });

  it("cancelar não grava nada e some com o editor", () => {
    montar();
    render(<HistoricoModal />);
    fireEvent.click(screen.getByText("+ Escrever resenha"));
    fireEvent.change(screen.getByPlaceholderText("O que você achou desta obra?"), {
      target: { value: "rascunho" },
    });
    fireEvent.click(screen.getByText("Cancelar"));
    expect(atualizarObra).not.toHaveBeenCalled();
    expect(screen.getByText("+ Escrever resenha")).toBeTruthy();
  });

  it("editar carrega o texto e o spoiler já existentes", () => {
    montar({ resenha: "Texto antigo.", resenha_spoiler: true });
    render(<HistoricoModal />);
    fireEvent.click(screen.getByText("Editar"));
    expect(screen.getByPlaceholderText("O que você achou desta obra?").value).toBe("Texto antigo.");
    expect(screen.getByRole("checkbox").checked).toBe(true);
  });
});

// ---------- o filtro trava ANTES de salvar ----------
// A resenha também publica um trecho no feed (ver lib/feed.js) — os
// outros compositores de texto solto já passavam pelo filtro.
describe("Sua resenha — filtro de baixo calão", () => {
  it("com palavrão, não salva e avisa com a palavra censurada", async () => {
    montar();
    render(<HistoricoModal />);
    fireEvent.click(screen.getByText("+ Escrever resenha"));
    fireEvent.change(screen.getByPlaceholderText("O que você achou desta obra?"), {
      target: { value: "isso é bosta" },
    });
    fireEvent.click(screen.getByText("Salvar resenha"));

    expect(atualizarObra).not.toHaveBeenCalled();
    await waitFor(() => expect(useStore.getState().toast).toBeTruthy());
    expect(useStore.getState().toast.msg).toContain("b***a");
  });

  it("a edição continua aberta para a pessoa corrigir", async () => {
    montar();
    render(<HistoricoModal />);
    fireEvent.click(screen.getByText("+ Escrever resenha"));
    fireEvent.change(screen.getByPlaceholderText("O que você achou desta obra?"), {
      target: { value: "que merda" },
    });
    fireEvent.click(screen.getByText("Salvar resenha"));

    await waitFor(() => expect(useStore.getState().toast).toBeTruthy());
    expect(screen.getByPlaceholderText("O que você achou desta obra?")).toBeTruthy();
  });
});
