import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { render, cleanup, fireEvent } from "@testing-library/react";

import { useStore } from "../../store/useStore";
import BottomNav from "../BottomNav";

const montar = (p = {}) =>
  useStore.setState({
    user: { id: "eu" },
    secao: "lib",
    amizades: [],
    naoLidas: [],
    // fixo em português — o jsdom dos testes fala "en-US", e o padrão
    // real do idioma vem do navegador (ver idiomaDoNavegador).
    idioma: "pt",
    ...p,
  });

beforeEach(() => montar());
afterEach(cleanup);

// ---------- quarto ícone, sem nome nenhum à vista ----------
// O Feed entrou como primeiro botão quando virou seção própria (ver
// uiSlice.js), e os quatro perderam o texto visível na mesma mudança —
// cabiam mal lado a lado. O nome de cada um continua existindo no DOM
// (classe `sr-only`, não `display:none`) para quem usa leitor de tela.
describe("BottomNav com o Feed", () => {
  it("mostra Feed, Estante, Social e Perfil nessa ordem", () => {
    const { container } = render(<BottomNav />);
    const nav = [...container.querySelectorAll(".bnav-item")].map((b) => b.dataset.nav);
    expect(nav).toEqual(["feed", "lib", "social", "perfil"]);
  });

  it("o rótulo de cada botão está no DOM, mas escondido visualmente", () => {
    const { container } = render(<BottomNav />);
    const textos = [...container.querySelectorAll(".bnav-txt")];
    expect(textos.map((t) => t.textContent)).toEqual(["Feed", "Estante", "Social", "Perfil"]);
    for (const t of textos) expect(t.classList.contains("sr-only")).toBe(true);
  });

  it("tocar em Feed muda a seção", () => {
    const { container } = render(<BottomNav />);
    fireEvent.click(container.querySelector('[data-nav="feed"]'));
    expect(useStore.getState().secao).toBe("feed");
  });

  it("marca Feed como ativo quando é a seção atual", () => {
    montar({ secao: "feed" });
    const { container } = render(<BottomNav />);
    expect(container.querySelector('[data-nav="feed"]').classList.contains("ativo")).toBe(true);
    expect(container.querySelector('[data-nav="lib"]').classList.contains("ativo")).toBe(false);
  });

  it("em inglês, os rótulos escondidos traduzem também", () => {
    montar({ idioma: "en" });
    const { container } = render(<BottomNav />);
    const textos = [...container.querySelectorAll(".bnav-txt")];
    expect(textos.map((t) => t.textContent)).toEqual(["Feed", "Shelf", "Social", "Profile"]);
  });
});
