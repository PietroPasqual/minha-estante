import { describe, it, expect, vi, afterEach } from "vitest";
import { render, cleanup, fireEvent, waitFor } from "@testing-library/react";

const enviarImagemDoPost = vi.hoisted(() => vi.fn(async () => "https://x/posts/u1/foto.jpg"));
vi.mock("../../../services/postsService", () => ({
  enviarImagemDoPost: (...a) => enviarImagemDoPost(...a),
}));

import { useStore } from "../../../store/useStore";
import LegendaModal from "../LegendaModal";

afterEach(() => {
  cleanup();
  enviarImagemDoPost.mockClear();
  useStore.setState({ legendaAberto: null });
});

const abrir = (onPublicar = vi.fn()) => {
  useStore.setState({
    legendaAberto: { frase: 'Terminou "Berserk"', onPublicar },
    user: { id: "u1" },
  });
  return onPublicar;
};

const foto = () => new File(["conteudo"], "foto.jpg", { type: "image/jpeg" });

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

  it("Publicar manda o texto digitado e nenhuma foto", () => {
    const onPublicar = abrir();
    const { getByLabelText, getByText } = render(<LegendaModal />);
    fireEvent.change(getByLabelText("Legenda (opcional)"), {
      target: { value: "valeu a pena" },
    });
    fireEvent.click(getByText("Publicar"));
    expect(onPublicar).toHaveBeenCalledWith("valeu a pena", null);
  });

  it("Publicar sem legenda manda null, mesmo com texto digitado", () => {
    const onPublicar = abrir();
    const { getByLabelText, getByText } = render(<LegendaModal />);
    fireEvent.change(getByLabelText("Legenda (opcional)"), { target: { value: "ignorado" } });
    fireEvent.click(getByText("Publicar sem legenda"));
    expect(onPublicar).toHaveBeenCalledWith(null, null);
  });

  it("texto só de espaços conta como sem legenda", () => {
    const onPublicar = abrir();
    const { getByLabelText, getByText } = render(<LegendaModal />);
    fireEvent.change(getByLabelText("Legenda (opcional)"), { target: { value: "   " } });
    fireEvent.click(getByText("Publicar"));
    expect(onPublicar).toHaveBeenCalledWith(null, null);
  });

  it("fechar sem escolher (Escape) também publica, sem legenda nem foto", () => {
    const onPublicar = abrir();
    render(<LegendaModal />);
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onPublicar).toHaveBeenCalledWith(null, null);
  });

  it("depois de publicar, fecha o modal", () => {
    abrir();
    const { getByText } = render(<LegendaModal />);
    fireEvent.click(getByText("Publicar sem legenda"));
    expect(useStore.getState().legendaAberto).toBe(null);
  });
});

// ---------- a foto sobe na hora, como a capa do ObraForm ----------
// Não junto do "Publicar": assim uma falha de envio nunca trava a
// publicação em si, só a foto fica de fora.
describe("LegendaModal — foto", () => {
  it("escolher uma foto sobe na hora e mostra a prévia", async () => {
    abrir();
    const { container, getByText } = render(<LegendaModal />);
    const input = container.querySelector('input[type="file"]');
    fireEvent.change(input, { target: { files: [foto()] } });

    await waitFor(() => expect(container.querySelector(".legenda-foto-preview img")).toBeTruthy());
    expect(enviarImagemDoPost).toHaveBeenCalledWith(expect.anything(), "u1");
    expect(getByText("Remover foto")).toBeTruthy();
  });

  it("Publicar depois de enviar a foto manda a URL", async () => {
    const onPublicar = abrir();
    const { container, getByText } = render(<LegendaModal />);
    const input = container.querySelector('input[type="file"]');
    fireEvent.change(input, { target: { files: [foto()] } });
    await waitFor(() => expect(container.querySelector(".legenda-foto-preview img")).toBeTruthy());

    fireEvent.click(getByText("Publicar sem legenda"));
    expect(onPublicar).toHaveBeenCalledWith(null, "https://x/posts/u1/foto.jpg");
  });

  it("Remover foto tira a URL antes de publicar", async () => {
    const onPublicar = abrir();
    const { container, getByText } = render(<LegendaModal />);
    const input = container.querySelector('input[type="file"]');
    fireEvent.change(input, { target: { files: [foto()] } });
    await waitFor(() => expect(container.querySelector(".legenda-foto-preview img")).toBeTruthy());

    fireEvent.click(getByText("Remover foto"));
    expect(container.querySelector(".legenda-foto-preview")).toBeNull();

    fireEvent.click(getByText("Publicar sem legenda"));
    expect(onPublicar).toHaveBeenCalledWith(null, null);
  });

  it("falha no envio avisa e não trava o publicar sem foto", async () => {
    enviarImagemDoPost.mockRejectedValueOnce(new Error("Imagem muito grande (máx. 5 MB)."));
    const onPublicar = abrir();
    const { container, getByText } = render(<LegendaModal />);
    const input = container.querySelector('input[type="file"]');
    fireEvent.change(input, { target: { files: [foto()] } });

    await waitFor(() => expect(useStore.getState().toast).toBeTruthy());
    expect(useStore.getState().toast.msg).toMatch(/máx/i);
    expect(container.querySelector(".legenda-foto-preview")).toBeNull();

    fireEvent.click(getByText("Publicar sem legenda"));
    expect(onPublicar).toHaveBeenCalledWith(null, null);
  });
});
