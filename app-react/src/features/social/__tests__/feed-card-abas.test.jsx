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

// ---------- Tudo é tudo; Seguindo é só quem se segue ----------
// As duas abas leem a MESMA página já buscada (amigos + seguidos + você
// — ver carregarFeed) e filtram na tela, sem pedir de novo ao banco.
//
// A primeira se chamava "Para você" e virou "Tudo" quando a seção "Em
// alta" passou a se chamar "For you": o app teria duas telas com o mesmo
// nome, uma em português e outra em inglês.
describe("FeedCard — abas Tudo / Seguindo", () => {
  it("nasce em 'Tudo', com as duas abas visíveis", () => {
    montar();
    const { getByText } = render(<FeedCard />);
    expect(getByText("Tudo").getAttribute("aria-selected")).toBe("true");
    expect(getByText("Seguindo")).toBeTruthy();
  });

  // E o nome antigo não pode ter sobrado em lugar nenhum da tela.
  it("não há mais uma aba chamada 'Para você'", () => {
    montar();
    const { queryByText } = render(<FeedCard />);
    expect(queryByText("Para você")).toBeNull();
  });

  it("Tudo mostra amigo E quem eu sigo", () => {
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
  // As consultas aqui buscam dentro de `.feed-post`, o avatar DO POST.
  // Era obrigatório quando o compositor ("No que você está pensando?")
  // estava no topo com a mesma classe; ele saiu junto com os posts
  // livres, e a busca continua específica de propósito — ela descreve o
  // que o teste quer ver.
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

// ---------- imagem do post: só a foto antiga do post, nunca a capa ----------
// A capa da obra deixou de entrar como imagem do feed — "Ana terminou
// Berserk" fica só na frase, sem competir com uma capa ao lado. O que
// resta é a foto de um post antigo (de antes de o envio de foto ter
// saído do ar): continua aparecendo, é dado que já existia.
describe("FeedCard — imagem principal", () => {
  it("com dados.imagem_url (post antigo), mostra a foto", () => {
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

  it("sem foto do post, a capa da obra NÃO aparece", () => {
    montar({
      feed: [
        evento({
          obras: { id: "o1", name: "Berserk", tipo: "manga", cover_url: "https://x/capa.jpg" },
        }),
      ],
    });
    const { container } = render(<FeedCard />);
    expect(container.querySelector(".feed-imagem")).toBeNull();
  });

  it("sem foto e sem capa, não desenha imagem nenhuma", () => {
    montar({ feed: [evento()] });
    const { container } = render(<FeedCard />);
    expect(container.querySelector(".feed-imagem")).toBeNull();
  });
});
