import { describe, it, expect, vi, afterEach } from "vitest";
import { render, cleanup, fireEvent, waitFor } from "@testing-library/react";

const enviarImagemDoPost = vi.hoisted(() => vi.fn(async () => "https://x/posts/u1/foto.jpg"));
vi.mock("../../../services/postsService", () => ({
  enviarImagemDoPost: (...a) => enviarImagemDoPost(...a),
}));

import { useStore } from "../../../store/useStore";
import NovoPostModal from "../NovoPostModal";

const foto = () => new File(["conteudo"], "foto.jpg", { type: "image/jpeg" });

const abrir = (criarPost = vi.fn()) => {
  useStore.setState({ novoPostAberto: true, user: { id: "u1" }, criarPost });
  return criarPost;
};

afterEach(() => {
  cleanup();
  enviarImagemDoPost.mockClear();
  useStore.setState({ novoPostAberto: false });
});

describe("NovoPostModal", () => {
  it("fechado, não desenha nada", () => {
    const { container } = render(<NovoPostModal />);
    expect(container.firstChild).toBeNull();
  });

  it("Publicar desabilitado sem texto nem foto", () => {
    abrir();
    const { getByRole } = render(<NovoPostModal />);
    expect(getByRole("button", { name: "Publicar" }).disabled).toBe(true);
  });

  it("com texto, Publicar manda o texto e nenhuma foto", () => {
    const criarPost = abrir();
    const { getByLabelText, getByRole } = render(<NovoPostModal />);
    fireEvent.change(getByLabelText("O que você quer contar?"), {
      target: { value: "Terminei minha estante do mês!" },
    });
    fireEvent.click(getByRole("button", { name: "Publicar" }));
    expect(criarPost).toHaveBeenCalledWith("Terminei minha estante do mês!", null);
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

describe("NovoPostModal — foto", () => {
  it("escolher uma foto sobe na hora e mostra a prévia", async () => {
    abrir();
    const { container, getByText } = render(<NovoPostModal />);
    const input = container.querySelector('input[type="file"]');
    fireEvent.change(input, { target: { files: [foto()] } });

    await waitFor(() => expect(container.querySelector(".legenda-foto-preview img")).toBeTruthy());
    expect(enviarImagemDoPost).toHaveBeenCalledWith(expect.anything(), "u1");
    expect(getByText("Remover foto")).toBeTruthy();
  });

  it("só com foto (sem texto), Publicar já libera", async () => {
    const criarPost = abrir();
    const { container, getByRole } = render(<NovoPostModal />);
    const input = container.querySelector('input[type="file"]');
    fireEvent.change(input, { target: { files: [foto()] } });
    await waitFor(() => expect(container.querySelector(".legenda-foto-preview img")).toBeTruthy());

    expect(getByRole("button", { name: "Publicar" }).disabled).toBe(false);
    fireEvent.click(getByRole("button", { name: "Publicar" }));
    expect(criarPost).toHaveBeenCalledWith("", "https://x/posts/u1/foto.jpg");
  });

  it("Remover foto tira a URL e trava Publicar de novo", async () => {
    abrir();
    const { container, getByText, getByRole } = render(<NovoPostModal />);
    const input = container.querySelector('input[type="file"]');
    fireEvent.change(input, { target: { files: [foto()] } });
    await waitFor(() => expect(container.querySelector(".legenda-foto-preview img")).toBeTruthy());

    fireEvent.click(getByText("Remover foto"));
    expect(container.querySelector(".legenda-foto-preview")).toBeNull();
    expect(getByRole("button", { name: "Publicar" }).disabled).toBe(true);
  });

  it("falha no envio avisa e não impede publicar só com texto", async () => {
    enviarImagemDoPost.mockRejectedValueOnce(new Error("Imagem muito grande (máx. 5 MB)."));
    const criarPost = abrir();
    const { container, getByLabelText, getByRole } = render(<NovoPostModal />);
    const input = container.querySelector('input[type="file"]');
    fireEvent.change(input, { target: { files: [foto()] } });

    await waitFor(() => expect(useStore.getState().toast).toBeTruthy());
    expect(useStore.getState().toast.msg).toMatch(/máx/i);

    fireEvent.change(getByLabelText("O que você quer contar?"), { target: { value: "sem foto" } });
    fireEvent.click(getByRole("button", { name: "Publicar" }));
    expect(criarPost).toHaveBeenCalledWith("sem foto", null);
  });
});
