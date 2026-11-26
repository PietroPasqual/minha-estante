import { describe, it, expect } from "vitest";
import {
  encontrarPalavrao,
  censurar,
  encontrarEmIdentidade,
  recusaDeIdentidade,
} from "./moderacao";

describe("encontrarPalavrao", () => {
  it("acha um palavrão no meio da frase", () => {
    expect(encontrarPalavrao("isso é uma porra de dia")).toBe("porra");
  });

  it("ignora maiúsculas e minúsculas", () => {
    expect(encontrarPalavrao("CARALHO que dia")).toBe("caralho");
  });

  it("ignora acento — digitar errado não escapa do filtro", () => {
    expect(encontrarPalavrao("mérda total")).toBe("merda");
  });

  it("texto limpo não acha nada", () => {
    expect(encontrarPalavrao("Terminei de ler hoje, adorei o final!")).toBe(null);
  });

  it("vazio ou nulo não acha nada", () => {
    expect(encontrarPalavrao("")).toBe(null);
    expect(encontrarPalavrao(null)).toBe(null);
    expect(encontrarPalavrao(undefined)).toBe(null);
  });

  // A fronteira de palavra é o que evita marcar palavras legítimas que
  // só CONTÊM a raiz de um xingamento por dentro.
  it("não confunde palavra legítima que contém a raiz por dentro", () => {
    expect(encontrarPalavrao("vou usar o computador")).toBe(null);
    expect(encontrarPalavrao("foi uma disputa acirrada")).toBe(null);
  });

  it("pega variação/plural pela mesma raiz", () => {
    expect(encontrarPalavrao("seus arrombados")).toBe("arrombados");
    expect(encontrarPalavrao("que putaria")).toBe("putaria");
  });
});

describe("censurar", () => {
  it("mantém a primeira e a última letra", () => {
    expect(censurar("caralho")).toBe("c*****o");
  });

  it("palavra de duas letras fica toda coberta", () => {
    expect(censurar("cu")).toBe("**");
  });

  it("vazio devolve vazio", () => {
    expect(censurar("")).toBe("");
    expect(censurar(null)).toBe("");
  });
});

// ---------- as superfícies de identidade ----------
// @nick, nome, bio e nome de grupo aparecem para estranhos sem que
// ninguém precise abrir uma conversa. O filtro com fronteira de palavra
// não bastava ali: num @nick o palavrão vem colado.
describe("encontrarEmIdentidade", () => {
  it("pega o palavrão colado, que o filtro com fronteira deixa passar", () => {
    expect(encontrarPalavrao("euodeiomerda"), "o de fronteira não pega").toBe(null);
    expect(encontrarEmIdentidade("euodeiomerda")).toBe("merda");
  });

  it("continua pegando o que já pegava, com espaço e tudo", () => {
    expect(encontrarEmIdentidade("que merda de dia")).toBe("merda");
  });

  it.each([
    ["computador", "puta"],
    ["computar", "puta"],
    ["deputado", "puta"],
    ["reputacao", "puta"],
    ["disputa", "puta"],
    ["amputacao", "puta"],
    ["enviado", "viad"],
    ["aviador", "viad"],
    ["desviado", "viad"],
    ["cuscuz", "cuz"],
  ])("não recusa %s, que tem %s dentro", (palavra) => {
    expect(encontrarEmIdentidade(palavra)).toBe(null);
  });

  it.each(["joaosilva", "leitor_de_manga", "bacana", "resposta", "escritorio", "aposta"])(
    "deixa passar o @nick inocente %s",
    (nick) => {
      expect(encontrarEmIdentidade(nick)).toBe(null);
    }
  );

  it("o acento não escapa, como no filtro de texto", () => {
    expect(encontrarEmIdentidade("euodeiomérda")).toBe("merda");
  });

  it("vazio e nulo não são achado", () => {
    expect(encontrarEmIdentidade("")).toBe(null);
    expect(encontrarEmIdentidade(null)).toBe(null);
    expect(encontrarEmIdentidade(undefined)).toBe(null);
  });
});

describe("recusaDeIdentidade", () => {
  it("nomeia o campo e censura a palavra", () => {
    expect(recusaDeIdentidade("O @nick", "euodeiomerda")).toBe('O @nick não pode conter "m***a".');
  });

  it("devolve null quando não há o que recusar", () => {
    expect(recusaDeIdentidade("A bio", "leio mangá desde 2010")).toBe(null);
  });

  it("campo vazio não é recusa — o campo é opcional", () => {
    expect(recusaDeIdentidade("O @nick", "")).toBe(null);
  });
});
