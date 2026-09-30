import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, fireEvent } from "@testing-library/react";

vi.mock("../../../services/feedService", () => ({
  paginaDoFeed: vi.fn(async () => []),
  publicarAtividades: vi.fn(async () => {}),
  curtidasDaPagina: vi.fn(async () => ({})),
  alternarCurtidaAtividade: vi.fn(async () => {}),
  comentariosContagemDaPagina: vi.fn(async () => ({})),
  comentariosDe: vi.fn(async () => []),
  comentar: vi.fn(async () => ({})),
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
    feedFim: true,
    feedBuscando: false,
    amizades: [],
    seguindo: new Set(),
    nomes: { amigo1: { nome: "Ana" } },
    feedCurtidas: {},
    feedComentariosContagem: {},
    comentandoEm: null,
    ...p,
  });

afterEach(cleanup);

// ---------- curtir/comentar: só em post de evento único ----------
// A mesma fronteira da legenda e da foto — uma linha agrupada
// ("adicionou 12 obras") não tem um `atividade_id` sozinho.
describe("FeedCard — rodapé de curtir e comentar", () => {
  // Eram quatro ações: curtir, comentar, repostar e citar. As duas
  // últimas saíram com o `repostou` — o feed voltou carregando só
  // leitura (`TIPOS_DO_FEED`, no lib/feed.js), e um botão que cria um
  // evento que a tela não mostra é uma promessa que ela não cumpre.
  // Ficam as duas que se penduram num evento JÁ visível e não
  // acrescentam linha nenhuma à linha do tempo de ninguém.
  it("post de evento único ganha curtir e comentar, e só", () => {
    montar({ feed: [evento()] });
    const { container } = render(<FeedCard />);
    expect(container.querySelector(".feed-post-footer")).toBeTruthy();
    expect(container.querySelectorAll(".feed-acao")).toHaveLength(2);
  });

  it("mostra a contagem de curtidas e comentários já carregada", () => {
    montar({
      feed: [evento()],
      feedCurtidas: { e1: { n: 4, eu: true } },
      feedComentariosContagem: { e1: 2 },
    });
    const { container } = render(<FeedCard />);
    const [curtir, comentar] = container.querySelectorAll(".feed-acao");
    expect(curtir.textContent).toContain("4");
    expect(curtir.classList.contains("on")).toBe(true);
    expect(comentar.textContent).toContain("2");
  });

  it("tocar em curtir chama curtirPost com o id certo", () => {
    const curtirPost = vi.fn();
    montar({ feed: [evento()], curtirPost });
    const { container } = render(<FeedCard />);
    fireEvent.click(container.querySelectorAll(".feed-acao")[0]);
    expect(curtirPost).toHaveBeenCalledWith("e1");
  });

  it("tocar em comentar abre o ComentariosModal com a fotografia do post", () => {
    const abrirComentarios = vi.fn();
    montar({ feed: [evento()], abrirComentarios });
    const { container } = render(<FeedCard />);
    fireEvent.click(container.querySelectorAll(".feed-acao")[1]);
    expect(abrirComentarios).toHaveBeenCalledTimes(1);
    const info = abrirComentarios.mock.calls[0][0];
    expect(info.atividadeId).toBe("e1");
    expect(info.nome).toBe("Ana");
  });
});
