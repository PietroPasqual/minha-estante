import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";

vi.mock("../../../services/feedService", () => ({
  paginaDoFeed: vi.fn(async () => []),
  publicarAtividades: vi.fn(async () => {}),
  repostsDaPagina: vi.fn(async () => ({})),
}));

import { useStore } from "../../../store/useStore";
import FeedCard from "../FeedCard";

const evento = (p = {}) => ({
  id: "e1",
  user_id: "eu",
  tipo: "finalizou",
  obra_id: "o1",
  dados: {},
  created_at: "2026-08-06T12:00:00.000Z",
  obras: { id: "o1", name: "Berserk", tipo: "manga", cover_url: null },
  ...p,
});

const montar = (feed) =>
  useStore.setState({
    user: { id: "eu" },
    feed,
    feedFim: true,
    feedBuscando: false,
    amizades: [],
    nomes: {},
  });

afterEach(cleanup);

// ---------- a legenda só aparece onde nasceu ----------
// Legenda é do <select> do card (ver publicarComLegenda), um post por
// vez — uma linha AGRUPADA ("adicionou 12 obras") não tem como ter uma
// legenda só seu, então não olha para `dados.legenda` nesse caso.
describe("FeedCard mostra a legenda do post", () => {
  it("com legenda, aparece entre a frase e o 'há...'", () => {
    montar([evento({ dados: { legenda: "valeu a pena" } })]);
    const { container } = render(<FeedCard />);
    const legenda = container.querySelector(".feed-legenda");
    expect(legenda.textContent).toBe('"valeu a pena"');
  });

  it("sem legenda, a linha não aparece", () => {
    montar([evento()]);
    const { container } = render(<FeedCard />);
    expect(container.querySelector(".feed-legenda")).toBeNull();
  });

  it("linha agrupada ignora dados.legenda mesmo se existir", () => {
    montar([
      evento({ id: "e1", tipo: "adicionou", dados: { legenda: "x" } }),
      evento({ id: "e2", tipo: "adicionou", dados: {} }),
    ]);
    const { container } = render(<FeedCard />);
    expect(container.querySelector(".feed-legenda")).toBeNull();
  });
});

describe("FeedCard mostra a foto do post", () => {
  it("com imagem_url, desenha a imagem", () => {
    montar([evento({ dados: { imagem_url: "https://x/posts/u1/foto.jpg" } })]);
    const { container } = render(<FeedCard />);
    const img = container.querySelector(".feed-imagem");
    expect(img.src).toBe("https://x/posts/u1/foto.jpg");
  });

  it("sem imagem_url, não desenha nada", () => {
    montar([evento()]);
    const { container } = render(<FeedCard />);
    expect(container.querySelector(".feed-imagem")).toBeNull();
  });

  it("linha agrupada ignora dados.imagem_url mesmo se existir", () => {
    montar([
      evento({ id: "e1", tipo: "adicionou", dados: { imagem_url: "https://x/foto.jpg" } }),
      evento({ id: "e2", tipo: "adicionou", dados: {} }),
    ]);
    const { container } = render(<FeedCard />);
    expect(container.querySelector(".feed-imagem")).toBeNull();
  });
});
