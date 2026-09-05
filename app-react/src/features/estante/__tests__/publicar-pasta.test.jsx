import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, act, fireEvent } from "@testing-library/react";

// O componente chama `compartilhar`, não `copiarTexto` — a folha do
// sistema quando existir, e o copiar de sempre onde não existir. Dublar
// `copiarTexto` aqui não alcançaria nada: `compartilhar` mora no mesmo
// módulo e chama a versão INTERNA dele, não a exportada que o mock
// substitui.
const compartilhar = vi.hoisted(() => vi.fn(async () => "copiado"));

vi.mock("../../../lib/navegador", async (real) => ({
  ...(await real()),
  compartilhar: (...a) => compartilhar(...a),
}));

import { useStore } from "../../../store/useStore";
import PublicarPasta from "../PublicarPasta";
import { TAG_ARQUIVO } from "../../../lib/arquivo";

const obra = (id, serie, tags = []) => ({ id, name: "Obra " + id, serie, tags });
const DUAS = [obra("1", "Berserk"), obra("2", "Berserk")];
const definirColecao = vi.fn();

const montar = (p = {}) =>
  useStore.setState({
    user: { id: "eu" },
    obras: DUAS,
    colecoes: [],
    colecaoOcupada: new Set(),
    toast: null,
    definirColecao,
    carregarColecoes: vi.fn(),
    ...p,
  });

const desenhar = () => render(<PublicarPasta nome="Berserk" />);

// Três chips exclusivos, e não um interruptor: `chip` acha um pelo
// rótulo, `marcado` diz qual está valendo. Os rótulos vivem em
// lib/colecoes.js — é de lá que vêm estes textos.
const chip = (c, rotulo) =>
  [...c.querySelectorAll(".chips button")].find((b) => b.textContent === rotulo);
const marcado = (c) =>
  (
    [...c.querySelectorAll(".chips button")].find(
      (b) => b.getAttribute("aria-pressed") === "true"
    ) || {}
  ).textContent;
const temControle = (c) => c.querySelectorAll(".chips button").length > 0;

beforeEach(() => {
  vi.clearAllMocks();
  compartilhar.mockImplementation(async () => "copiado");
  montar();
});
afterEach(cleanup);

describe("o controle de publicar a coleção", () => {
  it("coleção privada começa marcada em Privada, e sem link", () => {
    const { container } = desenhar();
    expect(marcado(container)).toBe("Privada");
    expect(container.querySelector(".share-input")).toBeNull();
  });

  it("coleção no link mostra o link com o token", () => {
    montar({ colecoes: [{ nome: "Berserk", visibilidade: "link", share_id: "tok-1" }] });
    const { container } = desenhar();

    expect(marcado(container)).toBe("Só quem tem o link");
    expect(container.querySelector(".share-input").value).toContain("?lista=tok-1");
  });

  // ---------- as duas portas não se confundem na tela ----------
  // A `colecao_publica` no banco exige `visibilidade = 'link'`: mostrar
  // o endereço de uma lista que está no PERFIL seria desenhar um link
  // que o servidor recusa, e alguém o mandaria assim mesmo.
  it("lista no perfil NÃO mostra link, mesmo com token guardado", () => {
    montar({ colecoes: [{ nome: "Berserk", visibilidade: "perfil", share_id: "tok-1" }] });
    const { container } = desenhar();

    expect(marcado(container)).toBe("No meu perfil");
    expect(container.querySelector(".share-input")).toBeNull();
  });

  it("os três estados são oferecidos sempre", () => {
    const { container } = desenhar();
    for (const r of ["Privada", "Só quem tem o link", "No meu perfil"]) {
      expect(chip(container, r)).toBeTruthy();
    }
  });

  // O token de uma privada não pode virar endereço na tela: alguém
  // copiaria e mandaria um link que o servidor recusa.
  it("privada com token guardado não mostra link", () => {
    montar({ colecoes: [{ nome: "Berserk", visibilidade: "privada", share_id: "tok-1" }] });
    const { container } = desenhar();
    expect(container.querySelector(".share-input")).toBeNull();
  });

  it("o clique manda o nome E o estado escolhido", () => {
    const { container } = desenhar();
    fireEvent.click(chip(container, "No meu perfil"));
    expect(definirColecao).toHaveBeenCalledWith("Berserk", "perfil");

    fireEvent.click(chip(container, "Só quem tem o link"));
    expect(definirColecao).toHaveBeenCalledWith("Berserk", "link");
  });

  // Antes da resposta, dizer "Publicar" sobre algo já publicado é dizer
  // o contrário do que é verdade.
  it("enquanto não sabe, não desenha nada", () => {
    montar({ colecoes: null });
    const { container } = desenhar();
    expect(temControle(container)).toBe(false);
  });

  it("gravando esta coleção, os chips travam", () => {
    montar({ colecaoOcupada: new Set(["Berserk"]) });
    const { container } = desenhar();
    expect(chip(container, "No meu perfil").disabled).toBe(true);
  });

  it("gravando OUTRA coleção, estes chips continuam livres", () => {
    montar({ colecaoOcupada: new Set(["Miura"]) });
    const { container } = desenhar();
    expect(chip(container, "No meu perfil").disabled).toBe(false);
  });

  // Na tela do Arquivo a "pasta" aberta é só de arquivadas, e lista
  // publicada não leva arquivada — não há o que oferecer.
  it("coleção só de arquivadas não oferece nada", () => {
    montar({ obras: [obra("1", "Berserk", [TAG_ARQUIVO]), obra("2", "Berserk", [TAG_ARQUIVO])] });
    const { container } = desenhar();
    expect(temControle(container)).toBe(false);
  });

  // Mas se ela ESTÁ publicada, o controle tem de aparecer mesmo assim —
  // senão não há onde desligar.
  it("coleção publicada que encolheu ainda oferece o controle", () => {
    montar({
      obras: [obra("1", "Berserk")],
      colecoes: [{ nome: "Berserk", visibilidade: "link", share_id: "tok-1" }],
    });
    const { container } = desenhar();
    expect(marcado(container)).toBe("Só quem tem o link");
    expect(chip(container, "Privada")).toBeTruthy();
  });

  it("copiar o link avisa que copiou", async () => {
    montar({ colecoes: [{ nome: "Berserk", visibilidade: "link", share_id: "tok-1" }] });
    const { container } = desenhar();
    const copiar = [...container.querySelectorAll("button")].find((b) =>
      /copiar/i.test(b.textContent)
    );

    await act(async () => fireEvent.click(copiar));
    expect(compartilhar.mock.calls[0][0].url).toContain("?lista=tok-1");
    expect(useStore.getState().toast.msg).toMatch(/copiado/i);
  });

  // ---------- quem compartilhou pela folha não precisa de aviso ----------
  // Ela já viu o app de destino abrir. Um "link copiado!" ali seria
  // mentira — nada foi para a área de transferência.
  it("compartilhar pela folha do sistema não mostra toast", async () => {
    compartilhar.mockImplementation(async () => "compartilhado");
    montar({ colecoes: [{ nome: "Berserk", visibilidade: "link", share_id: "tok-1" }] });
    const { container } = desenhar();
    const copiar = [...container.querySelectorAll("button")].find((b) =>
      /copiar/i.test(b.textContent)
    );

    await act(async () => fireEvent.click(copiar));
    expect(useStore.getState().toast).toBeNull();
  });

  // ---------- e quem cancelou, menos ainda ----------
  // Cancelar é uma decisão. Copiar depois disso é fazer o que a pessoa
  // acabou de recusar, e anunciar seria discordar dela.
  it("cancelar a folha não mostra toast nenhum", async () => {
    compartilhar.mockImplementation(async () => "cancelado");
    montar({ colecoes: [{ nome: "Berserk", visibilidade: "link", share_id: "tok-1" }] });
    const { container } = desenhar();
    const copiar = [...container.querySelectorAll("button")].find((b) =>
      /copiar/i.test(b.textContent)
    );

    await act(async () => fireEvent.click(copiar));
    expect(useStore.getState().toast).toBeNull();
  });

  it("copiar falhou: manda selecionar à mão", async () => {
    compartilhar.mockImplementation(async () => "falhou");
    montar({ colecoes: [{ nome: "Berserk", visibilidade: "link", share_id: "tok-1" }] });
    const { container } = desenhar();
    const copiar = [...container.querySelectorAll("button")].find((b) =>
      /copiar/i.test(b.textContent)
    );

    await act(async () => fireEvent.click(copiar));
    expect(useStore.getState().toast.msg).toMatch(/selecione e copie/i);
  });
});
