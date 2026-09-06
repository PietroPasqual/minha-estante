import { describe, it, expect, vi } from "vitest";
import { comandosDaPaleta, filtrarPaleta } from "./paleta";

const obra = (id, name) => ({ id, name });

const ESTANTE = [
  obra("1", "One Piece"),
  obra("2", "Bone Collector"),
  obra("3", "Berserk"),
  obra("4", "onepunch man"),
];

const cmds = (loja = {}) => comandosDaPaleta(loja);

describe("os comandos", () => {
  it("cada rótulo chama a ação da loja, e não outra", () => {
    const loja = {
      abrirForm: vi.fn(),
      abrirStats: vi.fn(),
      abrirRoleta: vi.fn(),
      setSecao: vi.fn(),
      irParaSocial: vi.fn(),
      abrirPerfil: vi.fn(),
      setView: vi.fn(),
    };
    const porId = Object.fromEntries(comandosDaPaleta(loja).map((c) => [c.id, c]));

    porId["nova"].executar();
    expect(loja.abrirForm).toHaveBeenCalled();

    porId["ir-social"].executar();
    expect(loja.irParaSocial).toHaveBeenCalledWith("amigos");

    // ---------- o que este caso guarda ----------
    // "Ver em grade" não pode virar `ciclarView`: de compacto o ciclo
    // cai na lista, e o comando teria feito o contrário do rótulo.
    porId["ver-grade"].executar();
    expect(loja.setView).toHaveBeenCalledWith("grade");
    porId["ver-compacto"].executar();
    expect(loja.setView).toHaveBeenCalledWith("compacto");
  });

  it("traduz o rótulo quando pedem", () => {
    const lista = comandosDaPaleta({}, (x) => (x === "Nova obra" ? "New title" : x));
    expect(lista.find((c) => c.id === "nova").rotulo).toBe("New title");
  });

  it("os ids não se repetem — eles viram a chave da lista", () => {
    const ids = cmds().map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("o que a lista mostra", () => {
  // A paleta abre para dizer o que dá para FAZER. Despejar a estante
  // inteira antes da primeira tecla faria do Enter uma roleta: o primeiro
  // item seria a obra mexida por último, e ela ganharia o atalho.
  it("sem nada digitado, só os comandos", () => {
    const itens = filtrarPaleta({ termo: "", obras: ESTANTE, comandos: cmds() });
    expect(itens.every((i) => i.tipo === "comando")).toBe(true);
    expect(itens).toHaveLength(cmds().length);
  });

  it("digitando, acha obra pelo nome e comando pelo rótulo", () => {
    const itens = filtrarPaleta({ termo: "sorte", obras: ESTANTE, comandos: cmds() });
    expect(itens.map((i) => i.rotulo)).toEqual(["Sortear uma obra"]);
  });

  it("não liga para maiúscula", () => {
    const itens = filtrarPaleta({ termo: "BERSERK", obras: ESTANTE, comandos: cmds() });
    expect(itens.map((i) => i.rotulo)).toContain("Berserk");
  });

  it("comando vem antes de obra, sempre", () => {
    // "ver" casa com três comandos; nenhuma obra do conjunto tem "ver"
    const itens = filtrarPaleta({ termo: "one", obras: ESTANTE, comandos: cmds() });
    const tipos = itens.map((i) => i.tipo);
    expect(tipos.indexOf("obra")).toBeGreaterThan(-1);
    expect(tipos.lastIndexOf("comando")).toBeLessThan(tipos.indexOf("obra"));
  });

  // ---------- o caso que a ordem existe para resolver ----------
  // Digitando "one", o Enter tem que abrir "One Piece" e não "Bone
  // Collector". Sem a preferência por começo, a ordem seria a da estante
  // — que se reordena sozinha a cada leitura marcada.
  it("quem COMEÇA com o que foi digitado vem antes de quem só contém", () => {
    const itens = filtrarPaleta({ termo: "one", obras: ESTANTE, comandos: [] });
    expect(itens.map((i) => i.rotulo)).toEqual(["One Piece", "onepunch man", "Bone Collector"]);
  });

  it("cada item tem chave única — a lista do React depende disso", () => {
    const itens = filtrarPaleta({ termo: "o", obras: ESTANTE, comandos: cmds() });
    const chaves = itens.map((i) => i.chave);
    expect(new Set(chaves).size).toBe(chaves.length);
  });

  it("o item de obra carrega a obra inteira, não só o nome", () => {
    const itens = filtrarPaleta({ termo: "berserk", obras: ESTANTE, comandos: [] });
    expect(itens[0].obra).toBe(ESTANTE[2]);
  });

  it("nada casando devolve lista vazia, e não a lista toda", () => {
    expect(filtrarPaleta({ termo: "zzzz", obras: ESTANTE, comandos: cmds() })).toEqual([]);
  });

  // Os nomes vêm do banco, e o banco tem obra sem nome (importação
  // antiga). Um `null` aqui derrubaria a paleta inteira no meio da digitação.
  it("aguenta obra sem nome e chamada sem argumento", () => {
    expect(() => filtrarPaleta()).not.toThrow();
    const sujo = [{ id: "9" }, null, obra("8", "Vagabond")];
    const itens = filtrarPaleta({ termo: "vaga", obras: sujo, comandos: [] });
    expect(itens.map((i) => i.rotulo)).toEqual(["Vagabond"]);
  });

  it("espaço em volta do que foi digitado não atrapalha", () => {
    const itens = filtrarPaleta({ termo: "  berserk ", obras: ESTANTE, comandos: [] });
    expect(itens).toHaveLength(1);
  });
});
