import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, fireEvent } from "@testing-library/react";

vi.mock("../../../services/feedService", () => ({
  paginaDoFeed: vi.fn(async () => []),
  publicarAtividades: vi.fn(async () => {}),
  repostsDaPagina: vi.fn(async () => ({})),
}));

import { useStore } from "../../../store/useStore";
import FeedCard from "../FeedCard";
import { TIPOS_DO_FEED } from "../../../lib/feed";

// ---------- "somente o que cada um viu ou tá vendo" ----------
// O `lib/feed-somente-leituras.test.js` prova a REGRA; este prova que
// ela chega à tela, e que as portas que ela invalidou foram embora
// junto. São coisas diferentes: já houve etapa neste projeto em que a
// conta estava certa e a tela não a usava.
//
// Este arquivo substitui quatro que descreviam o feed antigo —
// `feed-card-compor`, `feed-card-postou`, `feed-card-repost` e
// `feed-card-resenha`. Eles não "quebraram": o que eles guardavam deixou
// de ser verdade, e um teste que guarda uma promessa revogada é pior que
// nenhum.

const evento = (tipo, p = {}) => ({
  id: `e-${tipo}`,
  user_id: "amigo",
  tipo,
  obra_id: "o1",
  obras: { id: "o1", name: "Berserk", tipo: "manga", cover_url: null },
  dados: {},
  created_at: "2026-09-10T12:00:00.000Z",
  ...p,
});

const montar = (feed) =>
  useStore.setState({
    user: { id: "eu" },
    perfil: { avatar_url: null },
    feed,
    feedFim: true,
    feedBuscando: false,
    amizades: [],
    seguindo: new Set(),
    nomes: { amigo: { nome: "Amiga", avatarUrl: null } },
    feedCurtidas: {},
    feedComentariosContagem: {},
    comentandoEm: null,
  });

afterEach(cleanup);

describe("o que a tela desenha", () => {
  it.each(TIPOS_DO_FEED)("%s vira um post", (tipo) => {
    montar([evento(tipo, { dados: tipo === "releu" ? { n: 2 } : {} })]);
    const { container } = render(<FeedCard />);
    expect(container.querySelectorAll(".feed-post")).toHaveLength(1);
    expect(container.querySelector(".feed-obra .feed-obra-nome").textContent.trim()).toBe(
      "Berserk"
    );
  });
});

describe("o que a tela não desenha", () => {
  // Um por tipo excluído, e cada um com a forma que o banco realmente
  // devolve — um `postou` não tem obra, um `repostou` traz o `original`.
  it("um post de texto livre não aparece", () => {
    montar([
      evento("postou", {
        obra_id: null,
        obras: null,
        dados: { legenda: "Reorganizei a estante inteira hoje!" },
      }),
    ]);
    const { container, getByText } = render(<FeedCard />);
    expect(container.querySelectorAll(".feed-post")).toHaveLength(0);
    expect(container.querySelector(".feed-post-texto")).toBeNull();
    // E a tela não fica quebrada: ela diz que está vazia.
    expect(getByText(/nada por aqui ainda/i)).toBeTruthy();
  });

  it("um repost não aparece — nem ele, nem o original que ele carrega", () => {
    montar([
      evento("repostou", {
        obra_id: null,
        obras: null,
        repost_de: "orig1",
        original: {
          id: "orig1",
          user_id: "autor",
          tipo: "postou",
          obra_id: null,
          obras: null,
          dados: { legenda: "Um livro incrível." },
          created_at: "2026-09-09T12:00:00.000Z",
        },
      }),
    ]);
    const { container } = render(<FeedCard />);
    expect(container.querySelectorAll(".feed-post")).toHaveLength(0);
    expect(container.textContent).not.toContain("Um livro incrível.");
    expect(container.querySelector(".feed-repost-selo")).toBeNull();
  });

  it.each(["listou", "avaliou", "resenhou", "favoritou", "adicionou"])("%s não aparece", (tipo) => {
    montar([evento(tipo, { dados: { nota: 9, trecho: "Que obra." } })]);
    const { container } = render(<FeedCard />);
    expect(container.querySelectorAll(".feed-post")).toHaveLength(0);
  });

  it("a leitura sobrevive no meio dos excluídos, e sozinha", () => {
    montar([
      evento("postou", { id: "p1", obra_id: null, obras: null, dados: { legenda: "oi" } }),
      evento("finalizou", { id: "f1" }),
      evento("adicionou", { id: "a1" }),
    ]);
    const { container } = render(<FeedCard />);
    expect(container.querySelectorAll(".feed-post")).toHaveLength(1);
    expect(container.querySelector(".feed-post-frase").textContent).toContain("terminou");
  });
});

// ---------- as portas que publicavam para lugar nenhum ----------
// Com `postou` e `repostou` fora do feed, um botão que os cria é uma
// promessa que a tela não pode cumprir: a pessoa escreve, publica, e
// nada aparece. Estes três testes existem para que devolver o botão sem
// devolver o tipo seja impossível de fazer por descuido.
describe("o compositor e o repostar saíram junto", () => {
  it("não há botão de compor", () => {
    montar([]);
    const { queryByText } = render(<FeedCard />);
    expect(queryByText("No que você está pensando?")).toBeNull();
    expect(useStore.getState().novoPostAberto).toBe(false);
  });

  it("um post de leitura não tem botão de repostar nem de citar", () => {
    montar([evento("finalizou")]);
    const { container, queryByLabelText } = render(<FeedCard />);
    // O rodapé continua: curtir e comentar se penduram num evento que
    // ESTÁ na tela e não acrescentam linha nenhuma à linha do tempo.
    expect(container.querySelector(".feed-post-footer")).toBeTruthy();
    expect(queryByLabelText("Curtir")).toBeTruthy();
    expect(queryByLabelText("Comentar")).toBeTruthy();
    expect(queryByLabelText("Repostar")).toBeNull();
    expect(queryByLabelText("Desfazer repost")).toBeNull();
    expect(queryByLabelText("Citar")).toBeNull();
    expect(container.querySelector(".feed-acao-repost")).toBeNull();
  });
});

describe("o chip da obra no post", () => {
  it("tocar no chip abre a ficha da obra pela loja", () => {
    montar([
      evento("iniciou", {
        obras: { id: "o1", name: "Berserk", tipo: "manga", cover_url: null, midia_id: "m1" },
      }),
    ]);
    useStore.setState({ fichaAberta: null });
    const { getByRole } = render(<FeedCard />);
    fireEvent.click(getByRole("button", { name: "Ver a ficha de Berserk" }));
    expect(useStore.getState().fichaAberta).toEqual({
      midia_id: "m1",
      titulo: "Berserk",
      capa_url: null,
      tipo: "manga",
    });
    useStore.setState({ fichaAberta: null });
  });
});
