import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";

vi.mock("../../../services/feedService", () => ({
  paginaDoFeed: vi.fn(async () => []),
  publicarAtividades: vi.fn(async () => {}),
  repostsDaPagina: vi.fn(async () => ({})),
}));

import { useStore } from "../../../store/useStore";
import { PALETA_PERFIL } from "../../../lib/paletaPerfil";
import FeedCard from "../FeedCard";

// ---------- cada card é de UMA pessoa ----------
// O feed é a tela em que a personalização mais pode escorrer: dez cards
// empilhados, cada um de um autor, todos dentro do mesmo `<section>`.
// Uma cor aplicada um nível acima do certo pinta o vizinho — e ninguém
// repara, porque continua "parecendo colorido".

const AMEIXA = PALETA_PERFIL.find((c) => c.id === "ameixa");
const JADE = PALETA_PERFIL.find((c) => c.id === "jade");

const evento = (p = {}) => ({
  id: "e1",
  user_id: "ana",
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
    feed: [],
    feedFim: true,
    feedBuscando: false,
    amizades: [],
    seguindo: new Set(),
    nomes: {},
    ...p,
  });

const cabecalhos = (container) => [...container.querySelectorAll(".feed-post-head")];
const selos = (container) => [...container.querySelectorAll(".selo-titulo")];

afterEach(cleanup);

describe("dois autores seguidos, duas assinaturas", () => {
  const doisCards = () =>
    montar({
      feed: [
        evento({ id: "e1", user_id: "ana" }),
        evento({ id: "e2", user_id: "beto", obras: { id: "o2", name: "Vagabond", tipo: "manga" } }),
      ],
      nomes: {
        ana: { nome: "Ana", titulo: "Maratonista", cor: "ameixa" },
        beto: { nome: "Beto", titulo: "Colecionador", cor: "jade" },
      },
    });

  it("cada card mostra o título do seu autor", () => {
    doisCards();
    const { container } = render(<FeedCard />);
    expect(selos(container).map((s) => s.textContent)).toEqual(["Maratonista", "Colecionador"]);
  });

  it("cada card recebe a cor do seu autor, e só no cabeçalho dele", () => {
    doisCards();
    const { container } = render(<FeedCard />);
    const [deAna, deBeto] = cabecalhos(container);
    expect(deAna.style.getPropertyValue("--destaque-claro")).toBe(AMEIXA.claro);
    expect(deBeto.style.getPropertyValue("--destaque-claro")).toBe(JADE.claro);
  });

  // ---------- o teste que pega o erro de um nível ----------
  // Se a cor subisse para o `<article>`, para a lista ou para a
  // `<section>` do feed, os cards continuariam coloridos e o teste de
  // cima continuaria passando. Este olha para CIMA do cabeçalho.
  it("a cor não sobe para o card, para a lista nem para a tela", () => {
    doisCards();
    const { container } = render(<FeedCard />);
    const acimaDoCabecalho = [
      ...container.querySelectorAll(".feed-post, .feed, .feed-card"),
      document.documentElement,
      document.body,
    ];
    for (const el of acimaDoCabecalho) {
      expect(
        el.style.getPropertyValue("--destaque-claro"),
        `${el.className || el.tagName} recebeu a cor de alguém`
      ).toBe("");
      expect(el.classList.contains("tem-destaque")).toBe(false);
    }
  });
});

describe("sem título escolhido", () => {
  it("não sai selo nenhum — nem o padrão 'Leitor'", () => {
    montar({
      feed: [evento({ user_id: "ana" })],
      nomes: { ana: { nome: "Ana", titulo: null, cor: null } },
    });
    const { container } = render(<FeedCard />);
    expect(selos(container)).toHaveLength(0);
    expect(container.textContent).toContain("Ana");
  });

  it("sem cor escolhida, o cabeçalho não ganha a classe do destaque", () => {
    montar({
      feed: [evento({ user_id: "ana" })],
      nomes: { ana: { nome: "Ana", titulo: "Maratonista", cor: null } },
    });
    const { container } = render(<FeedCard />);
    expect(cabecalhos(container)[0].classList.contains("tem-destaque")).toBe(false);
    // o selo continua: título sem cor usa a cor normal do app
    expect(selos(container)).toHaveLength(1);
  });
});

describe("os seus próprios cards", () => {
  it("levam o seu título e a sua cor, como os dos outros", () => {
    montar({
      feed: [evento({ user_id: "eu" })],
      perfil: { avatar_url: null, titulo: "Lendário", cor_destaque: "jade" },
    });
    const { container } = render(<FeedCard />);
    expect(selos(container).map((s) => s.textContent)).toEqual(["Lendário"]);
    expect(cabecalhos(container)[0].style.getPropertyValue("--destaque-claro")).toBe(JADE.claro);
  });
});

// ---------- o app funciona ANTES da migração ----------
// `nomesDe` recua coluna por coluna no 42703, e o que chega é um mapa
// sem `titulo` e sem `cor`. Isso não é um caso de erro: é o estado de
// todo banco até alguém rodar o SQL, e o feed tem de abrir igual.
describe("banco sem a migração", () => {
  it("o feed abre normalmente, sem título e sem cor", () => {
    montar({
      feed: [evento({ user_id: "ana" })],
      nomes: { ana: { nome: "Ana", nick: "", avatarUrl: "", bio: "", estanteVisivel: null } },
    });
    const { container } = render(<FeedCard />);
    expect(container.textContent).toContain("Ana");
    expect(container.textContent).toContain("Berserk");
    expect(selos(container)).toHaveLength(0);
    expect(cabecalhos(container)[0].getAttribute("style")).toBeFalsy();
  });
});

// ---------- o leitor de tela ouve "Ana, Maratonista" ----------
// E não "Ana Maratonista" grudado, nem o selo anunciado como um pedaço
// solto. A vírgula escondida é o que faz a pausa.
describe("como isso é lido em voz alta", () => {
  it("o nome e o título saem juntos, com pausa entre eles", () => {
    montar({
      feed: [evento({ user_id: "ana" })],
      nomes: { ana: { nome: "Ana", titulo: "Maratonista", cor: "ameixa" } },
    });
    const { container } = render(<FeedCard />);
    expect(container.querySelector(".nome-com-selo").textContent).toBe("Ana, Maratonista");
  });

  it("o título completo fica acessível mesmo se a tela cortar", () => {
    montar({
      feed: [evento({ user_id: "ana" })],
      nomes: { ana: { nome: "Ana", titulo: "Rato de biblioteca", cor: null } },
    });
    const { container } = render(<FeedCard />);
    const selo = container.querySelector(".selo-titulo");
    expect(selo.textContent).toBe("Rato de biblioteca");
    expect(selo.getAttribute("title")).toBe("Rato de biblioteca");
  });
});
