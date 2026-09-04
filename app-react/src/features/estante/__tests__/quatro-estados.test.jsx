import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { useStore } from "../../../store/useStore";
import Estante from "../Estante";

const obra = (p = {}) => ({
  id: "1",
  name: "Berserk",
  status: "lendo",
  chapter: 1,
  tags: [],
  tipo: "manga",
  updated_at: "2026-01-01",
  ...p,
});

const montar = (p = {}) =>
  useStore.setState({
    user: { id: "eu" },
    obras: [],
    aba: "todos",
    busca: "",
    filtroTipo: "",
    tagsAtivas: [],
    notaMin: 0,
    viewMode: "lista",
    carregando: false,
    pastaAberta: null,
    mostrarArquivadas: false,
    selecionadas: [],
    novidades: {},
    confirmarId: null,
    formAberto: null,
    ...p,
  });

beforeEach(() => montar());
afterEach(cleanup);

// ---------- os quatro estados da estante ----------
// Carregando, vazio, vazio-por-filtro e a estante nunca usada. O que
// estes testes guardam não é o texto: é que cada um deles OFERECE UMA
// SAÍDA, e que a saída é a que desfaz o que levou até ali.
//
// Antes, os textos mandavam "tocar em +" — e no PC o `+` não existe (ele
// é o FAB do celular). O vazio dava uma instrução impossível de seguir
// na metade das telas.
describe("carregando", () => {
  it("o esqueleto tem a altura do que vai chegar", () => {
    // Ele era 128px em qualquer modo, e o card da lista mede ~200: três
    // esqueletos davam lugar a três cards e empurravam tudo abaixo 216px
    // de uma vez, no momento em que a pessoa já começou a ler.
    montar({ carregando: true, viewMode: "lista" });
    const { container, unmount } = render(<Estante />);
    expect(container.querySelector(".skel").style.height).toBe("200px");
    unmount();

    montar({ carregando: true, viewMode: "grade" });
    const grade = render(<Estante />);
    expect(grade.container.querySelector(".skel").style.height).toBe("319px");
    expect(
      grade.container.querySelector(".grade"),
      "o esqueleto da grade precisa da caixa da grade, senão a largura também salta"
    ).toBeTruthy();
  });

  it("ele não é lido em voz alta", () => {
    montar({ carregando: true });
    const { container } = render(<Estante />);
    expect(container.firstChild.getAttribute("aria-hidden")).toBe("true");
  });
});

describe("vazio", () => {
  it("a estante nunca usada recebe o convite, e ele tem botão", () => {
    render(<Estante />);
    expect(screen.getByText("Sua estante começa aqui")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Adicionar a primeira obra" }));
    expect(useStore.getState().formAberto).toBeTruthy();
  });

  // Uma aba vazia não é a primeira tela do produto: é um estado
  // passageiro. O cartão editorial custa 240px de altura, e 240px por
  // causa de uma aba sem obras é desproporção.
  it("uma aba vazia recebe o vazio curto, com a voz do app", () => {
    montar({ obras: [obra({ status: "lendo" })], aba: "favoritos" });
    const { container } = render(<Estante />);
    expect(container.querySelector(".card-editorial")).toBeNull();
    expect(container.querySelector(".vazio")).toBeTruthy();
    expect(
      container.querySelector(".vazio-enfeite").getAttribute("aria-hidden"),
      "o leitor de tela soletrando `(☆ω☆)` é ruído"
    ).toBe("true");
  });

  it("com filtro ligado, a saída é limpar o filtro", () => {
    montar({ obras: [obra()], filtroTipo: "filme" });
    render(<Estante />);
    fireEvent.click(screen.getByRole("button", { name: "Limpar os filtros" }));
    expect(useStore.getState().filtroTipo).toBe("");
  });

  it("com a busca ligada, também", () => {
    montar({ obras: [obra()], busca: "não existe" });
    render(<Estante />);
    expect(screen.getByRole("button", { name: "Limpar os filtros" })).toBeTruthy();
  });

  it("no arquivo vazio, a saída é voltar à estante", () => {
    montar({ obras: [obra()], mostrarArquivadas: true });
    render(<Estante />);
    fireEvent.click(screen.getByRole("button", { name: "Voltar à estante" }));
    expect(useStore.getState().mostrarArquivadas).toBe(false);
  });

  // O texto de cada aba continua sendo o de sempre — eles já diziam o
  // próximo passo com verbo ("Salve aqui os títulos…", "Toque na ★…").
  // O que faltava era o controle.
  it("a voz de cada aba continua a de antes", () => {
    montar({ obras: [obra({ status: "lendo" })], aba: "comecar" });
    const { container } = render(<Estante />);
    expect(container.textContent).toContain("Sua fila está vazia");
  });
});
