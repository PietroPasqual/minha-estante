import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { useStore } from "../../../store/useStore";
import ParaRetomar from "../ParaRetomar";

// ---------- a faixa "Para retomar" na tela ----------
// A regra de quem entra está em `lib/retomar.test.js`. Aqui fica o que é
// da tela: em que aba ela aparece, quando o recorte da pessoa a esconde,
// e que o +1 é o mesmo `mudarCap` do card (meta, teto, fim da obra).
const dia = (n) => new Date(Date.UTC(2026, 11, n)).toISOString();
const obras = [1, 2, 3, 4, 5, 6].map((n) => ({
  id: "o" + n,
  name: "Obra " + n,
  tipo: "manga",
  status: "lendo",
  chapter: n * 10,
  last_chapter: 100,
  tags: [],
  updated_at: dia(n),
}));

const mudarCap = vi.fn();
const estado = (extra = {}) =>
  useStore.setState({
    obras,
    novidades: {},
    aba: "lendo",
    busca: "",
    filtroTipo: "",
    tagsAtivas: [],
    notaMin: 0,
    mostrarArquivadas: false,
    pastaAberta: null,
    carregando: false,
    selecionadas: [],
    mudarCap,
    ...extra,
  });

beforeEach(() => {
  cleanup();
  mudarCap.mockClear();
  estado();
});

const nomes = () => [...document.querySelectorAll(".retomar-nome")].map((n) => n.textContent);

describe("a faixa Para retomar", () => {
  it("na aba Lendo mostra as quatro mexidas por último", () => {
    render(<ParaRetomar />);
    expect(screen.getByRole("heading", { name: "Para retomar" })).toBeTruthy();
    expect(nomes()).toEqual(["Obra 6", "Obra 5", "Obra 4", "Obra 3"]);
  });

  it("em Todos só aparece quando saiu capítulo novo, e a novidade vem primeiro", () => {
    estado({ aba: "todos" });
    const { rerender } = render(<ParaRetomar />);
    expect(document.querySelector(".retomar")).toBeNull();

    estado({ aba: "todos", novidades: { o1: 3 } });
    rerender(<ParaRetomar />);
    expect(nomes()[0]).toBe("Obra 1");
    expect(screen.getByText("3 novos")).toBeTruthy();
  });

  it.each([
    ["busca", { busca: "obra" }],
    ["tag", { tagsAtivas: ["drama"] }],
    ["arquivo", { mostrarArquivadas: true }],
    ["pasta aberta", { pastaAberta: "Série" }],
    ["seleção", { selecionadas: ["o1"] }],
  ])("some com %s ativa", (_, extra) => {
    estado(extra);
    render(<ParaRetomar />);
    expect(document.querySelector(".retomar")).toBeNull();
  });

  it("o +1 passa pelo mesmo mudarCap do card", () => {
    render(<ParaRetomar />);
    fireEvent.click(screen.getByRole("button", { name: "Mais um capítulo em Obra 6" }));
    expect(mudarCap).toHaveBeenCalledWith("o6", 1);
  });

  it("marcar não troca a obra de lugar embaixo do dedo", () => {
    const { rerender } = render(<ParaRetomar />);
    // a Obra 3 é mexida agora: pela regra ela iria para a frente
    estado({
      obras: obras.map((o) => (o.id === "o3" ? { ...o, chapter: 31, updated_at: dia(30) } : o)),
    });
    rerender(<ParaRetomar />);
    expect(nomes()).toEqual(["Obra 6", "Obra 5", "Obra 4", "Obra 3"]);
  });
});
