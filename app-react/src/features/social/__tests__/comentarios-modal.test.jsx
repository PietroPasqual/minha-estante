import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, fireEvent, waitFor } from "@testing-library/react";

const enviarImagemDoPost = vi.hoisted(() => vi.fn(async () => "https://x/posts/eu/foto.jpg"));
vi.mock("../../../services/postsService", () => ({
  enviarImagemDoPost: (...a) => enviarImagemDoPost(...a),
}));

import { useStore } from "../../../store/useStore";
import ComentariosModal from "../ComentariosModal";

const postPinado = {
  atividadeId: "a1",
  nome: "Ana",
  avatarUrl: null,
  quando: "2026-08-06T12:00:00.000Z",
  acao: "terminou",
  comObra: true,
  obra: { id: "o1", name: "Berserk" },
  legenda: null,
  imagem: null,
};

const montar = (p = {}) =>
  useStore.setState({
    user: { id: "eu" },
    nomes: { ana: { nome: "Ana" } },
    comentandoEm: postPinado,
    feedComentarios: {},
    feedCurtidas: {},
    curtirPost: vi.fn(),
    enviarComentario: vi.fn(async () => {}),
    fecharComentarios: vi.fn(),
    ...p,
  });

const foto = () => new File(["conteudo"], "foto.jpg", { type: "image/jpeg" });

afterEach(() => {
  cleanup();
  enviarImagemDoPost.mockClear();
});

// ---------- é uma TELA, não um pop-up ----------
// Sai do `Modal` compartilhado (bottom sheet no celular, diálogo
// centralizado no PC) de propósito: cobre a janela inteira nos dois,
// como o "Postar" do Twitter — não uma folha por cima da tela atual.
describe("ComentariosModal — é tela própria, não modal", () => {
  it("sem comentandoEm, não desenha nada", () => {
    montar({ comentandoEm: null });
    const { container } = render(<ComentariosModal />);
    expect(container.firstChild).toBeNull();
  });

  it("cobre a tela inteira, com cabeçalho e botão de voltar", () => {
    montar();
    const { container, getByLabelText } = render(<ComentariosModal />);
    expect(container.querySelector(".tela-comentarios")).toBeTruthy();
    expect(container.querySelector(".modal")).toBeNull();
    expect(container.querySelector(".overlay")).toBeNull();
    expect(getByLabelText("Voltar")).toBeTruthy();
  });

  it("o botão de voltar fecha a tela", () => {
    const fecharComentarios = vi.fn();
    montar({ fecharComentarios });
    const { getByLabelText } = render(<ComentariosModal />);
    fireEvent.click(getByLabelText("Voltar"));
    expect(fecharComentarios).toHaveBeenCalledTimes(1);
  });
});

describe("ComentariosModal — o post pinado e a conversa", () => {
  it("mostra o post pinado (frase, obra) e a curtida atual", () => {
    montar({ feedCurtidas: { a1: { n: 5, eu: true } } });
    const { getByText, container } = render(<ComentariosModal />);
    expect(getByText("Ana")).toBeTruthy();
    expect(getByText("Berserk")).toBeTruthy();
    const curtir = container.querySelector(".feed-post-footer .feed-acao");
    expect(curtir.textContent).toContain("5");
    expect(curtir.classList.contains("on")).toBe(true);
  });

  it("enquanto os comentários carregam, mostra 'carregando…'", () => {
    montar({ feedComentarios: {} });
    const { getByText } = render(<ComentariosModal />);
    expect(getByText(/carregando/)).toBeTruthy();
  });

  it("lista vazia (já buscou, e não tinha nada) tem mensagem própria", () => {
    montar({ feedComentarios: { a1: [] } });
    const { getByText } = render(<ComentariosModal />);
    expect(getByText(/nenhum comentário/i)).toBeTruthy();
  });

  it("mostra os comentários carregados, com o nome de quem escreveu", () => {
    montar({
      feedComentarios: {
        a1: [{ id: "c1", user_id: "ana", texto: "que emocionante!" }],
      },
    });
    const { getByText } = render(<ComentariosModal />);
    expect(getByText("que emocionante!", { exact: false })).toBeTruthy();
  });

  it("comentário com foto mostra a imagem", () => {
    montar({
      feedComentarios: {
        a1: [{ id: "c1", user_id: "ana", texto: null, imagem_url: "https://x/foto.jpg" }],
      },
    });
    const { container } = render(<ComentariosModal />);
    const img = container.querySelector(".feed-comentario-imagem");
    expect(img.src).toBe("https://x/foto.jpg");
  });

  it("tocar em curtir chama curtirPost com o id do post pinado", () => {
    const curtirPost = vi.fn();
    montar({ curtirPost });
    const { container } = render(<ComentariosModal />);
    fireEvent.click(container.querySelector(".feed-post-footer .feed-acao"));
    expect(curtirPost).toHaveBeenCalledWith("a1");
  });
});

describe("ComentariosModal — escrever um comentário", () => {
  it("Enviar manda o texto (sem foto) e limpa o campo", async () => {
    const enviarComentario = vi.fn(async () => {});
    montar({ enviarComentario, feedComentarios: { a1: [] } });
    const { getByPlaceholderText, getByText } = render(<ComentariosModal />);
    const campo = getByPlaceholderText("Escreva um comentário…");
    fireEvent.change(campo, { target: { value: "concordo!" } });
    fireEvent.click(getByText("Enviar"));
    await waitFor(() => expect(enviarComentario).toHaveBeenCalledWith("a1", "concordo!", null));
    expect(campo.value).toBe("");
  });

  it("Enter também envia", async () => {
    const enviarComentario = vi.fn(async () => {});
    montar({ enviarComentario, feedComentarios: { a1: [] } });
    const { getByPlaceholderText } = render(<ComentariosModal />);
    const campo = getByPlaceholderText("Escreva um comentário…");
    fireEvent.change(campo, { target: { value: "oi" } });
    fireEvent.keyDown(campo, { key: "Enter" });
    await waitFor(() => expect(enviarComentario).toHaveBeenCalledWith("a1", "oi", null));
  });

  it("texto vazio (sem foto) não habilita o Enviar", () => {
    montar({ feedComentarios: { a1: [] } });
    const { getByText } = render(<ComentariosModal />);
    expect(getByText("Enviar").disabled).toBe(true);
  });
});

// ---------- também dá para comentar só com foto ----------
describe("ComentariosModal — foto no comentário", () => {
  it("escolher uma foto sobe na hora e mostra a prévia", async () => {
    montar({ feedComentarios: { a1: [] } });
    const { container } = render(<ComentariosModal />);
    const input = container.querySelector('input[type="file"]');
    fireEvent.change(input, { target: { files: [foto()] } });

    await waitFor(() => expect(container.querySelector(".comentario-novo-foto img")).toBeTruthy());
    expect(enviarImagemDoPost).toHaveBeenCalledWith(expect.anything(), "eu");
  });

  it("com foto e sem texto, o Enviar já habilita", async () => {
    const enviarComentario = vi.fn(async () => {});
    montar({ enviarComentario, feedComentarios: { a1: [] } });
    const { container, getByText } = render(<ComentariosModal />);
    const input = container.querySelector('input[type="file"]');
    fireEvent.change(input, { target: { files: [foto()] } });
    await waitFor(() => expect(container.querySelector(".comentario-novo-foto img")).toBeTruthy());

    expect(getByText("Enviar").disabled).toBe(false);
    fireEvent.click(getByText("Enviar"));
    await waitFor(() =>
      expect(enviarComentario).toHaveBeenCalledWith("a1", "", "https://x/posts/eu/foto.jpg")
    );
  });

  it("Remover foto tira a prévia e desabilita o Enviar de novo", async () => {
    montar({ feedComentarios: { a1: [] } });
    const { container, getByLabelText, getByText } = render(<ComentariosModal />);
    const input = container.querySelector('input[type="file"]');
    fireEvent.change(input, { target: { files: [foto()] } });
    await waitFor(() => expect(container.querySelector(".comentario-novo-foto img")).toBeTruthy());

    fireEvent.click(getByLabelText("Remover foto"));
    expect(container.querySelector(".comentario-novo-foto")).toBeNull();
    expect(getByText("Enviar").disabled).toBe(true);
  });

  it("falha no envio avisa e não trava o campo de texto", async () => {
    enviarImagemDoPost.mockRejectedValueOnce(new Error("Imagem muito grande (máx. 5 MB)."));
    montar({ feedComentarios: { a1: [] } });
    const { container } = render(<ComentariosModal />);
    const input = container.querySelector('input[type="file"]');
    fireEvent.change(input, { target: { files: [foto()] } });

    await waitFor(() => expect(useStore.getState().toast).toBeTruthy());
    expect(useStore.getState().toast.msg).toMatch(/máx/i);
    expect(container.querySelector(".comentario-novo-foto")).toBeNull();
  });
});
