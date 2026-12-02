import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent } from "@testing-library/react";

vi.mock("../../../services/authService", () => ({
  login: vi.fn(async () => ({})),
  cadastrar: vi.fn(async () => ({})),
  logout: vi.fn(async () => {}),
  recuperarSenha: vi.fn(async () => {}),
  pegarSessao: vi.fn(async () => null),
}));
vi.mock("../../../lib/supabase", () => ({ sb: { auth: {} } }));

import Apresentacao from "../Apresentacao";
import {
  BORDAO,
  TAGLINE,
  LEGENDA_EXEMPLO,
  TITULO_DESTAQUES,
  IMPORTACAO,
} from "../../../lib/apresentacao";

afterEach(cleanup);

const montar = () =>
  render(<Apresentacao aoEntrar={() => {}} aoExperimentar={() => {}} aoAjuda={() => {}} />);

// Os títulos que a tecnologia assistiva vê: a subárvore inerte (os cards
// de exemplo) não conta — mesmo filtro do teclado-na-entrada.test.jsx.
const titulos = (container) =>
  [...container.querySelectorAll("h1, h2, h3, h4, h5, h6")]
    .filter((h) => !h.closest("[inert]"))
    .map((h) => ({ nivel: Number(h.tagName[1]), texto: h.textContent.trim() }));

// ---------- a ordem da recepção ----------
// Bordão como título principal, a tagline explicando embaixo, as portas,
// a amostra com legenda, os destaques com um título de grupo, e o
// fechamento que repete o bordão e a porta principal.
describe("a ordem da recepção", () => {
  it("os títulos vão h1 → h2 (bordão) → h3 (grupo) → h4 (destaques)", () => {
    const { container } = montar();
    const lista = titulos(container);
    expect(lista[0]).toEqual({ nivel: 1, texto: "Estanty" });
    expect(lista[1]).toEqual({ nivel: 2, texto: BORDAO });
    expect(lista[2]).toEqual({ nivel: 3, texto: TITULO_DESTAQUES });
    expect(lista.slice(3).every((t) => t.nivel === 4)).toBe(true);
    expect(lista.slice(3)).toHaveLength(6);
  });

  // O `h2` lê a frase inteira, acentuada e em caixa normal: o acento
  // vermelho é um `span` dentro dele, e a caixa alta é do CSS.
  it("o texto do h2 é exatamente o BORDAO, e não uma versão em maiúsculas", () => {
    const { container } = montar();
    const h2 = container.querySelector("h2");
    expect(h2.textContent).toBe(BORDAO);
    expect(h2.className).toContain("apresenta-bordao");
    expect(h2.querySelector(".apresenta-bordao-acento").textContent).toBe("não.");
  });

  it("a tagline vem logo abaixo do bordão, seguida pelas ações", () => {
    const { container } = montar();
    const h2 = container.querySelector("h2");
    expect(h2.nextElementSibling.textContent).toBe(TAGLINE);
    expect(h2.nextElementSibling.nextElementSibling.querySelector("button").textContent).toBe(
      "Criar conta"
    );
  });

  it("existem dois Criar conta (hero e fechamento) e um Já tenho conta", () => {
    montar();
    expect(screen.getAllByRole("button", { name: "Criar conta" })).toHaveLength(2);
    expect(screen.getAllByRole("button", { name: "Já tenho conta" })).toHaveLength(1);
  });

  // A legenda é lida; os cards abaixo dela, não.
  it("a legenda dos cards fica fora do bloco inerte", () => {
    const { container } = montar();
    const legenda = screen.getByText(LEGENDA_EXEMPLO);
    expect(legenda.closest("[inert]")).toBeNull();
    expect(container.querySelector(".apresenta-cards").hasAttribute("inert")).toBe(true);
  });

  // Os cards decorativos continuam fora do teclado; a demonstração e a
  // ajuda são portas funcionais para quem ainda não tem conta.
  it("as paradas do Tab seguem a ordem dos caminhos públicos", () => {
    const { container } = montar();
    const paradas = [...container.querySelectorAll("button, a[href], input")]
      .filter((e) => !e.closest("[inert]"))
      .map((e) => e.textContent.trim());
    expect(paradas).toEqual([
      "Entrar",
      "Criar conta",
      "Experimentar uma estante",
      "Já tenho conta",
      "Criar conta",
      "Ajuda",
      "Contato",
      "Sobre seus dados",
    ]);
  });
});

describe("os ajustes rápidos da recepção", () => {
  it("o cabeçalho tem Entrar e ele abre o login", () => {
    const aoEntrar = vi.fn();
    const { container } = render(<Apresentacao aoEntrar={aoEntrar} aoExperimentar={() => {}} />);
    const entrar = container.querySelector(".masthead .apresenta-entrar");
    expect(entrar.textContent).toBe("Entrar");
    fireEvent.click(entrar);
    expect(aoEntrar).toHaveBeenCalledWith("login");
  });

  it("a importação do AniList e do MyAnimeList aparece no topo, junto das portas", () => {
    const { container } = montar();
    const importa = container.querySelector(".apresenta-hero .apresenta-importa");
    expect(importa.textContent).toContain(IMPORTACAO.titulo);
    expect(importa.textContent).toContain(IMPORTACAO.desc);
  });

  it("os cards de exemplo têm capa ilustrada, e não o quadrinho vazio", () => {
    const { container } = montar();
    const capas = container.querySelectorAll(".apresenta-cards img");
    expect(capas).toHaveLength(2);
    for (const capa of capas) expect(capa.getAttribute("src")).toBeTruthy();
  });
});
