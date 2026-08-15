import { describe, it, expect, vi, beforeEach } from "vitest";

// A etiqueta é constante de módulo (lê `import.meta.env` uma vez), então
// cada cenário precisa de um módulo novo — o mesmo caminho do teste do
// cartão de apoio.
const comTag = async (tag) => {
  vi.resetModules();
  vi.stubEnv("VITE_AMAZON_TAG", tag);
  return import("./afiliado");
};

beforeEach(() => vi.unstubAllEnvs());

// ---------- o link só existe quando faz sentido ----------
// Sem etiqueta configurada não há link nenhum: é o estado de quem clonar
// o repositório, e mandar gente para a Amazon sem a etiqueta seria dar
// tráfego de graça.
describe("sem etiqueta configurada", () => {
  it("não devolve link", async () => {
    const { linkDeCompra } = await comTag("");
    expect(linkDeCompra({ name: "Berserk" })).toBeNull();
  });
});

describe("com etiqueta", () => {
  it("monta a busca com o nome da obra e a etiqueta", async () => {
    const { linkDeCompra } = await comTag("estanty-20");
    const url = new URL(linkDeCompra({ name: "Berserk" }));
    expect(url.host).toBe("www.amazon.com.br");
    expect(url.searchParams.get("k")).toBe("Berserk");
    expect(url.searchParams.get("tag")).toBe("estanty-20");
  });

  // Sem a restrição a livros, "Berserk" cai numa busca que mistura
  // camiseta, action figure e o mangá.
  it("restringe a busca a livros", async () => {
    const { linkDeCompra } = await comTag("estanty-20");
    const url = new URL(linkDeCompra({ name: "Berserk" }));
    expect(url.searchParams.get("i")).toBe("stripbooks");
  });

  // Nome com espaço, acento ou `&` precisa sair codificado, senão o `&`
  // vira separador de parâmetro e a busca chega picada.
  it("codifica nome que quebraria a URL", async () => {
    const { linkDeCompra } = await comTag("estanty-20");
    const url = new URL(linkDeCompra({ name: "Fullmetal & Alquimista: irmãos" }));
    expect(url.searchParams.get("k")).toBe("Fullmetal & Alquimista: irmãos");
    expect(url.searchParams.get("tag")).toBe("estanty-20");
  });

  it("obra sem nome não vira link", async () => {
    const { linkDeCompra } = await comTag("estanty-20");
    expect(linkDeCompra({ name: "   " })).toBeNull();
    expect(linkDeCompra({})).toBeNull();
    expect(linkDeCompra(null)).toBeNull();
  });
});

// ---------- só onde comprar faz sentido ----------
// Mangá e livro têm volume à venda. Mandar alguém "comprar" um episódio
// que ela assina numa plataforma é botão que atrapalha.
describe("o tipo da obra decide", () => {
  it("mangá e livro têm link", async () => {
    const { linkDeCompra } = await comTag("estanty-20");
    expect(linkDeCompra({ name: "Berserk", tipo: "manga" })).toBeTruthy();
    expect(linkDeCompra({ name: "Duna", tipo: "livro" })).toBeTruthy();
  });

  it("anime, série, dorama e filme não têm", async () => {
    const { linkDeCompra } = await comTag("estanty-20");
    for (const tipo of ["anime", "serie", "dorama", "filme"])
      expect(linkDeCompra({ name: "X", tipo }), tipo).toBeNull();
  });

  // O resto do app trata obra sem tipo como mangá (ver `tipoDe`). Aqui
  // tem de ser igual, senão o botão sumiria de obras que a estante
  // mostra como mangá.
  it("obra sem tipo conta como mangá, igual ao resto do app", async () => {
    const { linkDeCompra } = await comTag("estanty-20");
    expect(linkDeCompra({ name: "Berserk" })).toBeTruthy();
  });

  it("tipo que não existe mais também cai em mangá", async () => {
    const { linkDeCompra } = await comTag("estanty-20");
    expect(linkDeCompra({ name: "Berserk", tipo: "quadrinho-antigo" })).toBeTruthy();
  });
});
