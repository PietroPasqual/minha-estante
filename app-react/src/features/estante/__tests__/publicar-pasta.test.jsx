import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, act, fireEvent } from "@testing-library/react";

const copiarTexto = vi.hoisted(() => vi.fn(async () => true));

vi.mock("../../../lib/navegador", async (real) => ({
  ...(await real()),
  copiarTexto: (...a) => copiarTexto(...a),
}));

import { useStore } from "../../../store/useStore";
import PublicarPasta from "../PublicarPasta";
import { TAG_ARQUIVO } from "../../../lib/arquivo";

const obra = (id, serie, tags = []) => ({ id, name: "Obra " + id, serie, tags });
const DUAS = [obra("1", "Berserk"), obra("2", "Berserk")];
const alternarColecao = vi.fn();

const montar = (p = {}) =>
  useStore.setState({
    user: { id: "eu" },
    obras: DUAS,
    colecoes: [],
    colecaoOcupada: new Set(),
    toast: null,
    alternarColecao,
    carregarColecoes: vi.fn(),
    ...p,
  });

const desenhar = () => render(<PublicarPasta nome="Berserk" />);
const botao = (c) =>
  [...c.querySelectorAll("button")].find((b) => /publicar|publicada/i.test(b.textContent));

beforeEach(() => {
  vi.clearAllMocks();
  copiarTexto.mockImplementation(async () => true);
  montar();
});
afterEach(cleanup);

describe("o controle de publicar a coleção", () => {
  it("coleção privada oferece publicar, e sem link", () => {
    const { container } = desenhar();
    expect(botao(container).textContent).toMatch(/publicar/i);
    expect(container.querySelector(".share-input")).toBeNull();
  });

  it("coleção publicada mostra o link com o token", () => {
    montar({ colecoes: [{ nome: "Berserk", visibilidade: "link", share_id: "tok-1" }] });
    const { container } = desenhar();

    expect(botao(container).textContent).toMatch(/publicada/i);
    expect(container.querySelector(".share-input").value).toContain("?lista=tok-1");
  });

  // O token de uma privada não pode virar endereço na tela: alguém
  // copiaria e mandaria um link que o servidor recusa.
  it("privada com token guardado não mostra link", () => {
    montar({ colecoes: [{ nome: "Berserk", visibilidade: "privada", share_id: "tok-1" }] });
    const { container } = desenhar();
    expect(container.querySelector(".share-input")).toBeNull();
  });

  it("o clique manda o nome da coleção", () => {
    const { container } = desenhar();
    fireEvent.click(botao(container));
    expect(alternarColecao).toHaveBeenCalledWith("Berserk");
  });

  // Antes da resposta, dizer "Publicar" sobre algo já publicado é dizer
  // o contrário do que é verdade.
  it("enquanto não sabe, não desenha nada", () => {
    montar({ colecoes: null });
    const { container } = desenhar();
    expect(botao(container)).toBeUndefined();
  });

  it("gravando esta coleção, o botão trava", () => {
    montar({ colecaoOcupada: new Set(["Berserk"]) });
    const { container } = desenhar();
    expect(botao(container).disabled).toBe(true);
  });

  it("gravando OUTRA coleção, este botão continua livre", () => {
    montar({ colecaoOcupada: new Set(["Miura"]) });
    const { container } = desenhar();
    expect(botao(container).disabled).toBe(false);
  });

  // Na tela do Arquivo a "pasta" aberta é só de arquivadas, e lista
  // publicada não leva arquivada — não há o que oferecer.
  it("coleção só de arquivadas não oferece nada", () => {
    montar({ obras: [obra("1", "Berserk", [TAG_ARQUIVO]), obra("2", "Berserk", [TAG_ARQUIVO])] });
    const { container } = desenhar();
    expect(botao(container)).toBeUndefined();
  });

  // Mas se ela ESTÁ publicada, o controle tem de aparecer mesmo assim —
  // senão não há onde desligar.
  it("coleção publicada que encolheu ainda oferece despublicar", () => {
    montar({
      obras: [obra("1", "Berserk")],
      colecoes: [{ nome: "Berserk", visibilidade: "link", share_id: "tok-1" }],
    });
    const { container } = desenhar();
    expect(botao(container).textContent).toMatch(/publicada/i);
  });

  it("copiar o link avisa que copiou", async () => {
    montar({ colecoes: [{ nome: "Berserk", visibilidade: "link", share_id: "tok-1" }] });
    const { container } = desenhar();
    const copiar = [...container.querySelectorAll("button")].find((b) =>
      /copiar/i.test(b.textContent)
    );

    await act(async () => fireEvent.click(copiar));
    expect(copiarTexto.mock.calls[0][0]).toContain("?lista=tok-1");
    expect(useStore.getState().toast.msg).toMatch(/copiado/i);
  });

  it("copiar falhou: manda selecionar à mão", async () => {
    copiarTexto.mockImplementation(async () => false);
    montar({ colecoes: [{ nome: "Berserk", visibilidade: "link", share_id: "tok-1" }] });
    const { container } = desenhar();
    const copiar = [...container.querySelectorAll("button")].find((b) =>
      /copiar/i.test(b.textContent)
    );

    await act(async () => fireEvent.click(copiar));
    expect(useStore.getState().toast.msg).toMatch(/selecione e copie/i);
  });
});
