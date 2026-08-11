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
  user_id: "amigo1",
  tipo: "finalizou",
  obra_id: "o1",
  dados: {},
  created_at: "2026-08-06T12:00:00.000Z",
  obras: { id: "o1", name: "Berserk", tipo: "manga", cover_url: null },
  ...p,
});

const montar = (p = {}) =>
  useStore.setState({
    user: { id: "eu" },
    perfil: { avatar_url: null },
    feed: [],
    feedFim: true,
    feedBuscando: false,
    amizades: [],
    seguindo: new Set(),
    nomes: {},
    ...p,
  });

afterEach(cleanup);

// ---------- Para você é tudo; Seguindo é só quem se segue ----------
// As duas abas leem a MESMA página já buscada (amigos + seguidos + você
// — ver carregarFeed) e filtram na tela, sem pedir de novo ao banco.
describe("FeedCard — abas Para você / Seguindo", () => {
  it("nasce em 'Para você', com as duas abas visíveis", () => {
    montar();
    const { getByText } = render(<FeedCard />);
    expect(getByText("Para você").getAttribute("aria-selected")).toBe("true");
    expect(getByText("Seguindo")).toBeTruthy();
  });

  it("Para você mostra amigo E quem eu sigo", () => {
    montar({
      feed: [evento({ id: "e1", user_id: "amigo1" }), evento({ id: "e2", user_id: "seguido1" })],
      seguindo: new Set(["seguido1"]),
      nomes: { amigo1: { nome: "Ana" }, seguido1: { nome: "Beto" } },
    });
    const { container } = render(<FeedCard />);
    const nomes = [...container.querySelectorAll(".feed-post-nome")].map((n) => n.textContent);
    expect(nomes.sort()).toEqual(["Ana", "Beto"]);
  });

  it("Seguindo esconde quem não é seguido (mesmo sendo amigo)", () => {
    montar({
      feed: [
        evento({ id: "e1", user_id: "amigo-nao-seguido" }),
        evento({ id: "e2", user_id: "seguido1" }),
      ],
      seguindo: new Set(["seguido1"]),
      nomes: { "amigo-nao-seguido": { nome: "Ana" }, seguido1: { nome: "Beto" } },
    });
    const { container, getByText } = render(<FeedCard />);
    fireEvent.click(getByText("Seguindo"));
    const nomes = [...container.querySelectorAll(".feed-post-nome")].map((n) => n.textContent);
    expect(nomes).toEqual(["Beto"]);
  });

  it("Seguindo inclui os posts da própria pessoa", () => {
    montar({
      feed: [evento({ id: "e1", user_id: "eu" }), evento({ id: "e2", user_id: "amigo1" })],
      seguindo: new Set(),
      nomes: { amigo1: { nome: "Ana" } },
    });
    const { container, getByText } = render(<FeedCard />);
    fireEvent.click(getByText("Seguindo"));
    const nomes = [...container.querySelectorAll(".feed-post-nome")].map((n) => n.textContent);
    expect(nomes).toEqual(["Você"]);
  });

  it("Seguindo vazio tem uma mensagem própria", () => {
    montar({ feed: [evento({ user_id: "amigo1" })], seguindo: new Set() });
    const { getByText } = render(<FeedCard />);
    fireEvent.click(getByText("Seguindo"));
    expect(getByText(/ninguém que você segue/i)).toBeTruthy();
  });
});

// ---------- cabeçalho do post: avatar + nome + hora ----------
describe("FeedCard — cabeçalho de cada post", () => {
  // `.feed-avatar` também é a classe do avatar do compositor (o botão
  // "No que você está pensando?", sempre presente) — por isso as
  // consultas aqui buscam dentro de `.feed-post`, o avatar DO POST, não
  // o primeiro `.feed-avatar` da tela.
  it("mostra a inicial do nome quando não há avatarUrl", () => {
    montar({ feed: [evento()], nomes: { amigo1: { nome: "Ana" } } });
    const { container } = render(<FeedCard />);
    expect(container.querySelector(".feed-post .feed-avatar").textContent).toBe("A");
  });

  it("mostra a foto quando existe avatarUrl", () => {
    montar({
      feed: [evento()],
      nomes: { amigo1: { nome: "Ana", avatarUrl: "https://x/ana.jpg" } },
    });
    const { container } = render(<FeedCard />);
    const img = container.querySelector(".feed-post .feed-avatar img");
    expect(img.src).toBe("https://x/ana.jpg");
  });

  it("post próprio usa perfil.avatar_url, não nomes[]", () => {
    montar({
      feed: [evento({ user_id: "eu" })],
      perfil: { avatar_url: "https://x/eu.jpg" },
    });
    const { container, getByText } = render(<FeedCard />);
    expect(getByText("Você")).toBeTruthy();
    expect(container.querySelector(".feed-post .feed-avatar img").src).toBe("https://x/eu.jpg");
  });
});

// ---------- imagem do post: a foto, ou (sem ela) a capa da obra ----------
describe("FeedCard — imagem principal nunca duplica", () => {
  it("com dados.imagem_url, usa a foto do post e não a capa", () => {
    montar({
      feed: [
        evento({
          dados: { imagem_url: "https://x/post.jpg" },
          obras: { id: "o1", name: "Berserk", tipo: "manga", cover_url: "https://x/capa.jpg" },
        }),
      ],
    });
    const { container } = render(<FeedCard />);
    const imgs = container.querySelectorAll(".feed-imagem");
    expect(imgs).toHaveLength(1);
    expect(imgs[0].src).toBe("https://x/post.jpg");
  });

  it("sem foto do post, usa a capa da obra como imagem principal", () => {
    montar({
      feed: [
        evento({
          obras: { id: "o1", name: "Berserk", tipo: "manga", cover_url: "https://x/capa.jpg" },
        }),
      ],
    });
    const { container } = render(<FeedCard />);
    const img = container.querySelector(".feed-imagem");
    expect(img.src).toBe("https://x/capa.jpg");
  });

  it("sem foto e sem capa, não desenha imagem nenhuma", () => {
    montar({ feed: [evento()] });
    const { container } = render(<FeedCard />);
    expect(container.querySelector(".feed-imagem")).toBeNull();
  });
});
