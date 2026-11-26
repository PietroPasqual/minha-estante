import {
  aoTrocarDeTipo,
  formularioDe,
  hostDe,
  lerFormulario,
  numeroDoCampo,
  tagsParaGravar,
  urlDoLink,
  type ObraEditavel,
} from "@/nucleo/edicao";
import { conferirCapa, conferirLink, conferirTemporada, conferirVolumes } from "@/nucleo/limites";

// ---------- as regras do editor da obra (ADR 0034) ----------
describe("trocar o tipo", () => {
  it("série -> filme: a temporada some, o mapa muda de assunto, o vínculo sai", () => {
    expect(aoTrocarDeTipo("serie", "filme")).toEqual({
      temporada: true,
      volumes: true,
      vinculo: true,
    });
  });

  it("série -> anime: mesma família, a temporada continua desenhada", () => {
    expect(aoTrocarDeTipo("serie", "anime")).toEqual({
      temporada: false,
      volumes: false,
      vinculo: true,
    });
  });

  it("mangá -> livro: o mapa de volumes continua valendo", () => {
    expect(aoTrocarDeTipo("manga", "livro")).toEqual({
      temporada: true,
      volumes: false,
      vinculo: true,
    });
  });

  it("anime -> mangá: o mapa de temporadas viraria de volumes", () => {
    expect(aoTrocarDeTipo("anime", "manga").volumes).toBe(true);
  });

  it("o mesmo tipo não mexe em nada", () => {
    expect(aoTrocarDeTipo("dorama", "dorama")).toEqual({
      temporada: false,
      volumes: false,
      vinculo: false,
    });
  });
});

describe("o link", () => {
  it.each([
    ["https://mangadex.org/title/abc", "https://mangadex.org/title/abc"],
    ["  http://exemplo.com  ", "http://exemplo.com"],
    ["HTTPS://Exemplo.com/x", "HTTPS://Exemplo.com/x"],
    ["mangadex.org/title/abc", "https://mangadex.org/title/abc"],
    ["www.crunchyroll.com", "https://www.crunchyroll.com"],
    ["sub.dominio.com.br:8080/x?y=1", "https://sub.dominio.com.br:8080/x?y=1"],
    ["Netflix", null],
    ["a banca da esquina", null],
    ["javascript:alert(1)", null],
    ["intent://scan/#Intent;scheme=zxing;end", null],
    ["file:///etc/passwd", null],
    ["https://", null],
    ["https://exemplo .com", null],
    ["mangadex.org/title/abc def", null],
    ["", null],
    [null, null],
  ])("%s abre %s", (link, url) => {
    expect(urlDoLink(link)).toBe(url);
  });

  it.each([
    ["https://www.crunchyroll.com/x", "crunchyroll.com"],
    ["https://mangadex.org", "mangadex.org"],
    ["Netflix", "link"],
    [null, "link"],
  ])("o host de %s é %s", (url, host) => {
    expect(hostDe(url)).toBe(host);
  });

  it("cabe em 2000, como o banco; o espaço em volta não conta", () => {
    expect(conferirLink("x".repeat(2000))).toBeNull();
    expect(conferirLink(` ${"x".repeat(2000)} `)).toBeNull();
    expect(conferirLink("x".repeat(2001))?.campo).toBe("link");
  });
});

describe("a capa colada à mão", () => {
  it.each([
    ["https://cdn.exemplo.com/capa.jpg", null],
    ["", null],
    ["   ", null],
    ["http://cdn.exemplo.com/capa.jpg", "capa"],
    ["cdn.exemplo.com/capa.jpg", "capa"],
    ["https://localhost/capa.jpg", "capa"],
    ["data:image/png;base64,AAAA", "capa"],
    ["não é endereço", "capa"],
    [`https://cdn.exemplo.com/${"a".repeat(1990)}`, "capa"],
  ])("%s", (url, campo) => {
    expect(conferirCapa(url)?.campo ?? null).toBe(campo);
  });
});

describe("temporada, mapa e números", () => {
  it("a temporada é inteira de 1 a 99; vazia vale", () => {
    expect(conferirTemporada(null)).toBeNull();
    expect(conferirTemporada(1)).toBeNull();
    expect(conferirTemporada(99)).toBeNull();
    for (const ruim of [0, 100, 1.5, Number.NaN]) {
      expect(conferirTemporada(ruim)?.campo).toBe("temporada");
    }
  });

  it("o mapa cabe em 500 faixas", () => {
    const faixa = { v: 1, de: 1, ate: 1 };
    expect(conferirVolumes(Array(500).fill(faixa))).toBeNull();
    expect(conferirVolumes(Array(501).fill(faixa))?.campo).toBe("volumes");
  });

  it("o campo vazio é null, a vírgula é decimal, e lixo é NaN (e não zero)", () => {
    expect(numeroDoCampo("")).toBeNull();
    expect(numeroDoCampo("   ")).toBeNull();
    expect(numeroDoCampo("12")).toBe(12);
    expect(numeroDoCampo(" 12,5 ")).toBe(12.5);
    expect(numeroDoCampo("doze")).toBeNaN();
  });
});

// ---------- o formulário (ADR 0034) ----------
const OBRA: ObraEditavel = {
  name: "Dark",
  tipo: "serie",
  link: "netflix.com/title/1",
  chapter: 5,
  primeiroCapitulo: null,
  lastChapter: 26,
  pubStatus: "finalizada",
  temporada: 2,
  volumes: [
    { v: 2, de: 11, ate: 18 },
    { v: 1, de: 1, ate: 10 },
  ],
  coverUrl: "https://capa.exemplo/dark.jpg",
  tags: ["suspense", "_arquivada"],
  serie: "Netflix",
  midiaId: "11111111-1111-4111-8111-111111111111",
};

describe("o formulário", () => {
  it("abre com o que está gravado, em texto, e sem a tag reservada", () => {
    expect(formularioDe(OBRA)).toEqual({
      tipo: "serie",
      nome: "Dark",
      link: "netflix.com/title/1",
      capitulo: "5",
      primeiro: "",
      total: "26",
      pub: "finalizada",
      temporada: "2",
      volumes: "1:1-10, 2:11-18",
      capa: "https://capa.exemplo/dark.jpg",
      tags: "suspense",
      pasta: "Netflix",
      midiaId: OBRA.midiaId,
    });
  });

  it("sem mexer em nada, nada sobe — nem a tag reservada, nem o mapa reescrito", () => {
    expect(lerFormulario(OBRA, formularioDe(OBRA))).toEqual({ campos: {} });
    const antes = { ...OBRA, tags: ["_arquivada", "suspense"] };
    expect(lerFormulario(antes, formularioDe(antes))).toEqual({ campos: {} });
  });

  it("só sobe o que mudou, já convertido", () => {
    const f = {
      ...formularioDe(OBRA),
      nome: "  Dark (2017) ",
      link: "  ",
      capitulo: "7",
      primeiro: "0",
      total: "",
      pub: "lancamento" as const,
      temporada: "3",
      volumes: "1:1-10, 2:11-18, 3:19-26",
      capa: "",
      tags: "suspense, alemã",
      pasta: " ",
      midiaId: null,
    };
    expect(lerFormulario(OBRA, f)).toEqual({
      campos: {
        name: "Dark (2017)",
        link: null,
        chapter: 7,
        primeiroCapitulo: 0,
        lastChapter: null,
        pubStatus: "lancamento",
        temporada: 3,
        volumes: [
          { v: 1, de: 1, ate: 10 },
          { v: 2, de: 11, ate: 18 },
          { v: 3, de: 19, ate: 26 },
        ],
        coverUrl: null,
        // a obra está arquivada: a reservada volta ao fim
        tags: ["suspense", "alemã", "_arquivada"],
        serie: null,
        midiaId: null,
      },
    });
  });

  it("o tipo trocado sobe; o campo escondido que ninguém limpou continua (regra da web)", () => {
    const filme = { ...OBRA, tipo: "filme" as const };
    expect(lerFormulario(filme, formularioDe(filme))).toEqual({ campos: {} });
    expect(lerFormulario(OBRA, { ...formularioDe(OBRA), tipo: "anime" })).toEqual({
      campos: { tipo: "anime" },
    });
  });

  it.each([
    ["capitulo", "capitulo"],
    ["primeiro", "capituloInicial"],
    ["total", "capituloFinal"],
    ["temporada", "temporada"],
  ] as const)("número ilegível em %s é recusado no campo certo", (chave, campo) => {
    expect(lerFormulario(OBRA, { ...formularioDe(OBRA), [chave]: "doze" })).toEqual({
      recusa: { campo, motivo: "Isso não é um número." },
    });
  });

  it("capítulo vazio é zero (como na web); vírgula é decimal", () => {
    expect(lerFormulario(OBRA, { ...formularioDe(OBRA), capitulo: "" })).toEqual({
      campos: { chapter: 0 },
    });
    expect(lerFormulario(OBRA, { ...formularioDe(OBRA), capitulo: "5,5" })).toEqual({
      campos: { chapter: 5.5 },
    });
  });

  it("situação fora das três não sobe", () => {
    expect(lerFormulario(OBRA, { ...formularioDe(OBRA), pub: "talvez" as never })).toEqual({
      campos: {},
    });
  });
});

describe("as tags que se gravam", () => {
  it("a reservada não entra pelo texto, e não sai da obra arquivada", () => {
    expect(tagsParaGravar({ tags: [] }, "a, _arquivada")).toEqual(["a"]);
    expect(tagsParaGravar({ tags: ["_arquivada"] }, "a, b, a")).toEqual(["a", "b", "_arquivada"]);
  });
});
