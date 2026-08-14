import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { useStore } from "../../store/useStore";
import PaletaComandos from "../PaletaComandos";

const obra = (name, id = name, tipo = "manga") => ({ id, name, tipo });

const onClose = vi.fn();
const abrirForm = vi.fn();
const abrirStats = vi.fn();
const abrirRoleta = vi.fn();
const setView = vi.fn();
const setSecao = vi.fn();
const abrirPerfil = vi.fn();

const abrir = (obras = [obra("Berserk"), obra("Arcane", "a1", "serie")]) => {
  useStore.setState({ obras, abrirForm, abrirStats, abrirRoleta, setView, setSecao, abrirPerfil });
  render(<PaletaComandos onClose={onClose} />);
};

const campo = () => screen.getByLabelText(/Buscar obra ou comando/i);
const digitar = (v) => fireEvent.change(campo(), { target: { value: v } });
const tecla = (key) => fireEvent.keyDown(campo(), { key });
const escolhido = () => document.querySelector(".paleta-item.on .paleta-rotulo")?.textContent;

beforeEach(() => {
  cleanup();
  for (const m of [onClose, abrirForm, abrirStats, abrirRoleta, setView, setSecao, abrirPerfil])
    m.mockClear();
});

describe("a paleta abre sabendo o que sabe fazer", () => {
  // Abrir e ver oito obras quaisquer ensina menos do que ver os comandos:
  // é a única chance de alguém descobrir "Sortear" sem ir ao menu "⋯".
  it("com o campo vazio, mostra comandos e nenhuma obra", () => {
    abrir();
    expect(screen.getByText("Nova obra")).toBeTruthy();
    expect(screen.getByText("Sortear o que ler")).toBeTruthy();
    expect(screen.queryByText("Berserk")).toBeNull();
  });

  it("o campo já vem focado: dá para digitar sem clicar", () => {
    abrir();
    expect(document.activeElement).toBe(campo());
  });
});

describe("digitar acha", () => {
  it("obra por pedaço do nome", () => {
    abrir();
    digitar("serk");
    expect(screen.getByText("Berserk")).toBeTruthy();
    expect(screen.queryByText("Nova obra")).toBeNull();
  });

  it("comando por pedaço do rótulo", () => {
    abrir();
    digitar("sorte");
    expect(screen.getByText("Sortear o que ler")).toBeTruthy();
  });

  // Só a obra ganha etiqueta, e ela é o TIPO: é o que ajuda a escolher
  // entre duas obras de nome parecido. Comando não tem etiqueta — a
  // ausência já diz o que ele é, e escrever "comando" em todas era a
  // mesma palavra nove vezes na tela de campo vazio.
  it("a obra mostra o tipo; o comando não mostra etiqueta", () => {
    abrir();
    digitar("arcane");
    expect(screen.getByText("Série/TV")).toBeTruthy();

    digitar("sortear");
    expect(document.querySelector(".paleta-tag")).toBeNull();
  });

  it("nada que bate diz isso, em vez de lista vazia muda", () => {
    abrir();
    digitar("zzzzz");
    expect(screen.getByText(/Nada com esse nome/i)).toBeTruthy();
  });
});

describe("o teclado", () => {
  it("as setas andam e dão a volta", () => {
    abrir();
    expect(escolhido()).toBe("Nova obra");
    tecla("ArrowDown");
    expect(escolhido()).toBe("Estatísticas");
    tecla("ArrowUp");
    expect(escolhido()).toBe("Nova obra");
    // para cima na primeira linha vai para a última
    tecla("ArrowUp");
    expect(escolhido()).toBe("Ir para o perfil");
  });

  it("Enter executa o comando escolhido e fecha", () => {
    abrir();
    tecla("ArrowDown");
    tecla("Enter");
    expect(abrirStats).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });

  it("Enter numa obra abre a ficha dela", () => {
    abrir();
    digitar("berserk");
    tecla("Enter");
    expect(abrirForm).toHaveBeenCalledWith(expect.objectContaining({ name: "Berserk" }));
    expect(onClose).toHaveBeenCalled();
  });

  // A lista encolhe a cada tecla. Sem prender o índice ao tamanho novo,
  // o Enter dispararia o item de uma lista que não está mais na tela.
  it("o índice não sobra da lista anterior", () => {
    abrir();
    tecla("ArrowDown");
    tecla("ArrowDown");
    tecla("ArrowDown"); // 4º comando
    digitar("berserk"); // agora só há UM item
    expect(escolhido()).toBe("Berserk");
    tecla("Enter");
    expect(abrirForm).toHaveBeenCalledWith(expect.objectContaining({ name: "Berserk" }));
  });

  it("Enter com a lista vazia não faz nada", () => {
    abrir();
    digitar("zzzzz");
    tecla("Enter");
    expect(abrirForm).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe("o mouse e o teclado apontam para o mesmo item", () => {
  // Dois destaques ao mesmo tempo — um sob o mouse, outro sob as setas —
  // é o defeito clássico deste componente.
  it("passar o mouse move a escolha", () => {
    abrir();
    fireEvent.mouseEnter(screen.getByText("Sortear o que ler").closest("button"));
    expect(escolhido()).toBe("Sortear o que ler");
    expect(document.querySelectorAll(".paleta-item.on")).toHaveLength(1);
  });

  it("clicar executa", () => {
    abrir();
    fireEvent.click(screen.getByText("Ver em grade").closest("button"));
    expect(setView).toHaveBeenCalledWith("grade");
    expect(onClose).toHaveBeenCalled();
  });
});

// Uma estante grande não pode virar uma segunda estante dentro do modal:
// desenhar 5.000 linhas a cada tecla é o que trava, e o teto é o conserto.
describe("estante grande", () => {
  const desenhadas = () => [...document.querySelectorAll(".paleta-item")];
  // obra é a linha que tem etiqueta de tipo; comando não tem nenhuma
  const obrasDesenhadas = () => desenhadas().filter((li) => li.querySelector(".paleta-tag"));

  it("desenha no máximo o teto de OBRAS", () => {
    abrir(Array.from({ length: 5000 }, (_, i) => obra(`Obra ${i}`, `id-${i}`)));
    digitar("obra");
    expect(obrasDesenhadas()).toHaveLength(8);
    // "Nova obra" casa com o termo e vem junto — é comando, e comando não
    // é capado. O que importa é que 5.000 não viram 5.000 linhas.
    expect(desenhadas().length).toBeLessThan(12);
  });
});
