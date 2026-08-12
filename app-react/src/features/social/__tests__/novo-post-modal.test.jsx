import { describe, it, expect, vi, afterEach } from "vitest";
import { render, cleanup, fireEvent } from "@testing-library/react";

import { useStore } from "../../../store/useStore";
import NovoPostModal from "../NovoPostModal";

const abrir = (criarPost = vi.fn()) => {
  useStore.setState({ novoPostAberto: true, user: { id: "u1" }, criarPost });
  return criarPost;
};

afterEach(() => {
  cleanup();
  useStore.setState({ novoPostAberto: false });
});

describe("NovoPostModal", () => {
  it("fechado, não desenha nada", () => {
    const { container } = render(<NovoPostModal />);
    expect(container.firstChild).toBeNull();
  });

  it("Publicar desabilitado sem texto", () => {
    abrir();
    const { getByRole } = render(<NovoPostModal />);
    expect(getByRole("button", { name: "Publicar" }).disabled).toBe(true);
  });

  it("com texto, Publicar manda o texto", () => {
    const criarPost = abrir();
    const { getByLabelText, getByRole } = render(<NovoPostModal />);
    fireEvent.change(getByLabelText("O que você quer contar?"), {
      target: { value: "Terminei minha estante do mês!" },
    });
    fireEvent.click(getByRole("button", { name: "Publicar" }));
    expect(criarPost).toHaveBeenCalledWith("Terminei minha estante do mês!");
  });

  it("depois de publicar, fecha o modal", () => {
    abrir();
    const { getByLabelText, getByRole } = render(<NovoPostModal />);
    fireEvent.change(getByLabelText("O que você quer contar?"), { target: { value: "oi" } });
    fireEvent.click(getByRole("button", { name: "Publicar" }));
    expect(useStore.getState().novoPostAberto).toBe(false);
  });

  it("Cancelar fecha sem publicar nada", () => {
    const criarPost = abrir();
    const { getByLabelText, getByText } = render(<NovoPostModal />);
    fireEvent.change(getByLabelText("O que você quer contar?"), { target: { value: "rascunho" } });
    fireEvent.click(getByText("Cancelar"));
    expect(criarPost).not.toHaveBeenCalled();
    expect(useStore.getState().novoPostAberto).toBe(false);
  });

  it("fechar sem escolher (Escape) também não publica", () => {
    const criarPost = abrir();
    render(<NovoPostModal />);
    fireEvent.keyDown(window, { key: "Escape" });
    expect(criarPost).not.toHaveBeenCalled();
  });
});
