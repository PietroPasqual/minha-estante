import { describe, it, expect } from "vitest";
import {
  emPortugues,
  aOferecer,
  chaveDeGenero,
  ehGenero,
  nomeDeGenero,
  generoDoTmdb,
} from "./generos";

describe("emPortugues", () => {
  it("traduz o que os dois catálogos mandam", () => {
    expect(emPortugues("Action")).toBe("Ação");
    expect(emPortugues("Slice of Life")).toBe("Cotidiano");
    expect(emPortugues("Sci-Fi")).toBe("Ficção científica");
    expect(emPortugues("Horror")).toBe("Terror");
    expect(emPortugues("Supernatural")).toBe("Sobrenatural");
  });

  it("não liga para caixa nem espaço", () => {
    expect(emPortugues("ACTION")).toBe("Ação");
    expect(emPortugues("  action  ")).toBe("Ação");
  });

  // "Mecha", "Isekai", "Ecchi" e "Wuxia" já são as palavras usadas em
  // português por quem lê o gênero — traduzir seria piorar.
  it("deixa em paz o que já se diz assim em português", () => {
    expect(emPortugues("Mecha")).toBe("Mecha");
    expect(emPortugues("Isekai")).toBe("Isekai");
    expect(emPortugues("Ecchi")).toBe("Ecchi");
  });

  it("gênero desconhecido passa como veio", () => {
    expect(emPortugues("Cyberpunk Noir")).toBe("Cyberpunk Noir");
  });

  it("entrada vazia não vira 'undefined' na tela", () => {
    expect(emPortugues(null)).toBe(null);
    expect(emPortugues("")).toBe("");
    expect(emPortugues(undefined)).toBe(undefined);
  });
});

describe("aOferecer: só o que a pessoa ainda não tem", () => {
  it("traduz e devolve tudo quando não há tag nenhuma", () => {
    expect(aOferecer(["Action", "Horror"], [])).toEqual(["Ação", "Terror"]);
  });

  it("tira o que já está nas tags, sem ligar para caixa", () => {
    expect(aOferecer(["Action", "Horror"], ["ação"])).toEqual(["Terror"]);
    expect(aOferecer(["Action", "Horror"], ["  AÇÃO  ", "terror"])).toEqual([]);
  });

  // "Mahou Shoujo" e "Magical Girls" são o mesmo gênero nos dois
  // catálogos; oferecer "Garotas mágicas" duas vezes seria estranho.
  it("dois gêneros que traduzem igual só aparecem uma vez", () => {
    expect(aOferecer(["Mahou Shoujo", "Magical Girls"], [])).toEqual(["Garotas mágicas"]);
  });

  it("lida com lista vazia ou ausente dos dois lados", () => {
    expect(aOferecer([], ["ação"])).toEqual([]);
    expect(aOferecer(null, null)).toEqual([]);
    expect(aOferecer(["Action"], null)).toEqual(["Ação"]);
  });

  it("tag vazia não engole gênero nenhum", () => {
    expect(aOferecer(["Action"], ["", "   "])).toEqual(["Ação"]);
  });
});

// A pergunta "dois nomes são o mesmo gênero?" passou a ter UMA definição,
// usada tanto pela oferta quanto pela contagem por gênero.
describe("a chave de comparação", () => {
  it("ignora caixa, acento e espaço em volta", () => {
    expect(chaveDeGenero("Ação")).toBe("acao");
    expect(chaveDeGenero("  AÇÃO  ")).toBe("acao");
    expect(chaveDeGenero("acao")).toBe("acao");
    expect(chaveDeGenero("Ficção científica")).toBe("ficcao cientifica");
  });

  it("entrada vazia não vira chave", () => {
    expect(chaveDeGenero("")).toBe("");
    expect(chaveDeGenero(null)).toBe("");
  });

  // Consequência direta de a oferta usar a mesma chave: quem digitou sem
  // acento não recebe o mesmo gênero de volta como novidade.
  it("a oferta respeita quem digitou sem acento", () => {
    expect(aOferecer(["Action"], ["acao"])).toEqual([]);
  });
});

describe("é gênero ou é rótulo pessoal?", () => {
  it("reconhece nos dois idiomas e em qualquer caixa", () => {
    expect(ehGenero("Ação")).toBe(true);
    expect(ehGenero("action")).toBe(true);
    expect(ehGenero("HORROR")).toBe(true);
    expect(ehGenero("cotidiano")).toBe(true);
  });

  // É este corte que impede a estatística por gênero de contar as
  // anotações particulares de cada um como se fossem gênero.
  it("rótulo pessoal não é gênero", () => {
    expect(ehGenero("reler depois")).toBe(false);
    expect(ehGenero("favoritos do ano")).toBe(false);
    expect(ehGenero("")).toBe(false);
    expect(ehGenero(null)).toBe(false);
  });

  // A tag reservada do arquivo nunca pode virar categoria de gráfico.
  it("a tag de arquivo não é gênero", () => {
    expect(ehGenero("_arquivada")).toBe(false);
  });

  it("devolve o nome como o app escreve, venha de onde vier", () => {
    expect(nomeDeGenero("acao")).toBe("Ação");
    expect(nomeDeGenero("Horror")).toBe("Terror");
    expect(nomeDeGenero("slice of life")).toBe("Cotidiano");
    expect(nomeDeGenero("qualquer coisa")).toBe(null);
  });
});

// ---------- o TMDB fala por NÚMERO, e em duas listas ----------
// Série, dorama e filme só entraram na recomendação porque há uma fonte
// que os cobre. Lá o gênero é id numérico, e as listas de FILME e de
// SÉRIE são diferentes — "Ação" é 28 em filme e nem existe sozinha em
// série (o TMDB junta em "Action & Adventure", 10759).
describe("generoDoTmdb", () => {
  it("o mesmo gênero tem id diferente em filme e em série", () => {
    expect(generoDoTmdb("Ação", "filme")).toBe(28);
    expect(generoDoTmdb("Ação", "serie")).toBe(10759);
  });

  it("dorama usa a lista de série — o que o separa é o país", () => {
    expect(generoDoTmdb("Drama", "dorama")).toBe(generoDoTmdb("Drama", "serie"));
  });

  // Devolver o id errado encheria a lista de coisa fora do gênero
  // pedido, e isso é pior que não recomendar.
  it("gênero sem equivalente naquele catálogo devolve null", () => {
    expect(generoDoTmdb("Terror", "filme")).toBe(27);
    expect(generoDoTmdb("Terror", "serie")).toBe(null);
  });

  // ---------- a pergunta que não pode ter resposta ----------
  // A descoberta de dorama pede live-action: ela manda
  // `without_genres=16` ao TMDB. Com "Animação" no ranking da estante,
  // a consulta sairia com `with_genres=16` E `without_genres=16` — nunca
  // devolveria nada, e vazio ali chega à tela como "você já tem (ou já
  // dispensou)", que é a frase de outra coisa.
  it("dorama não aceita Animação: dorama é live-action", () => {
    expect(generoDoTmdb("Animação", "dorama")).toBe(null);
    // E os outros continuam podendo: o corte é do dorama, não do gênero.
    expect(generoDoTmdb("Animação", "serie")).toBe(16);
    expect(generoDoTmdb("Animação", "filme")).toBe(16);
  });

  it("o que não é gênero conhecido não vira id", () => {
    expect(generoDoTmdb("reler depois", "filme")).toBe(null);
    expect(generoDoTmdb("", "filme")).toBe(null);
  });

  it("acento e caixa não mudam a resposta", () => {
    expect(generoDoTmdb("ficção científica", "filme")).toBe(878);
    expect(generoDoTmdb("FICCAO CIENTIFICA", "filme")).toBe(878);
  });
});
