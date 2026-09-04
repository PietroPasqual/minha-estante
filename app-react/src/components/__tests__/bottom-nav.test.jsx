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

// ---------- ícones sem nome nenhum à vista ----------
// O texto visível saiu quando o Feed entrou e a barra virou quatro
// botões — cabiam mal lado a lado. O Feed saiu depois (ver uiSlice.js) e
// o texto continuou escondido; com "Em alta" a barra voltou a ter
// quatro, e é por isso que ele não volta. O nome de cada um segue no DOM
// (classe `sr-only`, não `display:none`) para quem usa leitor de tela.
describe("BottomNav", () => {
  it("mostra Estante, Social, Em alta e Perfil nessa ordem", () => {
    const { container } = render(<BottomNav />);
    const nav = [...container.querySelectorAll(".bnav-item")].map((b) => b.dataset.nav);
    expect(nav).toEqual(["lib", "social", "alta", "perfil"]);
  });

  it("o rótulo de cada botão está no DOM, mas escondido visualmente", () => {
    const { container } = render(<BottomNav />);
    const textos = [...container.querySelectorAll(".bnav-txt")];
    expect(textos.map((t) => t.textContent)).toEqual(["Estante", "Social", "Em alta", "Perfil"]);
    for (const t of textos) expect(t.classList.contains("sr-only")).toBe(true);
  });

  // "Em alta" é sobre o app inteiro, e as abas do social são sobre os
  // SEUS amigos. Ela esteve lá por um dia e saiu por isso.
  it("tocar em Em alta abre a seção própria, e não o social", () => {
    montar({ secao: "lib" });
    const { container } = render(<BottomNav />);
    fireEvent.click(container.querySelector('[data-nav="alta"]'));
    expect(useStore.getState().secao).toBe("alta");
  });

  it("tocar em Social muda a seção", () => {
    montar({ secao: "lib" });
    const { container } = render(<BottomNav />);
    fireEvent.click(container.querySelector('[data-nav="social"]'));
    expect(useStore.getState().secao).toBe("social");
  });

  it("marca a seção atual como ativa, e só ela", () => {
    montar({ secao: "social" });
    const { container } = render(<BottomNav />);
    expect(container.querySelector('[data-nav="social"]').classList.contains("ativo")).toBe(true);
    expect(container.querySelector('[data-nav="lib"]').classList.contains("ativo")).toBe(false);
  });

  it("em inglês, os rótulos escondidos traduzem também", () => {
    montar({ idioma: "en" });
    const { container } = render(<BottomNav />);
    const textos = [...container.querySelectorAll(".bnav-txt")];
    expect(textos.map((t) => t.textContent)).toEqual(["Shelf", "Social", "Trending", "Profile"]);
  });

  // ---------- o Feed não tem porta ----------
  // Tirar o botão é o que desliga o Feed no celular: a seção continua
  // existindo na loja, e voltar a escrever `setSecao("feed")` aqui a
  // religa sem mais nada. Este teste é para isso não acontecer por
  // descuido — quem religar de propósito muda o teste junto e assume a
  // escolha (ver o porquê da saída em uiSlice.js).
  it("nenhum botão leva ao Feed", () => {
    const { container } = render(<BottomNav />);
    expect(container.querySelector('[data-nav="feed"]')).toBeNull();

    for (const b of container.querySelectorAll(".bnav-item")) {
      fireEvent.click(b);
      expect(useStore.getState().secao).not.toBe("feed");
    }
  });
});
