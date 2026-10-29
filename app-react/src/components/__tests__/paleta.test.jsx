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

const abrir = async (obras = [obra("Berserk"), obra("Arcane", "a1", "serie")]) => {
  useStore.setState({ obras, abrirForm, abrirStats, abrirRoleta, setView, setSecao, abrirPerfil });
  render(<PaletaComandos onClose={onClose} />);
  await screen.findByRole("combobox", { name: "Buscar obra ou comando" });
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
  it("com o campo vazio, mostra comandos e nenhuma obra", async () => {
    await abrir();
    expect(screen.getByText("Nova obra")).toBeTruthy();
    expect(screen.getByText("Sortear o que ler")).toBeTruthy();
    expect(screen.queryByText("Berserk")).toBeNull();
  });

  it("o campo já vem focado: dá para digitar sem clicar", async () => {
    await abrir();
    expect(document.activeElement).toBe(campo());
  });
});

describe("digitar acha", () => {
  it("obra por pedaço do nome", async () => {
    await abrir();
    digitar("serk");
    expect(screen.getByText("Berserk")).toBeTruthy();
    expect(screen.queryByText("Nova obra")).toBeNull();
  });

  it("comando por pedaço do rótulo", async () => {
    await abrir();
    digitar("sorte");
    expect(screen.getByText("Sortear o que ler")).toBeTruthy();
  });

  // Só a obra ganha etiqueta, e ela é o TIPO: é o que ajuda a escolher
  // entre duas obras de nome parecido. Comando não tem etiqueta — a
  // ausência já diz o que ele é, e escrever "comando" em todas era a
  // mesma palavra nove vezes na tela de campo vazio.
  it("a obra mostra o tipo; o comando não mostra etiqueta", async () => {
    await abrir();
    digitar("arcane");
    expect(screen.getByText("Série/TV")).toBeTruthy();

    digitar("sortear");
    expect(document.querySelector(".paleta-tag")).toBeNull();
  });

  it("nada que bate diz isso, em vez de lista vazia muda", async () => {
    await abrir();
    digitar("zzzzz");
    expect(screen.getByText(/Nada com esse nome/i)).toBeTruthy();
  });
});

describe("o teclado", () => {
  it("as setas andam e dão a volta", async () => {
    await abrir();
    expect(escolhido()).toBe("Nova obra");
    tecla("ArrowDown");
    expect(escolhido()).toBe("Estatísticas");
    tecla("ArrowUp");
    expect(escolhido()).toBe("Nova obra");
    // para cima na primeira linha vai para a última
    tecla("ArrowUp");
    expect(escolhido()).toBe("Ir para o perfil");
  });

  it("Enter executa o comando escolhido e fecha", async () => {
    await abrir();
    tecla("ArrowDown");
    tecla("Enter");
    expect(abrirStats).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });

  it("Enter numa obra abre a ficha dela", async () => {
    await abrir();
    digitar("berserk");
    tecla("Enter");
    expect(abrirForm).toHaveBeenCalledWith(expect.objectContaining({ name: "Berserk" }));
    expect(onClose).toHaveBeenCalled();
  });

  // A lista encolhe a cada tecla. Sem prender o índice ao tamanho novo,
  // o Enter dispararia o item de uma lista que não está mais na tela.
  it("o índice não sobra da lista anterior", async () => {
    await abrir();
    tecla("ArrowDown");
    tecla("ArrowDown");
    tecla("ArrowDown"); // 4º comando
    digitar("berserk"); // agora só há UM item
    expect(escolhido()).toBe("Berserk");
    tecla("Enter");
    expect(abrirForm).toHaveBeenCalledWith(expect.objectContaining({ name: "Berserk" }));
  });

  it("Enter com a lista vazia não faz nada", async () => {
    await abrir();
    digitar("zzzzz");
    tecla("Enter");
    expect(abrirForm).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe("o mouse e o teclado apontam para o mesmo item", () => {
  // Dois destaques ao mesmo tempo — um sob o mouse, outro sob as setas —
  // é o defeito clássico deste componente.
  it("passar o mouse move a escolha", async () => {
    await abrir();
    fireEvent.mouseEnter(screen.getByText("Sortear o que ler").closest("button"));
    expect(escolhido()).toBe("Sortear o que ler");
    expect(document.querySelectorAll(".paleta-item.on")).toHaveLength(1);
  });

  it("clicar executa", async () => {
    await abrir();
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

  it("desenha no máximo o teto de OBRAS", async () => {
    await abrir(Array.from({ length: 5000 }, (_, i) => obra(`Obra ${i}`, `id-${i}`)));
    digitar("obra");
    expect(obrasDesenhadas()).toHaveLength(8);
    // "Nova obra" casa com o termo e vem junto — é comando, e comando não
    // é capado. O que importa é que 5.000 não viram 5.000 linhas.
    expect(desenhadas().length).toBeLessThan(12);
  });
});

// ---------- a obra achada, com a ação final ali mesmo ----------
// Achar a obra no ⌘K e cair no formulário de quinze campos era um desvio
// para quem só queria avançar um capítulo ou voltar a ler.
describe("as ações da obra escolhida", () => {
  const mudarCap = vi.fn();
  const iniciarSessaoLeitura = vi.fn();
  const comLink = {
    id: "b1",
    name: "Berserk",
    tipo: "manga",
    chapter: 10,
    link: "https://x.test/b",
  };

  beforeEach(() => {
    mudarCap.mockClear();
    iniciarSessaoLeitura.mockClear();
  });

  const abrirComObra = async (o = comLink) => {
    await abrir([o]);
    useStore.setState({ mudarCap, iniciarSessaoLeitura });
    digitar("bers");
  };

  it("⌘/Ctrl + Enter avança um capítulo sem abrir o formulário", async () => {
    await abrirComObra();
    fireEvent.keyDown(campo(), { key: "Enter", ctrlKey: true });
    expect(mudarCap).toHaveBeenCalledWith("b1", 1);
    expect(abrirForm).not.toHaveBeenCalled();
  });

  it("Alt + Enter abre o link de leitura", async () => {
    const abrirJanela = vi.spyOn(window, "open").mockImplementation(() => null);
    await abrirComObra();
    fireEvent.keyDown(campo(), { key: "Enter", altKey: true });
    expect(abrirJanela).toHaveBeenCalledWith("https://x.test/b", "_blank", "noopener,noreferrer");
    abrirJanela.mockRestore();
  });

  it("o botão Modo Foco começa a sessão da obra", async () => {
    await abrirComObra();
    fireEvent.click(screen.getByRole("button", { name: "Modo Foco" }));
    expect(iniciarSessaoLeitura).toHaveBeenCalledWith(expect.objectContaining({ id: "b1" }));
  });

  it("Enter sozinho continua abrindo a obra", async () => {
    await abrirComObra();
    tecla("Enter");
    expect(abrirForm).toHaveBeenCalledWith(expect.objectContaining({ id: "b1" }));
  });

  it("obra sem link não oferece “Ler ↗”, e finalizada não oferece +1", async () => {
    await abrirComObra({ ...comLink, link: "", status: "finalizado" });
    expect(screen.queryByRole("button", { name: /Ler ↗/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /\+1/ })).toBeNull();
  });
});
