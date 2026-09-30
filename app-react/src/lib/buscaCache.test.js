import { describe, it, expect } from "vitest";
import {
  chaveDeBusca,
  valeCachear,
  venceu,
  podar,
  termoDeBusca,
  resultadoDeMidia,
  VALIDADE,
  MINIMO,
  MAXIMO,
  tituloConfiavel,
  linhaDoCatalogoConfere,
} from "./buscaCache";

describe("a chave da busca", () => {
  it("normaliza o termo: a mesma pergunta cai na mesma entrada", () => {
    const a = chaveDeBusca("Solo Leveling", "manga", 5);
    expect(chaveDeBusca("solo leveling", "manga", 5)).toBe(a);
    expect(chaveDeBusca("  Solo  Leveling!  ", "manga", 5)).toBe(a);
    expect(chaveDeBusca("SOLO LEVELING", "manga", 5)).toBe(a);
  });

  it("acento não separa entradas", () => {
    expect(chaveDeBusca("Ataque dos Titãs")).toBe(chaveDeBusca("ataque dos titas"));
  });

  // Foi assim que o app um dia gravou contagem de capítulo de mangá como
  // total de episódios: o mesmo nome, fontes diferentes.
  it("o tipo separa: mangá e anime são perguntas diferentes", () => {
    expect(chaveDeBusca("Berserk", "manga")).not.toBe(chaveDeBusca("Berserk", "anime"));
  });

  // Devolver as 5 guardadas para quem pediu 20 é entregar menos do que o
  // chamador pediu, em silêncio.
  it("o limite separa", () => {
    expect(chaveDeBusca("Berserk", "manga", 5)).not.toBe(chaveDeBusca("Berserk", "manga", 20));
  });

  it("tipo ausente cai em mangá, como o resto do app", () => {
    expect(chaveDeBusca("Berserk")).toBe(chaveDeBusca("Berserk", "manga", 5));
  });

  it("termo que normaliza para nada não vira chave", () => {
    expect(chaveDeBusca("")).toBe(null);
    expect(chaveDeBusca("   ")).toBe(null);
    expect(chaveDeBusca("!!!")).toBe(null);
    expect(chaveDeBusca(null)).toBe(null);
  });
});

describe("vale guardar?", () => {
  it("menos de três letras, não", () => {
    expect(valeCachear("so")).toBe(false);
    expect(valeCachear("s")).toBe(false);
    expect(valeCachear("")).toBe(false);
    expect(valeCachear(null)).toBe(false);
  });

  it("três ou mais, sim", () => {
    expect(valeCachear("sol")).toBe(true);
    expect(valeCachear("solo leveling")).toBe(true);
  });

  it("espaço não conta como letra", () => {
    expect(valeCachear("  a  ")).toBe(false);
  });

  it("é o mesmo mínimo do buscarSugestoes", () => {
    expect(MINIMO).toBe(3);
  });
});

describe("quando vence", () => {
  const agora = 1_000_000_000_000;

  it("dentro da validade, vale", () => {
    expect(venceu({ em: agora - 3600_000 }, agora)).toBe(false);
  });

  it("passou de 24h, venceu", () => {
    expect(venceu({ em: agora - VALIDADE - 1 }, agora)).toBe(true);
  });

  it("exatamente na borda ainda vale", () => {
    expect(venceu({ em: agora - VALIDADE }, agora)).toBe(false);
  });

  // Tratar o desconhecido como VELHO faz a busca acontecer de novo, que
  // é o pior caso aceitável. O contrário serviria um dado para sempre.
  it("entrada sem carimbo, ou estranha, conta como vencida", () => {
    expect(venceu({}, agora)).toBe(true);
    expect(venceu({ em: 0 }, agora)).toBe(true);
    expect(venceu({ em: "ontem" }, agora)).toBe(true);
    expect(venceu(null, agora)).toBe(true);
    expect(venceu("texto", agora)).toBe(true);
  });

  // O relógio do aparelho volta de verdade: fuso, correção automática,
  // virada de ano errada. Sem isto a entrada valeria 24h a partir de uma
  // data que ainda não chegou.
  it("carimbo no futuro vence", () => {
    expect(venceu({ em: agora + 60_000 }, agora)).toBe(true);
  });

  it("aceita uma validade diferente", () => {
    expect(venceu({ em: agora - 5000 }, agora, 1000)).toBe(true);
    expect(venceu({ em: agora - 500 }, agora, 1000)).toBe(false);
  });
});

describe("podar quando encher", () => {
  const entradas = (n, base = 0) =>
    Object.fromEntries(Array.from({ length: n }, (_, i) => [`k${i}`, { em: base + i }]));

  it("abaixo do teto não poda nada", () => {
    expect(podar(entradas(3), 5)).toEqual([]);
    expect(podar(entradas(5), 5)).toEqual([]);
  });

  it("mais velha primeiro", () => {
    expect(podar(entradas(8), 5)).toEqual(["k0", "k1", "k2"]);
  });

  it("devolve só as chaves a remover, não a lista podada", () => {
    const r = podar(entradas(7), 5);
    expect(r).toHaveLength(2);
    expect(r.every((k) => typeof k === "string")).toBe(true);
  });

  it("entrada estragada não conta nem quebra", () => {
    const m = { ...entradas(3), ruim: null, pior: "texto" };
    expect(podar(m, 5)).toEqual([]);
    expect(podar(m, 2)).toEqual(["k0"]);
  });

  it("mapa vazio ou ausente não quebra", () => {
    expect(podar({}, 5)).toEqual([]);
    expect(podar(null, 5)).toEqual([]);
  });

  it("sem carimbo é tratada como a mais velha", () => {
    const m = { velha: {}, nova: { em: 999 } };
    expect(podar(m, 1)).toEqual(["velha"]);
  });

  it("o teto padrão é o do arquivo", () => {
    expect(podar(entradas(MAXIMO + 2))).toHaveLength(2);
  });
});

// ---------- O termo, e a linha do catálogo ----------
// As duas peças que ligam o cache local ao compartilhado.
describe("o termo do banco compartilhado", () => {
  it("é a mesma normalização da chave local, sem tipo nem limite", () => {
    expect(termoDeBusca("  Solo  Leveling!  ")).toBe("solo leveling");
    expect(chaveDeBusca("  Solo  Leveling!  ", "manga", 5)).toBe(
      `${termoDeBusca("Solo Leveling")}|manga|5`
    );
  });

  // Quem chama manda direto para o RPC: um "" viraria uma consulta ao
  // banco por nada, e o CHECK do termo recusaria de qualquer jeito.
  it("nome que não sobra nada vira null, não texto vazio", () => {
    expect(termoDeBusca("")).toBe(null);
    expect(termoDeBusca("   ")).toBe(null);
    expect(termoDeBusca("!!!")).toBe(null);
    expect(termoDeBusca(null)).toBe(null);
  });
});

describe("uma linha de midias vira um resultado", () => {
  const linha = (extra = {}) => ({
    titulo: "Berserk",
    total: 374,
    pub: "finalizada",
    capa_url: "c.jpg",
    ...extra,
  });

  it("os nomes do banco viram os nomes do formulário", () => {
    expect(resultadoDeMidia(linha())).toEqual({
      titulo: "Berserk",
      total: 374,
      aprox: false,
      pub: "finalizada",
      capa: "c.jpg",
      generos: [],
      doCatalogo: true,
    });
  });

  // ---------- o gênero vinha do banco e morria aqui ----------
  // A coluna existe e é indexada (`midias.generos`), a `busca_em_cache` a
  // devolve e o lib/catalogo.js a preenche ao vincular — só esta função
  // não a lia. O efeito era a MESMA obra oferecer gênero quando a
  // resposta vinha da rede e nenhum quando vinha do catálogo, sem nada na
  // tela explicando a diferença.
  it("o gênero guardado no catálogo chega ao formulário", () => {
    expect(resultadoDeMidia(linha({ generos: ["Action", "Horror"] })).generos).toEqual([
      "Action",
      "Horror",
    ]);
  });

  // Linha antiga, gravada antes da coluna, e linha suja não podem virar
  // `undefined` numa tela que faz `.length` em cima.
  it("linha sem gênero vira lista vazia, não undefined", () => {
    expect(resultadoDeMidia(linha()).generos).toEqual([]);
    expect(resultadoDeMidia(linha({ generos: null })).generos).toEqual([]);
    expect(resultadoDeMidia(linha({ generos: "Ação" })).generos).toEqual([]);
    expect(resultadoDeMidia(linha({ generos: ["Ação", null, ""] })).generos).toEqual(["Ação"]);
  });

  // "~112" é a marca de total SOMADO (temporadas do TMDB, feed do
  // MangaDex). O que está no catálogo veio de uma fonte que o afirmou.
  it("nunca sai marcado como aproximado", () => {
    expect(resultadoDeMidia(linha({ total: 112.5 })).aprox).toBe(false);
  });

  it("total ausente ou estragado vira 0, não NaN na tela", () => {
    expect(resultadoDeMidia(linha({ total: null })).total).toBe(0);
    expect(resultadoDeMidia(linha({ total: "muitos" })).total).toBe(0);
    expect(resultadoDeMidia(linha({ total: -5 })).total).toBe(0);
  });

  it("sem situação guardada, assume lançamento", () => {
    expect(resultadoDeMidia(linha({ pub: null })).pub).toBe("lancamento");
  });

  it("linha sem título não é resultado nenhum", () => {
    expect(resultadoDeMidia(linha({ titulo: "" }))).toBe(null);
    expect(resultadoDeMidia(null)).toBe(null);
  });

  // A lacuna conhecida: `midias` nunca guardou o averageScore. A linha da
  // sugestão já trata a ausência, mas ela É uma diferença visível.
  it("não inventa nota da comunidade", () => {
    expect(resultadoDeMidia(linha()).nota).toBeUndefined();
  });
});

// ---------- o cache compartilhado é escrito por qualquer conta ----------
// A `busca_em_cache` devolve a obra que ALGUÉM escolheu para aquele
// termo. Um cliente adulterado aponta "one piece" para outra obra, e o
// banco não tem como provar que a escolha corresponde ao termo — quem
// lê, tem. Estes casos são a regra que decide.
describe("a linha do catálogo é a obra que se procurou?", () => {
  it("título igual confere", () => {
    expect(linhaDoCatalogoConfere("Berserk", { titulo: "Berserk" })).toBe(true);
  });

  it("acento, caixa e pontuação não atrapalham", () => {
    expect(linhaDoCatalogoConfere("  one piece! ", { titulo: "One Piece" })).toBe(true);
  });

  // É o caso que mantém o cache útil: quem digita o nome em inglês
  // recebe a linha com o nome em japonês.
  it("confere pelo título alternativo", () => {
    const linha = { titulo: "Shingeki no Kyojin", titulo_alt: ["Attack on Titan", "進撃の巨人"] };
    expect(linhaDoCatalogoConfere("attack on titan", linha)).toBe(true);
  });

  it("obra de outro nome NÃO confere — é o envenenamento", () => {
    expect(linhaDoCatalogoConfere("one piece", { titulo: "Boku no Hero Academia" })).toBe(false);
  });

  it("spin-off de nome parecido não confere (mesma régua da rede)", () => {
    expect(linhaDoCatalogoConfere("berserk", { titulo: "Berserk of Gluttony" })).toBe(false);
  });

  it("linha torta não confere, e não estoura", () => {
    expect(linhaDoCatalogoConfere("berserk", null)).toBe(false);
    expect(linhaDoCatalogoConfere("berserk", { titulo: null, titulo_alt: "não é lista" })).toBe(
      false
    );
    expect(linhaDoCatalogoConfere("berserk", { titulo: "", titulo_alt: [null, 42] })).toBe(false);
  });

  it("a régua é a mesma da resposta da rede", () => {
    expect(tituloConfiavel("Vinland Saga", "Vinland Saga")).toBe(true);
    expect(tituloConfiavel("Nome Buscado", "Outra Coisa")).toBe(false);
  });
});
