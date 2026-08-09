import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, act } from "@testing-library/react";

vi.mock("../../services/estanteService", () => ({
  listarObras: vi.fn(async () => []),
  atualizarObra: vi.fn(async () => ({})),
  criarObra: vi.fn(async (o) => o),
  removerObra: vi.fn(async () => {}),
}));

import { useStore } from "../../store/useStore";
import Tabs from "../Tabs";

const obra = (id, status, favorite = false) => ({
  id,
  name: "Obra " + id,
  chapter: 1,
  status,
  favorite,
  tags: [],
  updated_at: "2026-01-01T12:00:00.000Z",
});

const ACERVO = [
  obra("1", "lendo"),
  obra("2", "lendo", true),
  obra("3", "comecar"),
  obra("4", "em_pausa"),
  obra("5", "finalizado"),
];

const idsVisiveis = () => [...document.querySelectorAll(".tab")].map((t) => t.dataset.tab);

beforeEach(() => {
  localStorage.clear();
  useStore.setState({
    obras: ACERVO,
    user: { id: "u1" },
    secao: "lib",
    aba: "todos",
    mostrarArquivadas: false,
    viewMode: "lista",
  });
});
afterEach(cleanup);

// ---------- as colunas do quadro SÃO os status ----------
// Ter as abas de status ali é oferecer o mesmo controle duas vezes — e a
// versão de cima estraga a de baixo: escolher "Em pausa" deixa três das
// quatro colunas vazias, e o quadro deixa de ser quadro.
describe("as abas de status somem no Quadro", () => {
  it("nos outros modos, as seis abas aparecem", () => {
    render(<Tabs />);
    expect(idsVisiveis()).toEqual([
      "todos",
      "lendo",
      "comecar",
      "em_pausa",
      "finalizado",
      "favoritos",
    ]);
  });

  // `Todos` e `★ Favoritos` ficam: favorito não é status, e filtrar o
  // quadro por ele continua fazendo sentido.
  it("no quadro, sobram só as que não são status", () => {
    useStore.setState({ viewMode: "kanban" });
    render(<Tabs />);
    expect(idsVisiveis()).toEqual(["todos", "favoritos"]);
  });

  it("e as contagens que sobram continuam certas", () => {
    useStore.setState({ viewMode: "kanban" });
    render(<Tabs />);
    const conta = (id) => document.querySelector(`.tab[data-tab="${id}"] .count`).textContent;
    expect(conta("todos")).toBe("5");
    expect(conta("favoritos")).toBe("1");
  });
});

// ---------- o filtro precisa sair JUNTO com o controle ----------
// Um filtro ativo sem controle visível na tela é pior que um controle
// redundante: a pessoa vê o quadro quase vazio e não tem como descobrir
// por quê, nem como desfazer.
describe("entrar no Quadro larga o filtro de status", () => {
  const irAte = (destino) => {
    // `ciclarView` anda um passo por vez: lista -> grade -> compacto -> quadro
    for (let i = 0; i < 5 && useStore.getState().viewMode !== destino; i++) {
      act(() => useStore.getState().ciclarView());
    }
    return useStore.getState().viewMode;
  };

  it("aba de status vira 'todos' ao chegar no quadro", () => {
    useStore.setState({ aba: "em_pausa" });
    expect(irAte("kanban")).toBe("kanban");
    expect(useStore.getState().aba).toBe("todos");
  });

  // Favoritos NÃO é status: ela sobrevive, porque o controle dela
  // continua na tela e continua fazendo sentido no quadro.
  it("'favoritos' sobrevive à entrada no quadro", () => {
    useStore.setState({ aba: "favoritos" });
    irAte("kanban");
    expect(useStore.getState().aba).toBe("favoritos");
  });

  it("'todos' segue sendo 'todos'", () => {
    useStore.setState({ aba: "todos" });
    irAte("kanban");
    expect(useStore.getState().aba).toBe("todos");
  });

  // Sair do quadro não devolve a aba antiga, e isso é de propósito:
  // adivinhar o que a pessoa queria de volta é pior que deixá-la escolher
  // de novo, com as seis abas de novo à vista.
  it("passar pelos outros modos não mexe na aba", () => {
    useStore.setState({ aba: "lendo", viewMode: "lista" });
    act(() => useStore.getState().ciclarView()); // grade
    expect(useStore.getState().aba).toBe("lendo");
    act(() => useStore.getState().ciclarView()); // compacto
    expect(useStore.getState().aba).toBe("lendo");
  });

  // A aba fica guardada no localStorage. Se o quadro largar o filtro só
  // na memória, reabrir o app traria a aba de status de volta — com o
  // quadro aberto e sem controle para desfazer.
  it("o que ficou guardado também é atualizado", () => {
    useStore.setState({ aba: "finalizado" });
    irAte("kanban");
    expect(localStorage.getItem("estante:tab")).toBe("todos");
  });
});
