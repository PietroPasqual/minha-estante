import { describe, it, expect, vi, afterEach } from "vitest";
import { render, cleanup, fireEvent } from "@testing-library/react";

import { useStore } from "../../../store/useStore";
import LegendaModal from "../LegendaModal";

afterEach(() => {
  cleanup();
  useStore.setState({ legendaAberto: null, toast: null });
});

const abrir = (onPublicar = vi.fn()) => {
  useStore.setState({
    legendaAberto: { frase: 'Terminou "Berserk"', onPublicar },
    user: { id: "u1" },
  });
  return onPublicar;
};

// ---------- não existe editar depois ----------
// Toda saída deste modal publica — inclusive fechar sem escrever nada —
// porque não há policy de UPDATE em atividades.sql. Um post que
// "esperava" a pessoa decidir e nunca recebeu decisão nenhuma seria um
// post que nunca sai, e o convite do toast já prometeu que ia sair.
describe("LegendaModal", () => {
  it("sem legendaAberto, não desenha nada", () => {
    const { container } = render(<LegendaModal />);
    expect(container.firstChild).toBeNull();
  });

  it("mostra a frase do que aconteceu", () => {
    abrir();
    const { getByText } = render(<LegendaModal />);
    expect(getByText('Terminou "Berserk"')).toBeTruthy();
  });

  it("Publicar manda o texto digitado", () => {
    const onPublicar = abrir();
    const { getByLabelText, getByText } = render(<LegendaModal />);
    fireEvent.change(getByLabelText("Legenda (opcional)"), {
      target: { value: "valeu a pena" },
    });
    fireEvent.click(getByText("Publicar"));
    expect(onPublicar).toHaveBeenCalledWith("valeu a pena");
  });

  it("Publicar sem legenda manda null, mesmo com texto digitado", () => {
    const onPublicar = abrir();
    const { getByLabelText, getByText } = render(<LegendaModal />);
    fireEvent.change(getByLabelText("Legenda (opcional)"), { target: { value: "ignorado" } });
    fireEvent.click(getByText("Publicar sem legenda"));
    expect(onPublicar).toHaveBeenCalledWith(null);
  });

  it("texto só de espaços conta como sem legenda", () => {
    const onPublicar = abrir();
    const { getByLabelText, getByText } = render(<LegendaModal />);
    fireEvent.change(getByLabelText("Legenda (opcional)"), { target: { value: "   " } });
    fireEvent.click(getByText("Publicar"));
    expect(onPublicar).toHaveBeenCalledWith(null);
  });

  it("fechar sem escolher (Escape) também publica, sem legenda", () => {
    const onPublicar = abrir();
    render(<LegendaModal />);
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onPublicar).toHaveBeenCalledWith(null);
  });

  it("depois de publicar, fecha o modal", () => {
    abrir();
    const { getByText } = render(<LegendaModal />);
    fireEvent.click(getByText("Publicar sem legenda"));
    expect(useStore.getState().legendaAberto).toBe(null);
  });
});

// ---------- o filtro trava ANTES de publicar ----------
describe("LegendaModal — filtro de baixo calão", () => {
  it("com palavrão na legenda, não publica e avisa com a palavra censurada", () => {
    const onPublicar = abrir();
    const { getByLabelText, getByText } = render(<LegendaModal />);
    fireEvent.change(getByLabelText("Legenda (opcional)"), {
      target: { value: "que porra de final" },
    });
    fireEvent.click(getByText("Publicar"));
    expect(onPublicar).not.toHaveBeenCalled();
    expect(useStore.getState().toast.msg).toContain("p***a");
  });

  it("o modal continua aberto para a pessoa corrigir", () => {
    abrir();
    const { getByLabelText, getByText } = render(<LegendaModal />);
    fireEvent.change(getByLabelText("Legenda (opcional)"), {
      target: { value: "caralho que demora" },
    });
    fireEvent.click(getByText("Publicar"));
    expect(useStore.getState().legendaAberto).not.toBe(null);
  });

  // "Publicar sem legenda" nunca tem texto para checar — sempre passa.
  it("'Publicar sem legenda' não passa pelo filtro", () => {
    const onPublicar = abrir();
    const { getByLabelText, getByText } = render(<LegendaModal />);
    fireEvent.change(getByLabelText("Legenda (opcional)"), { target: { value: "merda" } });
    fireEvent.click(getByText("Publicar sem legenda"));
    expect(onPublicar).toHaveBeenCalledWith(null);
  });
});
