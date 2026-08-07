import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";

vi.mock("../Trilha", () => ({ default: () => <div>TRILHA</div> }));
vi.mock("../../chat/Conversas", () => ({ default: () => <div>CONVERSAS</div> }));
vi.mock("../../../components/AmigosBar", () => ({ default: () => <div>BARRA</div> }));
vi.mock("../FeedCard", () => ({ default: () => <div>FEED</div> }));
vi.mock("../../../hooks/useTrilhas", () => ({ useTrilhas: () => ({ trilhas: [] }) }));

import { useStore } from "../../../store/useStore";
import Social from "../Social";
import TabsSocial from "../../../components/TabsSocial";

const montar = (p = {}) =>
  useStore.setState({
    user: { id: "eu" },
    secao: "social",
    abaSocial: "amigos",
    amizades: [],
    grupos: [],
    naoLidas: [],
    ...p,
  });

beforeEach(() => montar());
afterEach(cleanup);

// O feed morava no FIM do Perfil, depois de rolar a lista inteira de
// amigos. Virou aba própria porque é conteúdo dos outros, não da sua
// conta.
describe("a aba Feed", () => {
  it("existe na barra social", () => {
    const { container } = render(<TabsSocial />);
    const abas = [...container.querySelectorAll(".tab-social")].map((b) => b.dataset.tab);
    expect(abas).toEqual(["amigos", "trilha", "feed"]);
  });

  // "12" ao lado de Feed seria o tamanho da PÁGINA carregada, não de
  // novidades: mudaria ao rolar e não significaria nada.
  it("é a única sem contagem", () => {
    const { container } = render(<TabsSocial />);
    const feed = container.querySelector('[data-tab="feed"]');
    const trilha = container.querySelector('[data-tab="trilha"]');
    expect(feed.querySelector(".count")).toBeNull();
    expect(trilha.querySelector(".count")).toBeTruthy();
  });

  it("abre o feed quando é a aba escolhida", () => {
    montar({ abaSocial: "feed" });
    const { container } = render(<Social />);
    expect(container.textContent).toContain("FEED");
    expect(container.textContent).not.toContain("CONVERSAS");
  });

  it("não rouba as outras abas", () => {
    montar({ abaSocial: "trilha" });
    const { container } = render(<Social />);
    expect(container.textContent).toContain("TRILHA");
    expect(container.textContent).not.toContain("FEED");
  });

  // O fallback de sempre: valor desconhecido continua caindo em Amigos,
  // e o `feed` foi posto ANTES dele justamente para não mudar isso.
  it("valor desconhecido continua caindo em Amigos", () => {
    montar({ abaSocial: "coisa-que-nao-existe" });
    const { container } = render(<Social />);
    expect(container.textContent).toContain("CONVERSAS");
  });
});
