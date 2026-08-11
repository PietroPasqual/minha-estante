import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, fireEvent } from "@testing-library/react";

vi.mock("../../../services/feedService", () => ({
  paginaDoFeed: vi.fn(async () => []),
  publicarAtividades: vi.fn(async () => {}),
  repostsDaPagina: vi.fn(async () => ({})),
}));

import { useStore } from "../../../store/useStore";
import FeedCard from "../FeedCard";

const evento = (p = {}) => ({
  id: "e1",
  user_id: "amigo",
  tipo: "resenhou",
  obra_id: "o1",
  dados: { trecho: "Um livro que muda a vida.", spoiler: false },
  created_at: "2026-08-06T12:00:00.000Z",
  obras: { id: "o1", name: "Berserk", tipo: "manga", cover_url: null },
  ...p,
});

const montar = (feed, userId = "eu") =>
  useStore.setState({
    user: { id: userId },
    feed,
    feedFim: true,
    feedBuscando: false,
    amizades: [],
    nomes: { amigo: { nome: "Amigo", avatarUrl: null } },
  });

afterEach(cleanup);

describe("FeedCard mostra a resenha", () => {
  it("o trecho aparece como a legenda do post", () => {
    montar([evento()]);
    const { container } = render(<FeedCard />);
    const trecho = container.querySelector(".feed-legenda");
    expect(trecho.textContent).toBe('"Um livro que muda a vida."');
  });

  it("marcada como spoiler, na resenha de outra pessoa, some atrás do aviso", () => {
    montar([evento({ dados: { trecho: "O vilão é o próprio herói.", spoiler: true } })]);
    const { container } = render(<FeedCard />);
    // o texto some visualmente (é o CSS de `.spoiler-blur-texto` que
    // borra), mas continua acessível a leitor de tela por trás do
    // `aria-hidden` — este teste prova a estrutura, não o CSS.
    const oculto = container.querySelector(".spoiler-blur-texto");
    expect(oculto).toBeTruthy();
    expect(oculto.getAttribute("aria-hidden")).toBe("true");
    expect(oculto.textContent).toContain("O vilão é o próprio herói.");
    expect(container.textContent).toMatch(/Contém spoiler/);
  });

  it("um toque revela o spoiler", () => {
    montar([evento({ dados: { trecho: "O vilão é o próprio herói.", spoiler: true } })]);
    const { container } = render(<FeedCard />);
    fireEvent.click(container.querySelector(".spoiler-blur"));
    expect(container.textContent).toContain("O vilão é o próprio herói.");
  });

  // A sua própria resenha não borra para você — você já sabe o que
  // escreveu, e marcar de novo só atrapalharia de reler o que postou.
  it("a SUA resenha com spoiler não borra para você mesmo", () => {
    montar(
      [evento({ user_id: "eu", dados: { trecho: "Eu mesmo escrevi isso.", spoiler: true } })],
      "eu"
    );
    const { container } = render(<FeedCard />);
    expect(container.querySelector(".spoiler-blur")).toBeNull();
    expect(container.textContent).toContain("Eu mesmo escrevi isso.");
  });

  it("sem trecho, a linha não aparece", () => {
    montar([evento({ dados: {} })]);
    const { container } = render(<FeedCard />);
    expect(container.querySelector(".feed-legenda")).toBeNull();
  });
});
