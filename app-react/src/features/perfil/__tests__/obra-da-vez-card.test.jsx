import { describe, it, expect, afterEach } from "vitest";
import { render, cleanup, screen } from "@testing-library/react";
import ObraDaVezCard from "../ObraDaVezCard";
import { OCULTOS } from "../modulos";
import { TAG_ARQUIVO } from "../../../lib/arquivo";

// ---------- A obra da vez ----------
// A única vitrine sem regra automática, e por isso a única com estado
// vazio — mas só para o dono. Quem visita não abre o perfil de outra
// pessoa para ler que ela não escolheu nada.

const obra = (id, extra = {}) => ({
  id,
  name: id,
  tipo: "manga",
  tags: [],
  cover_url: null,
  rating: null,
  resenha: null,
  resenha_spoiler: false,
  ...extra,
});

const montar = (props = {}) =>
  render(<ObraDaVezCard obras={[]} escolhida={null} ordem={null} {...props} />);

afterEach(cleanup);

describe("com uma obra escolhida", () => {
  it("capa grande, nome, tipo e nota", () => {
    const o = obra("Berserk", { rating: 9, cover_url: "https://x/b.jpg" });
    montar({ obras: [o], escolhida: "Berserk" });

    expect(screen.getByRole("heading", { name: "Obra da vez" })).toBeTruthy();
    expect(screen.getByText("Berserk")).toBeTruthy();
    expect(screen.getByText("Mangá/Manhwa")).toBeTruthy();
    expect(screen.getByText(/★ 9/)).toBeTruthy();
    expect(screen.getByRole("img", { name: "Capa de Berserk" })).toBeTruthy();
  });

  it("sem nota não inventa estrela", () => {
    montar({ obras: [obra("Berserk")], escolhida: "Berserk" });
    expect(screen.queryByText(/★/)).toBe(null);
  });
});

describe("o trecho da resenha", () => {
  const comResenha = obra("Berserk", { resenha: "O melhor mangá que já li, e não é perto." });

  // A `estante_do_perfil` não devolve `resenha` — há prova disso no
  // próprio SQL. Então o trecho é do dono olhando a PRÓPRIA resenha.
  it("aparece para o dono", () => {
    montar({ obras: [comResenha], escolhida: "Berserk", aoAbrir: () => {} });
    expect(screen.getByText(/O melhor mangá que já li/)).toBeTruthy();
  });

  it("não aparece para quem visita", () => {
    montar({ obras: [comResenha], escolhida: "Berserk" });
    expect(screen.queryByText(/O melhor mangá que já li/)).toBe(null);
  });

  // Para o dono o borrão seria teatro (ele escreveu). O que ele precisa
  // saber é que a marca está lá.
  it("marcada como spoiler, o dono vê o aviso e não um borrão", () => {
    const o = obra("Berserk", { resenha: "O final é chocante.", resenha_spoiler: true });
    const { container } = montar({ obras: [o], escolhida: "Berserk", aoAbrir: () => {} });
    expect(screen.getByText(/Marcada como spoiler/)).toBeTruthy();
    expect(screen.getByText(/O final é chocante/)).toBeTruthy();
    expect(container.querySelector(".spoiler-blur")).toBe(null);
  });

  it("sem a marca não há aviso", () => {
    montar({ obras: [comResenha], escolhida: "Berserk", aoAbrir: () => {} });
    expect(screen.queryByText(/Marcada como spoiler/)).toBe(null);
  });
});

describe("quando não há obra", () => {
  it("o dono recebe o convite", () => {
    montar({ obras: [obra("Berserk")], aoAbrir: () => {} });
    expect(screen.getByText(/Escolha uma obra para ficar em destaque/)).toBeTruthy();
  });

  it("quem visita não vê bloco nenhum", () => {
    montar({ obras: [obra("Berserk")] });
    expect(screen.queryByRole("heading", { name: "Obra da vez" })).toBe(null);
  });

  // A FK `on delete set null` zera a coluna, mas a tela pode estar com a
  // lista velha na mão.
  it("obra apagada vira o estado vazio, e não um bloco quebrado", () => {
    montar({ obras: [obra("Berserk")], escolhida: "sumiu", aoAbrir: () => {} });
    expect(screen.getByText(/Escolha uma obra para ficar em destaque/)).toBeTruthy();
  });

  // Arquivar não apaga: a FK não ajuda, e mostrar seria o app afirmando
  // o contrário do que a pessoa fez.
  it("obra arquivada também", () => {
    const o = obra("Berserk", { tags: [TAG_ARQUIVO] });
    montar({ obras: [o], escolhida: "Berserk", aoAbrir: () => {} });
    expect(screen.getByText(/Escolha uma obra para ficar em destaque/)).toBeTruthy();
  });

  it("desligado não mostra nem o convite", () => {
    montar({ obras: [], ordem: [OCULTOS, "obra-da-vez"], aoAbrir: () => {} });
    expect(screen.queryByRole("heading", { name: "Obra da vez" })).toBe(null);
  });
});

describe("dono e visitante", () => {
  it("a capa do dono abre o formulário", () => {
    const abertas = [];
    montar({
      obras: [obra("Berserk")],
      escolhida: "Berserk",
      aoAbrir: (o) => abertas.push(o.id),
    });
    screen.getByRole("button", { name: /Berserk/ }).click();
    expect(abertas).toEqual(["Berserk"]);
  });

  it("para quem visita não há botão", () => {
    montar({ obras: [obra("Berserk")], escolhida: "Berserk" });
    expect(screen.queryByRole("button", { name: /Berserk/ })).toBe(null);
  });
});
