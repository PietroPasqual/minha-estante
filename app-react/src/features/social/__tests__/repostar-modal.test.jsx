import { describe, it, expect, vi, afterEach } from "vitest";
import { render, cleanup, fireEvent } from "@testing-library/react";

import { useStore } from "../../../store/useStore";
import RepostarModal from "../RepostarModal";

const pinado = (p = {}) => ({
  atividadeId: "orig1",
  nome: "Autora",
  avatarUrl: null,
  quando: "2026-08-10T12:00:00.000Z",
  acao: "",
  comObra: false,
  obra: null,
  legenda: "Um livro incrível.",
  imagem: null,
  resenhaTrecho: null,
  resenhaSpoiler: false,
  souEu: false,
  ...p,
});

const abrir = (repostar = vi.fn(), p = {}) => {
  useStore.setState({ repostarAberto: pinado(p), repostar });
  return repostar;
};

afterEach(() => {
  cleanup();
  useStore.setState({ repostarAberto: null, toast: null });
});

describe("RepostarModal", () => {
  it("fechado, não desenha nada", () => {
    const { container } = render(<RepostarModal />);
    expect(container.firstChild).toBeNull();
  });

  it("mostra o post original pinado", () => {
    abrir();
    const { getByText } = render(<RepostarModal />);
    expect(getByText("Autora")).toBeTruthy();
    expect(getByText("Um livro incrível.")).toBeTruthy();
  });

  it("Repostar sem texto é o repost simples", () => {
    const repostar = abrir();
    const { getByText } = render(<RepostarModal />);
    fireEvent.click(getByText("Repostar", { selector: "button.btn-fetch" }));
    expect(repostar).toHaveBeenCalledWith("orig1", "");
  });

  it("com texto, manda a citação junto", () => {
    const repostar = abrir();
    const { getByLabelText, getByText } = render(<RepostarModal />);
    fireEvent.change(getByLabelText("Adicione um comentário (opcional)"), {
      target: { value: "Recomendo muito!" },
    });
    fireEvent.click(getByText("Repostar", { selector: "button.btn-fetch" }));
    expect(repostar).toHaveBeenCalledWith("orig1", "Recomendo muito!");
  });

  it("depois de repostar, fecha o modal", () => {
    abrir();
    const { getByText } = render(<RepostarModal />);
    fireEvent.click(getByText("Repostar", { selector: "button.btn-fetch" }));
    expect(useStore.getState().repostarAberto).toBe(null);
  });

  it("Cancelar fecha sem repostar", () => {
    const repostar = abrir();
    const { getByLabelText, getByText } = render(<RepostarModal />);
    fireEvent.change(getByLabelText("Adicione um comentário (opcional)"), {
      target: { value: "rascunho" },
    });
    fireEvent.click(getByText("Cancelar"));
    expect(repostar).not.toHaveBeenCalled();
    expect(useStore.getState().repostarAberto).toBe(null);
  });
});

// ---------- o filtro trava ANTES de repostar ----------
// Faltava aqui: NovoPostModal, LegendaModal e ComentariosModal já
// passavam pelo filtro, e a citação do repost publicava um palavrão
// sem aviso nenhum.
describe("RepostarModal — filtro de baixo calão", () => {
  it("com palavrão na citação, não reposta e avisa com a palavra censurada", () => {
    const repostar = abrir();
    const { getByLabelText, getByText } = render(<RepostarModal />);
    fireEvent.change(getByLabelText("Adicione um comentário (opcional)"), {
      target: { value: "isso é bosta" },
    });
    fireEvent.click(getByText("Repostar", { selector: "button.btn-fetch" }));
    expect(repostar).not.toHaveBeenCalled();
    expect(useStore.getState().toast.msg).toContain("b***a");
  });

  it("o modal continua aberto para a pessoa corrigir", () => {
    abrir();
    const { getByLabelText, getByText } = render(<RepostarModal />);
    fireEvent.change(getByLabelText("Adicione um comentário (opcional)"), {
      target: { value: "que merda" },
    });
    fireEvent.click(getByText("Repostar", { selector: "button.btn-fetch" }));
    expect(useStore.getState().repostarAberto).not.toBe(null);
  });
});
