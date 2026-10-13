import { describe, it, expect, beforeEach, vi, afterEach } from "vitest";
import { render, cleanup, fireEvent, screen } from "@testing-library/react";

vi.mock("../../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async () => ({})),
  criarObra: vi.fn(async (o) => ({ ...o, id: "n" })),
  removerObra: vi.fn(async () => {}),
}));
vi.mock("../../services/statsService", () => ({
  registrarLeituraNoBanco: vi.fn(async () => ({})),
  leiturasPorSemana: vi.fn(async () => ({ inicios: [], valores: [] })),
  leiturasRecentes: vi.fn(async () => []),
  leiturasDaObra: vi.fn(async () => []),
  inicioSemana: (d) => d,
}));

import { useStore } from "../../store/useStore";
import Card from "../Card";
import Toolbar from "../../features/estante/Toolbar";

const obra = {
  id: "1",
  name: "A",
  chapter: 10,
  status: "lendo",
  favorite: false,
  tags: [],
  cover_url: null,
  link: "",
  rating: null,
  notes: null,
  last_chapter: 20,
  first_chapter: null,
  pub_status: "lancamento",
  tipo: "manga",
  temporada: null,
  serie: null,
  compartilhada_de: null,
  updated_at: "2026-01-04T12:00:00.000Z",
  created_at: "2026-01-01T12:00:00.000Z",
};

// O + do capítulo sumia no celular porque a linha do card tinha botões
// demais. Estes testes fixam quantos controles ficam ali.
describe("controles cabem no card", () => {
  beforeEach(() =>
    useStore.setState({
      obras: [obra],
      selecionadas: [],
      user: { id: "u1" },
      toast: null,
      novidades: {},
    })
  );
  afterEach(cleanup);

  it("os dois steppers e o número continuam visíveis", () => {
    const { container } = render(<Card obra={obra} confirmando={false} />);
    expect(container.querySelector('[aria-label="Aumentar capítulo"]')).toBeTruthy();
    expect(container.querySelector('[aria-label="Diminuir capítulo"]')).toBeTruthy();
    expect(container.querySelector(".cap-num")).toBeTruthy();
  });

  it("a linha de ferramentas tem no máximo 3 botões", () => {
    const { container } = render(<Card obra={obra} confirmando={false} />);
    expect(container.querySelectorAll(".card-tools .icon-btn").length).toBeLessThanOrEqual(3);
  });

  it("as ações extras existem, escondidas no menu ⋯", () => {
    const { container } = render(<Card obra={obra} confirmando={false} />);
    expect(container.querySelector(".card-menu")).toBeNull();
    fireEvent.click(container.querySelector('[aria-label^="Mais ações"]'));
    const menu = container.querySelector(".card-menu");
    expect(menu.textContent).toContain("Histórico");
    expect(menu.textContent).toContain("Recomendar");
    expect(menu.textContent).toContain("Arquivar");
  });
});

// A barra de ferramentas tinha 8 controles e virava três linhas no celular.
describe("barra de ferramentas enxuta", () => {
  beforeEach(() =>
    useStore.setState({
      obras: [obra],
      user: { id: "u1" },
      busca: "",
      filtroTipo: "",
      ordem: "recent",
      viewMode: "lista",
      pendentes: 0,
      conferindo: null,
      mostrarArquivadas: false,
      selecionadas: [],
      toast: null,
    })
  );
  afterEach(cleanup);

  it("mostra poucos botões diretos", () => {
    const { container } = render(<Toolbar />);
    expect(container.querySelectorAll(".subbar .stats-btn").length).toBeLessThanOrEqual(3);
  });

  it("o menu Mais guarda estatísticas, sorteio, seleção e arquivo", () => {
    const { container } = render(<Toolbar />);
    fireEvent.click(container.querySelector('[title="Mais opções"]'));
    const menu = container.querySelector(".menu-lista");
    expect(menu.textContent).toContain("Estatísticas");
    expect(menu.textContent).toContain("Sortear");
    expect(menu.textContent).toContain("Selecionar");
    expect(menu.textContent).toContain("arquivadas");
  });

  // Pastas saiu do "⋯ Mais": fica à vista, logo depois de Filtros.
  it("Pastas está à vista ao lado de Filtros, e não no menu", () => {
    useStore.setState({ pastasAberto: false });
    const { container } = render(<Toolbar />);
    const pastas = screen.getByRole("button", { name: "Pastas" });
    expect(container.querySelector("#filtros-estante").nextElementSibling).toBe(pastas);
    expect(pastas.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(pastas);
    expect(useStore.getState().pastasAberto).toBe(true);
    fireEvent.click(container.querySelector('[title="Mais opções"]'));
    expect(container.querySelector(".menu-lista").textContent).not.toContain("Pastas");
  });

  it("escolher uma opção fecha o menu", () => {
    const { container } = render(<Toolbar />);
    fireEvent.click(container.querySelector('[title="Mais opções"]'));
    fireEvent.click(
      [...container.querySelectorAll(".menu-lista button")].find((b) =>
        b.textContent.includes("Sortear")
      )
    );
    expect(container.querySelector(".menu-lista")).toBeNull();
  });

  it("a contagem ignora obras arquivadas", () => {
    useStore.setState({ obras: [obra, { ...obra, id: "2", tags: ["_arquivada"] }] });
    const { container } = render(<Toolbar />);
    expect(container.textContent).toContain("1 obras");
  });
});

// Os amigos só carregavam ao abrir a aba Social: até lá o app achava
// que você não tinha nenhum, e o botão Recomendar recusava.
describe("social carrega junto com o login", () => {
  beforeEach(() => {
    useStore.setState({
      user: { id: "u1" },
      amizades: [],
      nomes: {},
      grupos: [],
      toast: null,
      obras: [obra],
      recomendando: null,
    });
  });
  afterEach(cleanup);

  it("sem amigos carregados, recomendar avisa em vez de abrir vazio", () => {
    useStore.getState().recomendar(obra);
    expect(useStore.getState().recomendando).toBeNull();
    expect(useStore.getState().toast.msg).toContain("amigo");
  });

  it("com amigos carregados, recomendar abre a escolha", () => {
    useStore.setState({
      amizades: [{ id: "a1", de: "u1", para: "amigo", status: "aceita" }],
    });
    useStore.getState().recomendar(obra);
    expect(useStore.getState().recomendando).toBeTruthy();
  });
});
