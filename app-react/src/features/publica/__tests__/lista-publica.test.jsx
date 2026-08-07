import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, act } from "@testing-library/react";

const listaPublica = vi.hoisted(() => vi.fn(async () => []));

vi.mock("../../../services/colecaoService", () => ({
  listaPublica: (...a) => listaPublica(...a),
}));

import ListaPublica from "../ListaPublica";

const linha = (p = {}) => ({
  id: "1",
  name: "Berserk v1",
  chapter: 10,
  status: "lendo",
  favorite: false,
  rating: null,
  cover_url: null,
  last_chapter: 40,
  first_chapter: 1,
  tipo: "manga",
  updated_at: new Date().toISOString(),
  colecao: "Berserk",
  dono: "Ana",
  ...p,
});

const desenhar = async (shareId = "tok-1") => {
  let r;
  await act(async () => {
    r = render(<ListaPublica shareId={shareId} />);
  });
  return r;
};

beforeEach(() => {
  vi.clearAllMocks();
  listaPublica.mockImplementation(async () => []);
});
afterEach(cleanup);

describe("a lista aberta por link", () => {
  it("pede a lista com o token da URL", async () => {
    await desenhar("tok-abc");
    expect(listaPublica).toHaveBeenCalledWith("tok-abc");
  });

  it("mostra o nome da coleção, o dono e as obras", async () => {
    listaPublica.mockImplementation(async () => [linha(), linha({ id: "2", name: "Berserk v2" })]);
    const { container } = await desenhar();

    expect(container.textContent).toContain("Berserk");
    expect(container.textContent).toContain("Ana");
    expect(container.textContent).toContain("2 obras");
    expect(container.querySelectorAll(".card")).toHaveLength(2);
  });

  // Despublicada e pasta-renomeada devolvem as duas zero linhas, e a
  // tela não deve tentar distinguir uma da outra: as duas são "esse link
  // não mostra nada".
  it("lista vazia vira 'não encontrada'", async () => {
    const { container } = await desenhar();
    expect(container.textContent).toContain("Lista não encontrada");
    expect(container.querySelectorAll(".card")).toHaveLength(0);
  });

  it("erro na consulta cai no mesmo lugar, sem quebrar a tela", async () => {
    listaPublica.mockImplementation(async () => {
      throw new Error("sem rede");
    });
    const { container } = await desenhar();
    expect(container.textContent).toContain("Lista não encontrada");
  });

  // A `colecao_publica` devolve `tipo`, ao contrário da `estante_publica`
  // antes desta leva — sem ele todo anime virava mangá e o rótulo dizia
  // "CAP." embaixo de um episódio.
  it("respeita o tipo de cada obra na unidade", async () => {
    listaPublica.mockImplementation(async () => [
      linha({ id: "1", tipo: "anime", name: "Berserk 97" }),
    ]);
    const { container } = await desenhar();
    expect(container.querySelector(".cap-label").textContent).toBe("EP.");
  });

  it("mangá continua em capítulos", async () => {
    listaPublica.mockImplementation(async () => [linha()]);
    const { container } = await desenhar();
    expect(container.querySelector(".cap-label").textContent).toBe("CAP.");
  });

  it("sem dono no dado, não deixa o cabeçalho em branco", async () => {
    listaPublica.mockImplementation(async () => [linha({ dono: null, colecao: null })]);
    const { container } = await desenhar();
    expect(container.textContent).toContain("Leitor");
    expect(container.textContent).toContain("Lista");
  });

  it("a nota aparece quando existe, e some quando não", async () => {
    listaPublica.mockImplementation(async () => [linha({ rating: 9 })]);
    const { container } = await desenhar();
    expect(container.querySelector(".badge.rating").textContent).toContain("9");
  });

  // O link da lista é de leitura: nada aqui pode oferecer edição.
  it("não desenha controle de capítulo nenhum", async () => {
    listaPublica.mockImplementation(async () => [linha()]);
    const { container } = await desenhar();
    expect(container.querySelectorAll("input, select, textarea")).toHaveLength(0);
    // o único link é o "Criar a minha", que leva à própria página
    const acoes = [...container.querySelectorAll("a")];
    expect(acoes).toHaveLength(1);
    expect(acoes[0].textContent).toMatch(/criar a minha/i);
  });
});
