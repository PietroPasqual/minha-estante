import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, fireEvent } from "@testing-library/react";

vi.mock("../../../services/feedService", () => ({
  paginaDoFeed: vi.fn(async () => []),
  publicarAtividades: vi.fn(async () => {}),
  repostsDaPagina: vi.fn(async () => ({})),
}));

import { useStore } from "../../../store/useStore";
import FeedCard from "../FeedCard";

afterEach(() => {
  cleanup();
  useStore.setState({ novoPostAberto: false });
});

const montar = () =>
  useStore.setState({
    user: { id: "eu" },
    perfil: { avatar_url: null },
    feed: [],
    feedFim: true,
    feedBuscando: false,
    amizades: [],
    seguindo: new Set(),
    nomes: {},
  });

// O compositor precisa aparecer sempre — inclusive com o feed vazio —
// para a primeira pessoa a abrir o app não precisar de conteúdo alheio
// para descobrir que dá para publicar.
describe("FeedCard — botão de compor", () => {
  it("aparece mesmo com o feed vazio", () => {
    montar();
    const { getByText } = render(<FeedCard />);
    expect(getByText("No que você está pensando?")).toBeTruthy();
  });

  it("um toque abre o compositor", () => {
    montar();
    const { getByText } = render(<FeedCard />);
    fireEvent.click(getByText("No que você está pensando?"));
    expect(useStore.getState().novoPostAberto).toBe(true);
  });
});
