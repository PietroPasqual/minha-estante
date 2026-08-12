import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, fireEvent } from "@testing-library/react";

vi.mock("../../../services/socialService", () => ({
  registrarVisita: vi.fn(),
  outroLado: (a, m) => (a.de === m ? a.para : a.de),
}));

import { useStore } from "../../../store/useStore";
import FeedPostCorpo from "../FeedPostCorpo";

const base = {
  userId: "outra",
  nome: "Duller",
  avatarUrl: null,
  quando: "2026-07-24T12:00:00Z",
  acao: "terminou",
  comObra: true,
  obra: { name: "Berserk" },
  souEu: false,
};

const montar = (p = {}) => {
  useStore.setState({
    user: { id: "eu" },
    secao: "feed",
    amigoPerfilAberto: null,
    amigoAberto: null,
    comentandoEm: null,
  });
  return render(<FeedPostCorpo {...base} {...p} />);
};

const autor = (c) => c.querySelector(".feed-post-autor");

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

// Antes, o nome de quem escreveu era texto morto: dava para ver o post
// de alguém no feed e não ter como chegar ao perfil dessa pessoa.
describe("tocar em quem escreveu abre o perfil dela", () => {
  it("o cabeçalho do post é um botão", () => {
    const { container } = montar();
    expect(autor(container)).toBeTruthy();
    expect(autor(container).textContent).toContain("Duller");
  });

  it("post de outra pessoa abre o perfil dela", () => {
    const { container } = montar();
    fireEvent.click(autor(container));
    expect(useStore.getState().amigoPerfilAberto).toEqual({ id: "outra", nome: "Duller" });
  });

  it("post seu leva ao SEU perfil, não ao de amigo", () => {
    const { container } = montar({ userId: "eu", nome: "Você", souEu: true });
    fireEvent.click(autor(container));
    expect(useStore.getState().secao).toBe("perfil");
    expect(useStore.getState().amigoPerfilAberto).toBeNull();
  });

  // A tela de comentários é desenhada POR CIMA de tudo (App.jsx): sem
  // fechá-la, o perfil abriria embaixo e a pessoa continuaria vendo a
  // conversa, como se o toque não tivesse funcionado.
  it("vindo da tela de comentários, ela fecha junto", () => {
    const { container } = montar();
    useStore.setState({ comentandoEm: { atividadeId: "a1" } });
    fireEvent.click(autor(container));
    expect(useStore.getState().comentandoEm).toBeNull();
    expect(useStore.getState().amigoPerfilAberto).toEqual({ id: "outra", nome: "Duller" });
  });

  // Post antigo, gravado antes de `userId` passar a ser enviado, não tem
  // para onde levar. Botão que não cumpre é pior que texto.
  it("sem o id de quem escreveu, volta a ser texto", () => {
    const { container } = montar({ userId: undefined });
    expect(autor(container)).toBeNull();
    expect(container.textContent).toContain("Duller");
  });
});
