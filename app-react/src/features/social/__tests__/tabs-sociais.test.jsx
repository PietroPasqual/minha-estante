import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";

vi.mock("../Trilha", () => ({ default: () => <div>TRILHA</div> }));
vi.mock("../../chat/Conversas", () => ({
  default: () => <div>CONVERSAS</div>,
}));
vi.mock("../../../components/AmigosBar", () => ({
  default: () => <div>BARRA</div>,
}));
const estadoTrilhas = vi.hoisted(() => ({ trilhas: [], carregando: false }));
vi.mock("../../../hooks/useTrilhas", () => ({
  useTrilhas: () => estadoTrilhas,
}));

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

beforeEach(() => {
  estadoTrilhas.trilhas = [];
  estadoTrilhas.carregando = false;
  montar();
});
afterEach(cleanup);

// ---------- o Feed saiu daqui ----------
// Morava como uma terceira aba social ("Feed", sem contagem — ver o
// histórico em contraste-acento.test.js); virou seção própria no nível
// da HomePage porque é a porta de entrada do app, não um cartão dentro
// do Social. TabsSocial e Social não sabem mais que ele existe.
describe("abas sociais depois que o Feed virou seção própria", () => {
  it("só existem Amigos e Trilha", () => {
    const { container } = render(<TabsSocial />);
    const abas = [...container.querySelectorAll(".tab-social")].map((b) => b.dataset.tab);
    expect(abas).toEqual(["amigos", "trilha"]);
  });

  it("não afirma zero trilhas antes da carga sob demanda", () => {
    estadoTrilhas.carregando = true;
    const { container } = render(<TabsSocial />);
    const trilha = container.querySelector('[data-tab="trilha"]');
    expect(trilha.querySelector(".count")).toBeNull();
  });

  // valor desconhecido continua caindo em Amigos, como sempre — inclusive
  // "feed", que agora é só mais um valor que o Social não reconhece
  it("um abaSocial desconhecido (inclusive 'feed') cai em Amigos", () => {
    for (const abaSocial of ["feed", "coisa-que-nao-existe"]) {
      montar({ abaSocial });
      const { container, unmount } = render(<Social />);
      expect(container.textContent).toContain("CONVERSAS");
      unmount();
    }
  });

  it("Trilha continua alcançável", () => {
    montar({ abaSocial: "trilha" });
    const { container } = render(<Social />);
    expect(container.textContent).toContain("TRILHA");
  });
});
