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

// ---------- o volume sai do MAPA, nunca de uma conta ----------
// Uma série de 40 volumes abre a busca no volume 1, e quem está no
// capítulo 205 tem de procurar. Com o mapa preenchido o app sabe onde a
// pessoa parou.
//
// Sem mapa fica só o nome, e isso é decisão, não falta: o lib/volumes.js
// registra por que a divisão foi rejeitada — "volume não tem tamanho
// fixo (…) dividir acerta na média e erra em todos". Um palpite manda a
// pessoa comprar o volume errado com cara de certeza.
describe("o volume no termo de busca", () => {
  const MAPA = [
    { v: 1, de: 1, ate: 8 },
    { v: 2, de: 9, ate: 17 },
    { v: 3, de: 18, ate: 26 },
    { v: 4, de: 27, ate: 35 },
  ];
  const busca = (url) => new URL(url).searchParams.get("k");

  it("com mapa, vai direto ao volume do capítulo em que parou", async () => {
    const { linkDeCompra } = await comTag("estanty-20");
    const url = linkDeCompra({ name: "Jujutsu Kaisen", chapter: 30, volumes: MAPA });
    expect(busca(url)).toBe("Jujutsu Kaisen vol 4");
  });

  it("no primeiro capítulo do volume, já é aquele volume", async () => {
    const { linkDeCompra } = await comTag("estanty-20");
    expect(busca(linkDeCompra({ name: "X", chapter: 27, volumes: MAPA }))).toBe("X vol 4");
    expect(busca(linkDeCompra({ name: "X", chapter: 26, volumes: MAPA }))).toBe("X vol 3");
  });

  it("sem mapa, busca a série e não estima nada", async () => {
    const { linkDeCompra } = await comTag("estanty-20");
    expect(busca(linkDeCompra({ name: "Jujutsu Kaisen", chapter: 30 }))).toBe("Jujutsu Kaisen");
  });

  // Capítulo além do que o mapa cobre é o caso comum: o mapa foi
  // preenchido até onde havia volume publicado. Inventar o próximo seria
  // exatamente o palpite que este arquivo recusa.
  it("capítulo além do mapa cai na série, sem inventar volume", async () => {
    const { linkDeCompra } = await comTag("estanty-20");
    expect(busca(linkDeCompra({ name: "X", chapter: 900, volumes: MAPA }))).toBe("X");
  });

  it("mapa vazio é o mesmo que não ter mapa", async () => {
    const { linkDeCompra } = await comTag("estanty-20");
    expect(busca(linkDeCompra({ name: "X", chapter: 30, volumes: [] }))).toBe("X");
  });

  it("obra sem capítulo marcado não ganha volume", async () => {
    const { linkDeCompra } = await comTag("estanty-20");
    expect(busca(linkDeCompra({ name: "X", volumes: MAPA }))).toBe("X");
  });
});

// ---------- a porta sem obra nenhuma ----------
// O botão do card monetiza uma intenção que já existe. Este é outra
// coisa: uma porta para o departamento de Livros — que no Amazon.com.br
// é onde o mangá também é vendido, então um endereço cobre os dois. Ele
// mora no cartão Apoiar, e não no card, porque ali não ajudaria a pessoa
// a fazer o que ela veio fazer.
describe("o link da loja", () => {
  it("sem etiqueta, não existe", async () => {
    const { linkDaLoja } = await comTag("");
    expect(linkDaLoja()).toBeNull();
  });

  it("leva ao departamento de livros, com a etiqueta", async () => {
    const { linkDaLoja } = await comTag("estanty-20");
    const url = new URL(linkDaLoja());
    expect(url.host).toBe("www.amazon.com.br");
    expect(url.searchParams.get("i")).toBe("stripbooks");
    expect(url.searchParams.get("tag")).toBe("estanty-20");
  });

  // Sem termo de busca: é uma vitrine, não uma procura por obra.
  it("não leva termo de busca nenhum", async () => {
    const { linkDaLoja } = await comTag("estanty-20");
    expect(new URL(linkDaLoja()).searchParams.get("k")).toBeNull();
  });
});
