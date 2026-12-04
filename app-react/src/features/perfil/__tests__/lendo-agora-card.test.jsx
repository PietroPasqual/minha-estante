import { describe, it, expect, afterEach } from "vitest";
import { render, cleanup, screen } from "@testing-library/react";
import LendoAgoraCard from "../LendoAgoraCard";
import { OCULTOS } from "../modulos";
import { TAG_ARQUIVO } from "../../../lib/arquivo";

// A capa tipográfica escreve o nome da obra (com `aria-hidden`), e o
// `getByText` também a encontra. O que se procura aqui é o nome no texto.
const semCapa = { ignore: ".capa-titulo, script, style" };

// ---------- o módulo "Lendo agora" ----------
// O mesmo componente desenha o perfil do dono e o de quem visita, e a
// única diferença é o `aoAbrir`: com ele a obra é um botão que abre o
// formulário, sem ele é um bloco de olhar.

const obra = (id, extra = {}) => ({
  id,
  name: id,
  status: "lendo",
  tipo: "manga",
  chapter: 1,
  tags: [],
  cover_url: null,
  updated_at: "2026-01-01T00:00:00Z",
  ...extra,
});

const montar = (props = {}) =>
  render(<LendoAgoraCard obras={[]} leituras={[]} escolhida={null} ordem={null} {...props} />);

afterEach(cleanup);

describe("o que o bloco mostra", () => {
  it("capa, nome, tipo e onde parou", () => {
    const o = obra("Berserk", {
      chapter: 12,
      last_chapter: 48,
      cover_url: "https://exemplo/berserk.jpg",
    });
    montar({ obras: [o] });

    expect(screen.getByRole("heading", { name: "Lendo agora" })).toBeTruthy();
    expect(screen.getByText("Berserk", semCapa)).toBeTruthy();
    expect(screen.getByText("Mangá/Manhwa")).toBeTruthy();
    expect(screen.getByText("Capítulo 12 de 48")).toBeTruthy();
    expect(screen.getByRole("img", { name: "Capa de Berserk" })).toBeTruthy();
  });

  // "Lendo" em cima de um anime seria o mesmo erro que o `statusLabel`
  // já conserta na estante.
  it("anime é 'Vendo agora', com temporada", () => {
    const o = obra("Frieren", { tipo: "anime", temporada: 2, chapter: 5, last_chapter: 12 });
    montar({ obras: [o] });
    expect(screen.getByRole("heading", { name: "Vendo agora" })).toBeTruthy();
    expect(screen.getByText("T2 · Episódio 5 de 12")).toBeTruthy();
  });

  it("livro conta em página", () => {
    montar({ obras: [obra("Duna", { tipo: "livro", chapter: 130, last_chapter: 320 })] });
    expect(screen.getByText("Página 130 de 320")).toBeTruthy();
  });

  it("a barra diz a posição por extenso a quem ouve", () => {
    montar({ obras: [obra("Berserk", { chapter: 12, last_chapter: 48 })] });
    const barra = screen.getByRole("progressbar");
    expect(barra.getAttribute("aria-valuenow")).toBe("25");
    expect(barra.getAttribute("aria-valuetext")).toBe("Capítulo 12 de 48");
  });

  // Sem `last_chapter` não há de quanto: uma barra cheia ou vazia ali
  // seria um número inventado.
  it("sem total, não há barra", () => {
    montar({ obras: [obra("Berserk", { chapter: 12 })] });
    expect(screen.queryByRole("progressbar")).toBe(null);
  });
});

describe("quando o bloco não existe", () => {
  it("estante sem nada em leitura", () => {
    montar({ obras: [obra("a", { status: "pausado" })] });
    expect(screen.queryByRole("heading", { name: /agora/ })).toBe(null);
  });

  it("estante vazia", () => {
    montar({ obras: [] });
    expect(screen.queryByRole("heading", { name: /agora/ })).toBe(null);
  });

  // `obras` é null enquanto a estante do outro não chegou.
  it("estante que ainda não chegou", () => {
    montar({ obras: null });
    expect(screen.queryByRole("heading", { name: /agora/ })).toBe(null);
  });

  // E a visibilidade vale ANTES de procurar a obra: quem desligou o
  // bloco desligou o bloco, e não "o bloco quando ele tiver conteúdo".
  it("quem desligou não vê, mesmo tendo obra", () => {
    montar({ obras: [obra("Berserk")], ordem: [OCULTOS, "lendo-agora"] });
    expect(screen.queryByRole("heading", { name: /agora/ })).toBe(null);
  });

  it("ordem sem a divisa continua mostrando", () => {
    montar({ obras: [obra("Berserk")], ordem: ["lendo-agora", "diario"] });
    expect(screen.getByRole("heading", { name: "Lendo agora" })).toBeTruthy();
  });
});

describe("a escolha manual", () => {
  it("vence a automática", () => {
    const a = obra("Vagabond", { updated_at: "2026-09-10T00:00:00Z" });
    const b = obra("Berserk", { updated_at: "2026-01-01T00:00:00Z" });
    montar({ obras: [a, b], escolhida: "Berserk" });
    expect(screen.getByText("Berserk", semCapa)).toBeTruthy();
    expect(screen.queryByText("Vagabond", semCapa)).toBe(null);
  });

  it("obra apagada cai na automática em vez de sumir", () => {
    montar({ obras: [obra("Vagabond")], escolhida: "sumiu" });
    expect(screen.getByText("Vagabond", semCapa)).toBeTruthy();
  });

  it("obra arquivada cai na automática", () => {
    const a = obra("Vagabond");
    const b = obra("Berserk", { tags: [TAG_ARQUIVO] });
    montar({ obras: [a, b], escolhida: "Berserk" });
    expect(screen.getByText("Vagabond", semCapa)).toBeTruthy();
  });
});

describe("dono e visitante", () => {
  it("com aoAbrir a obra é um botão que abre o formulário", () => {
    const abertas = [];
    montar({ obras: [obra("Berserk")], aoAbrir: (o) => abertas.push(o.id) });
    const botao = screen.getByRole("button", { name: /Berserk/ });
    botao.click();
    expect(abertas).toEqual(["Berserk"]);
  });

  // Botão desligado ainda entra na navegação por teclado e promete o
  // que não cumpre — por isso vira um elemento sem papel de botão.
  it("sem aoAbrir não há botão nenhum além do recolher", () => {
    montar({ obras: [obra("Berserk")] });
    expect(screen.queryByRole("button", { name: /Berserk/ })).toBe(null);
  });
});
