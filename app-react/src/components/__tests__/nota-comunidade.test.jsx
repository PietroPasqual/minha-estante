import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, act } from "@testing-library/react";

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

const obra = (p = {}) => ({
  id: "1",
  name: "Berserk",
  chapter: 10,
  status: "lendo",
  favorite: false,
  tags: [],
  cover_url: null,
  link: "",
  rating: null,
  notes: null,
  last_chapter: null,
  first_chapter: null,
  pub_status: "lancamento",
  tipo: "manga",
  temporada: null,
  serie: null,
  compartilhada_de: null,
  midia_id: "cat-1",
  updated_at: "2026-01-04T12:00:00.000Z",
  created_at: "2026-01-01T12:00:00.000Z",
  ...p,
});

const selo = () => document.querySelector(".badge.comunidade");

beforeEach(() => {
  useStore.setState({
    obras: [obra()],
    selecionadas: [],
    user: { id: "u1" },
    toast: null,
    notasComunidade: {},
  });
});
afterEach(cleanup);

describe("o selo da nota da comunidade no card", () => {
  it("aparece quando o banco respondeu por aquela mídia", () => {
    useStore.setState({ notasComunidade: { "cat-1": { media: 7.4, n: 12 } } });
    render(<Card obra={obra()} />);
    expect(selo().textContent).toBe("★ 7.4 · 12");
  });

  it("sem resposta para aquela mídia, não existe", () => {
    useStore.setState({ notasComunidade: { outra: { media: 9, n: 5 } } });
    render(<Card obra={obra()} />);
    expect(selo()).toBe(null);
  });

  // ---------- obra cadastrada à mão não procura no mapa ----------
  // Ela não tem vínculo com o catálogo, e um índice em JavaScript
  // converte a chave para TEXTO: sem a porta, `mapa[undefined]` procura
  // pela chave `"undefined"` e `mapa[null]` pela chave `"null"`.
  //
  // Os DOIS casos e as DUAS chaves envenenadas de propósito. A primeira
  // versão deste teste usava `midia_id: null` com a chave `"undefined"`
  // no mapa — que não se encontram nem sem a porta. Ele passava com e
  // sem a proteção, e só apareceu ao apagar a proteção e ver o teste
  // continuar verde.
  it.each([
    ["null", null],
    ["undefined", undefined],
  ])("obra com midia_id %s não procura no mapa", (rotulo, valor) => {
    useStore.setState({
      notasComunidade: { null: { media: 9, n: 5 }, undefined: { media: 9, n: 5 } },
    });
    render(<Card obra={obra({ midia_id: valor })} />);
    expect(selo()).toBe(null);
  });

  // ---------- os dois ★ do card ----------
  // Um é a SUA nota, o outro é a dos outros, e eles ficam lado a lado.
  // A diferença visual é o contorno (`.badge.comunidade` no CSS); para
  // quem não vê a tela, é o `aria-label` que separa os dois.
  it("convive com a sua nota, e diz qual é qual", () => {
    useStore.setState({ notasComunidade: { "cat-1": { media: 7.4, n: 12 } } });
    render(<Card obra={obra({ rating: 8 })} />);

    const chips = [...document.querySelectorAll(".badge")].map((b) => b.textContent);
    expect(chips).toContain("★ 8/10");
    expect(chips).toContain("★ 7.4 · 12");
    expect(selo().getAttribute("aria-label")).toMatch(/usuários do Estanty/);
  });

  // O selo chega DEPOIS da estante: as obras vêm do cache na hora, e a
  // média vem de uma ida ao banco em `requestIdleCallback`. O card é
  // memoizado por referência de obra — se ele lesse a nota por prop, a
  // chegada tardia não redesenharia nada e o selo nunca apareceria.
  it("aparece quando a resposta chega depois do card já estar na tela", () => {
    render(<Card obra={obra()} />);
    expect(selo()).toBe(null);

    act(() => {
      useStore.setState({ notasComunidade: { "cat-1": { media: 9, n: 4 } } });
    });
    expect(selo().textContent).toBe("★ 9 · 4");
  });
});
