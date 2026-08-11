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
  user_id: "amigo",
  tipo: "postou",
  obra_id: null,
  dados: { legenda: "Reorganizei a estante inteira hoje!" },
  created_at: "2026-08-10T12:00:00.000Z",
  obras: null,
  ...p,
});

const montar = (feed) =>
  useStore.setState({
    user: { id: "eu" },
    feed,
    feedFim: true,
    feedBuscando: false,
    amizades: [],
    nomes: { amigo: { nome: "Amiga", avatarUrl: null } },
  });

afterEach(cleanup);

// ---------- post livre: sem obra, sem verbo ----------
describe("FeedCard mostra um post livre", () => {
  it("o texto aparece sem aspas nem itálico, como o corpo do post", () => {
    montar([evento()]);
    const { container } = render(<FeedCard />);
    const corpo = container.querySelector(".feed-post-texto");
    expect(corpo.textContent).toBe("Reorganizei a estante inteira hoje!");
    expect(container.querySelector(".feed-legenda")).toBeNull();
  });

  it("não desenha a linha 'Fulano ___' — não há verbo nem obra", () => {
    montar([evento()]);
    const { container } = render(<FeedCard />);
    expect(container.querySelector(".feed-post-frase")).toBeNull();
    expect(container.querySelector(".feed-obra")).toBeNull();
  });

  it("com foto, mostra a imagem — sem cair para a capa de obra nenhuma", () => {
    montar([evento({ dados: { imagem_url: "https://x/foto.jpg" } })]);
    const { container } = render(<FeedCard />);
    expect(container.querySelector(".feed-imagem").src).toBe("https://x/foto.jpg");
  });

  it("tem curtir e comentar, como qualquer post de evento único", () => {
    montar([evento()]);
    const { container } = render(<FeedCard />);
    expect(container.querySelector(".feed-post-footer")).toBeTruthy();
  });
});
