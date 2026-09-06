import { describe, it, expect } from "vitest";
import { indiceDaEstante, obraDaMidia } from "./vinculoCatalogo";

// ---------- a pergunta que a descoberta faz o tempo todo ----------
// "Esta mídia já está na minha estante, e em qual obra?". A tela desenha
// o botão com a resposta e a loja decide gravar com a MESMA resposta —
// por isso ela mora num arquivo só, e por isso ela tem teste próprio.

const MANGA = { midia_id: "m1", titulo: "Vinland Saga", tipo: "manga" };
const ANIME = { midia_id: "m2", titulo: "Vinland Saga", tipo: "anime" };

describe("pelo vínculo do catálogo", () => {
  it("acha a obra pelo `midia_id`, mesmo guardada com outro nome", () => {
    const obra = { id: "o1", name: "Demon Slayer", tipo: "manga", midia_id: "m1" };
    expect(obraDaMidia([obra], MANGA)).toBe(obra);
  });

  // O vínculo é identidade: ele ganha do nome, e é o que faz a obra
  // guardada no idioma original (o título principal do MangaDex vem
  // assim) ser encontrada.
  it("o vínculo ganha do nome quando os dois apontam para obras diferentes", () => {
    const porNome = { id: "o1", name: "Vinland Saga", tipo: "manga", midia_id: null };
    const porId = { id: "o2", name: "Vinlando Sāga", tipo: "manga", midia_id: "m1" };
    expect(obraDaMidia([porNome, porId], MANGA)).toBe(porId);
  });

  it("vínculo diferente não casa", () => {
    const obra = { id: "o1", name: "Outra coisa", tipo: "manga", midia_id: "outro" };
    expect(obraDaMidia([obra], MANGA)).toBe(null);
  });
});

// 756 das 886 obras do banco de hoje não têm vínculo: sem esta
// conferência, quem já tem a obra à moda antiga ganharia uma cópia.
describe("pelo nome, para a estante que nasceu antes do catálogo", () => {
  it("acha a obra sem vínculo pelo nome e tipo", () => {
    const obra = { id: "o1", name: "vinland saga", tipo: "manga", midia_id: null };
    expect(obraDaMidia([obra], MANGA)).toBe(obra);
  });

  it("acentuação e pontuação não separam", () => {
    const obra = { id: "o1", name: "Solo Leveling!", tipo: "manga" };
    expect(obraDaMidia([obra], { midia_id: "x", titulo: "solo leveling", tipo: "manga" })).toBe(
      obra
    );
  });

  // ---------- o corte que o nome sozinho não fazia ----------
  // O mangá e o anime de "Vinland Saga" são duas obras, com dois
  // progressos, em duas unidades. Fundidos, o botão diria "já está na
  // sua estante" para quem quer começar a adaptação.
  it("mesmo nome, tipo diferente: NÃO é a mesma obra", () => {
    const obra = { id: "o1", name: "Vinland Saga", tipo: "manga", midia_id: null };
    expect(obraDaMidia([obra], ANIME)).toBe(null);
  });

  it("e a adaptação encontra a SUA obra quando ela existe", () => {
    const manga = { id: "o1", name: "Vinland Saga", tipo: "manga" };
    const anime = { id: "o2", name: "Vinland Saga", tipo: "anime" };
    expect(obraDaMidia([manga, anime], ANIME)).toBe(anime);
    expect(obraDaMidia([manga, anime], MANGA)).toBe(manga);
  });

  // A obra antiga pode não ter tipo nenhum gravado, e o resto do app
  // trata isso como "manga" (ver `tipoDe`). Aqui vale a mesma régua —
  // senão a conferência que existe para a estante velha não pegaria
  // justamente as obras velhas.
  it("obra sem tipo conta como mangá, como no resto do app", () => {
    const obra = { id: "o1", name: "Vinland Saga" };
    expect(obraDaMidia([obra], MANGA)).toBe(obra);
    expect(obraDaMidia([obra], ANIME)).toBe(null);
  });

  it("tipo desconhecido também cai em mangá, dos dois lados", () => {
    const obra = { id: "o1", name: "Vinland Saga", tipo: "fanfic" };
    expect(obraDaMidia([obra], { midia_id: "z", titulo: "Vinland Saga", tipo: "fanfic" })).toBe(
      obra
    );
    expect(obraDaMidia([obra], MANGA)).toBe(obra);
  });
});

describe("o que não casa com nada", () => {
  it("estante vazia, indefinida ou com buracos", () => {
    expect(obraDaMidia([], MANGA)).toBe(null);
    expect(obraDaMidia(undefined, MANGA)).toBe(null);
    expect(obraDaMidia([null, undefined], MANGA)).toBe(null);
  });

  it("mídia ausente", () => {
    expect(obraDaMidia([{ id: "o1", name: "Vinland Saga" }], null)).toBe(null);
  });

  // Obra sem nome e sem vínculo não é uma chave: se a chave vazia
  // entrasse no índice, toda mídia sem título casaria com ela.
  it("obra sem nome não casa com mídia sem título", () => {
    const indice = indiceDaEstante([{ id: "o1", name: "" }]);
    expect(indice.obraDe({ midia_id: "m9", titulo: "" })).toBe(null);
  });
});

describe("o índice, para quem pergunta em série", () => {
  const obras = [
    { id: "o1", name: "One Piece", tipo: "manga", midia_id: "p1" },
    { id: "o2", name: "Frieren", tipo: "anime", midia_id: null },
  ];

  it("responde por vínculo e por nome na mesma varredura", () => {
    const indice = indiceDaEstante(obras);
    expect(indice.obraDe({ midia_id: "p1", titulo: "qualquer", tipo: "manga" })).toBe(obras[0]);
    expect(indice.obraDe({ midia_id: "p2", titulo: "frieren", tipo: "anime" })).toBe(obras[1]);
    expect(indice.obraDe({ midia_id: "p3", titulo: "Berserk", tipo: "manga" })).toBe(null);
  });

  // A estante chega ordenada, e quem tem a obra repetida precisa cair
  // sempre na mesma cópia — senão "Abrir na minha estante" abriria uma
  // obra hoje e outra amanhã.
  it("com a obra repetida, a primeira é sempre a escolhida", () => {
    const repetida = [
      { id: "a", name: "Berserk", tipo: "manga", midia_id: "b1" },
      { id: "b", name: "Berserk", tipo: "manga", midia_id: "b1" },
    ];
    const indice = indiceDaEstante(repetida);
    expect(indice.obraDe({ midia_id: "b1", titulo: "Berserk", tipo: "manga" }).id).toBe("a");
    expect(indice.obraDe({ midia_id: null, titulo: "Berserk", tipo: "manga" }).id).toBe("a");
  });

  // A estante fala `name`, o catálogo fala `titulo`. Aceitar os dois
  // deixa a função servir aos dois lados sem tradução na chamada.
  it("aceita `titulo` do catálogo e `name` da estante", () => {
    const indice = indiceDaEstante(obras);
    expect(indice.obraDe({ name: "One Piece", tipo: "manga" })).toBe(obras[0]);
  });
});
