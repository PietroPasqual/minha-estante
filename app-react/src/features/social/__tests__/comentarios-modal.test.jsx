import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, fireEvent, waitFor } from "@testing-library/react";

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
    toast: null,
    ...p,
  });

afterEach(cleanup);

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

  // Comentários antigos (de antes de a foto ter sido tirada do ar) ainda
  // podem ter uma imagem gravada — continuam aparecendo normalmente,
  // só não é mais possível ENVIAR uma nova.
  it("comentário antigo com foto ainda mostra a imagem", () => {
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
  it("Enviar manda o texto e limpa o campo", async () => {
    const enviarComentario = vi.fn(async () => {});
    montar({ enviarComentario, feedComentarios: { a1: [] } });
    const { getByPlaceholderText, getByText } = render(<ComentariosModal />);
    const campo = getByPlaceholderText("Escreva um comentário…");
    fireEvent.change(campo, { target: { value: "concordo!" } });
    fireEvent.click(getByText("Enviar"));
    await waitFor(() => expect(enviarComentario).toHaveBeenCalledWith("a1", "concordo!"));
    expect(campo.value).toBe("");
  });

  it("Enter também envia", async () => {
    const enviarComentario = vi.fn(async () => {});
    montar({ enviarComentario, feedComentarios: { a1: [] } });
    const { getByPlaceholderText } = render(<ComentariosModal />);
    const campo = getByPlaceholderText("Escreva um comentário…");
    fireEvent.change(campo, { target: { value: "oi" } });
    fireEvent.keyDown(campo, { key: "Enter" });
    await waitFor(() => expect(enviarComentario).toHaveBeenCalledWith("a1", "oi"));
  });

  it("texto vazio não habilita o Enviar", () => {
    montar({ feedComentarios: { a1: [] } });
    const { getByText } = render(<ComentariosModal />);
    expect(getByText("Enviar").disabled).toBe(true);
  });
});

// ---------- o filtro trava ANTES de enviar ----------
describe("ComentariosModal — filtro de baixo calão", () => {
  it("com palavrão, não envia e avisa com a palavra censurada", async () => {
    const enviarComentario = vi.fn(async () => {});
    montar({ enviarComentario, feedComentarios: { a1: [] } });
    const { getByPlaceholderText, getByText } = render(<ComentariosModal />);
    const campo = getByPlaceholderText("Escreva um comentário…");
    fireEvent.change(campo, { target: { value: "isso é bosta" } });
    fireEvent.click(getByText("Enviar"));
    expect(enviarComentario).not.toHaveBeenCalled();
    expect(useStore.getState().toast.msg).toContain("b***a");
  });

  it("o campo mantém o texto para a pessoa corrigir", async () => {
    montar({ feedComentarios: { a1: [] } });
    const { getByPlaceholderText, getByText } = render(<ComentariosModal />);
    const campo = getByPlaceholderText("Escreva um comentário…");
    fireEvent.change(campo, { target: { value: "que merda" } });
    fireEvent.click(getByText("Enviar"));
    expect(campo.value).toBe("que merda");
  });
});
