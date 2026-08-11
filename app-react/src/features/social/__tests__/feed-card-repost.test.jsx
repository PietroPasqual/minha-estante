import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, fireEvent } from "@testing-library/react";

vi.mock("../../../services/feedService", () => ({
  paginaDoFeed: vi.fn(async () => []),
  publicarAtividades: vi.fn(async () => {}),
  repostsDaPagina: vi.fn(async () => ({})),
}));

import { useStore } from "../../../store/useStore";
import FeedCard from "../FeedCard";

const original = (p = {}) => ({
  id: "orig1",
  user_id: "autor",
  tipo: "postou",
  obra_id: null,
  obras: null,
  dados: { legenda: "Um livro incrível." },
  created_at: "2026-08-10T12:00:00.000Z",
  ...p,
});

// Como o banco devolve um `repostou`: id PRÓPRIO (da linha de repost),
// `repost_de` e o `original` embutido pelo join.
const repostEvento = (p = {}) => ({
  id: "r1",
  user_id: "reposter",
  tipo: "repostou",
  obra_id: null,
  obras: null,
  repost_de: "orig1",
  original: original(),
  dados: {},
  created_at: "2026-08-11T09:00:00.000Z",
  ...p,
});

const montar = (p = {}) =>
  useStore.setState({
    user: { id: "eu" },
    perfil: { avatar_url: null },
    feedFim: true,
    feedBuscando: false,
    amizades: [],
    seguindo: new Set(),
    nomes: { autor: { nome: "Autora" }, reposter: { nome: "Amigo Repostador" } },
    feedCurtidas: {},
    feedReposts: {},
    feedComentariosContagem: {},
    comentandoEm: null,
    repostarAberto: null,
    ...p,
  });

afterEach(cleanup);

describe("FeedCard mostra um repost", () => {
  it("o selo diz quem repostou", () => {
    montar({ feed: [repostEvento()] });
    const { getByText } = render(<FeedCard />);
    expect(getByText("🔁 Amigo Repostador repostou")).toBeTruthy();
  });

  it("o selo da SUA própria repostagem diz 'Você repostou'", () => {
    montar({ feed: [repostEvento({ user_id: "eu" })] });
    const { getByText } = render(<FeedCard />);
    expect(getByText("🔁 Você repostou")).toBeTruthy();
  });

  it("o cartão aninhado mostra o AUTOR original, não quem repostou", () => {
    montar({ feed: [repostEvento()] });
    const { container } = render(<FeedCard />);
    const aninhado = container.querySelector(".feed-post-aninhado");
    expect(aninhado).toBeTruthy();
    expect(aninhado.querySelector(".feed-post-nome").textContent).toBe("Autora");
    expect(aninhado.querySelector(".feed-post-texto").textContent).toBe("Um livro incrível.");
  });

  it("citando, o texto de quem repostou aparece ACIMA do cartão aninhado", () => {
    montar({
      feed: [repostEvento({ dados: { legenda: "Recomendo demais isso aqui." } })],
    });
    const { container } = render(<FeedCard />);
    expect(container.textContent).toContain("Recomendo demais isso aqui.");
    // a legenda de quem repostou não é a legenda do original
    const aninhado = container.querySelector(".feed-post-aninhado");
    expect(aninhado.textContent).not.toContain("Recomendo demais isso aqui.");
  });

  it("repost cujo original a RLS escondeu não vira linha", () => {
    montar({ feed: [repostEvento({ original: null })] });
    const { container } = render(<FeedCard />);
    expect(container.querySelector(".feed-post")).toBeNull();
  });

  it("curtir/comentar/repostar miram o ORIGINAL, não a linha de repost", () => {
    const curtirPost = vi.fn();
    montar({ feed: [repostEvento()], curtirPost });
    const { container } = render(<FeedCard />);
    fireEvent.click(container.querySelectorAll(".feed-acao")[0]);
    expect(curtirPost).toHaveBeenCalledWith("orig1");
  });
});

describe("FeedCard — botões de repostar", () => {
  it("repostar chama a ação com o id do original", () => {
    const repostar = vi.fn();
    montar({
      feed: [original()],
      // `original()` aqui tem `id: 'orig1'`, um post normal — repostável
      repostar,
    });
    const { container } = render(<FeedCard />);
    const btn = [...container.querySelectorAll(".feed-acao")].find((b) =>
      b.getAttribute("aria-label").includes("Repostar")
    );
    fireEvent.click(btn);
    expect(repostar).toHaveBeenCalledWith("orig1");
  });

  it("já repostado, o botão vira 'Desfazer repost' e o 'Citar' some", () => {
    const desfazerRepost = vi.fn();
    montar({
      feed: [original()],
      feedReposts: { orig1: { n: 1, eu: true } },
      desfazerRepost,
    });
    const { queryByLabelText, getByLabelText } = render(<FeedCard />);
    expect(queryByLabelText("Citar")).toBeNull();
    fireEvent.click(getByLabelText("Desfazer repost"));
    expect(desfazerRepost).toHaveBeenCalledWith("orig1");
  });

  it("Citar abre o compositor com os dados do post pinado", () => {
    const abrirRepostar = vi.fn();
    montar({ feed: [original()], abrirRepostar });
    const { getByLabelText } = render(<FeedCard />);
    fireEvent.click(getByLabelText("Citar"));
    expect(abrirRepostar).toHaveBeenCalledTimes(1);
    expect(abrirRepostar.mock.calls[0][0].atividadeId).toBe("orig1");
  });
});
