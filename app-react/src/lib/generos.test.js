import { describe, it, expect } from "vitest";
import { emPortugues, aOferecer, chaveDeGenero, ehGenero, nomeDeGenero } from "./generos";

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
