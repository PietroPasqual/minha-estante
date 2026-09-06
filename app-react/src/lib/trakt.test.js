import { describe, it, expect } from "vitest";
import {
  estadoDe,
  tipoDaSerie,
  generosDa,
  assistidos,
  statusDaSerie,
  indiceDeNotas,
  entradasDaResposta,
} from "./trakt";
import { obraDeEntrada, prepararImportacao } from "./importar";

// ---------- as respostas do Trakt, como a Edge Function as entrega ----------
const serie = (extra = {}) => ({
  title: "Breaking Bad",
  year: 2008,
  ids: { trakt: 1388, slug: "breaking-bad", tmdb: 1396, imdb: "tt0903747" },
  status: "ended",
  aired_episodes: 62,
  genres: ["drama", "crime", "thriller"],
  country: "us",
  ...extra,
});

const filme = (extra = {}) => ({
  title: "Parasita",
  year: 2019,
  ids: { trakt: 291552, slug: "parasite-2019", tmdb: 496243, imdb: "tt6751668" },
  status: "released",
  genres: ["drama", "thriller"],
  runtime: 132,
  ...extra,
});

// Duas temporadas inteiras e a dos especiais.
const temporadas = (...pares) => pares.map(([number, watched]) => ({ number, watched }));

describe("estadoDe: o vocabulário do Trakt cai nos três valores de pub_status", () => {
  it("usa a tabela do TMDB, que é a mesma palavra", () => {
    expect(estadoDe("ended")).toBe("finalizada");
    expect(estadoDe("returning series")).toBe("lancamento");
    expect(estadoDe("canceled")).toBe("pausada");
    expect(estadoDe("released")).toBe("finalizada");
  });

  // As duas que o TMDB não escreve, e por isso moram no lib/trakt.js.
  it("entende as duas palavras que só o Trakt usa", () => {
    expect(estadoDe("continuing")).toBe("lancamento");
    expect(estadoDe("upcoming")).toBe("lancamento");
  });

  it("desconhecido e ausente caem no default da coluna", () => {
    expect(estadoDe("sei la")).toBe("lancamento");
    expect(estadoDe(null)).toBe("lancamento");
    expect(estadoDe("")).toBe("lancamento");
  });
});

describe("tipoDaSerie: o Trakt só tem `show`, e o app tem três prateleiras", () => {
  it("gênero de animação japonesa manda, mesmo com país asiático", () => {
    expect(tipoDaSerie(serie({ genres: ["anime", "action"], country: "jp" }))).toBe("anime");
    expect(tipoDaSerie(serie({ genres: ["donghua"], country: "cn" }))).toBe("anime");
  });

  it("país asiático sem gênero de animação é dorama", () => {
    expect(tipoDaSerie(serie({ genres: ["drama"], country: "kr" }))).toBe("dorama");
    expect(tipoDaSerie(serie({ genres: ["drama"], country: "TH" }))).toBe("dorama");
  });

  it("o resto é série", () => {
    expect(tipoDaSerie(serie())).toBe("serie");
    expect(tipoDaSerie(serie({ country: null }))).toBe("serie");
    expect(tipoDaSerie(null)).toBe("serie");
  });
});

describe("generosDa", () => {
  it("troca o hífen do Trakt pelo espaço que o lib/generos.js conhece", () => {
    expect(generosDa({ genres: ["science-fiction"] })).toEqual(["science fiction"]);
  });

  it("traduz as grafias que o mapa já tem com outro nome", () => {
    expect(generosDa({ genres: ["history", "suspense"] })).toEqual(["historical", "thriller"]);
  });

  it("o que já virou TIPO não vira tag também", () => {
    expect(generosDa({ genres: ["anime", "action", "donghua", "none"] })).toEqual(["action"]);
  });

  it("sem gênero, sem tag", () => {
    expect(generosDa({})).toEqual([]);
    expect(generosDa(null)).toEqual([]);
  });
});

describe("assistidos: quantos episódios, sem contar especiais", () => {
  it("soma as temporadas de verdade", () => {
    expect(assistidos({ seasons: temporadas([1, 7], [2, 13]) })).toBe(20);
  });

  // A temporada 0 é a dos especiais, e o `aired_episodes` não a conta.
  it("ignora a temporada 0", () => {
    expect(assistidos({ seasons: temporadas([0, 5], [1, 7]) })).toBe(7);
  });

  it("lixo não vira progresso", () => {
    expect(assistidos({ seasons: [null, { number: 1 }, { number: 2, watched: "x" }] })).toBe(0);
    expect(assistidos({})).toBe(0);
  });
});

describe("statusDaSerie: terminar e estar em dia não são a mesma coisa", () => {
  it("viu tudo de uma série que acabou: finalizado", () => {
    expect(statusDaSerie({ vistos: 62, total: 62, pub: "finalizada" })).toBe("COMPLETED");
  });

  // O caso que dá o nome à função: quem está em dia numa série que volta
  // continua VENDO — é assim que ela aparece quando o episódio novo sair.
  it("viu tudo o que foi ao ar de uma série que volta: vendo", () => {
    expect(statusDaSerie({ vistos: 8, total: 8, pub: "lancamento" })).toBe("WATCHING");
  });

  it("parou no meio: vendo", () => {
    expect(statusDaSerie({ vistos: 10, total: 62, pub: "finalizada" })).toBe("WATCHING");
  });

  it("sem total não afirma que terminou", () => {
    expect(statusDaSerie({ vistos: 3, total: 0, pub: "finalizada" })).toBe("WATCHING");
  });
});

describe("indiceDeNotas", () => {
  it("separa nota de série da nota de filme com o mesmo id", () => {
    const indice = indiceDeNotas([
      { type: "show", rating: 9, show: serie({ ids: { trakt: 7 } }) },
      { type: "movie", rating: 4, movie: filme({ ids: { trakt: 7 } }) },
    ]);
    expect(indice.get("serie:7").nota).toBe(9);
    expect(indice.get("filme:7").nota).toBe(4);
  });

  // Uma nota de EPISÓDIO traz o `show` inteiro dentro. Lida pela presença
  // do campo, ela viraria a nota da SÉRIE — que a pessoa não deu.
  it("nota de episódio ou temporada não vira nota da série", () => {
    const indice = indiceDeNotas([
      { type: "episode", rating: 10, show: serie(), episode: { title: "Ozymandias" } },
      { type: "season", rating: 6, show: serie(), season: { number: 5 } },
    ]);
    expect(indice.size).toBe(0);
  });

  it("nota zero ou ausente não vira nota", () => {
    const indice = indiceDeNotas([{ type: "show", rating: null, show: serie() }]);
    expect(indice.get("serie:1388").nota).toBe(0);
  });
});

describe("entradasDaResposta: as três listas do Trakt viram ENTRADAS", () => {
  it("série assistida por inteiro sai completa, com a nota cruzada", () => {
    const [e] = entradasDaResposta({
      watched_shows: [
        { show: serie(), seasons: temporadas([1, 7], [2, 13], [3, 13], [4, 13], [5, 16]) },
      ],
      ratings: [{ type: "show", rating: 10, show: serie() }],
    });

    expect(e).toMatchObject({
      fonte: "trakt",
      idExterno: "1388",
      titulo: "Breaking Bad",
      tipo: "serie",
      statusExterno: "COMPLETED",
      progresso: 62,
      total: 62,
      nota: 10,
      pub: "finalizada",
      // O Trakt não serve imagem na API pública.
      capa: null,
    });
    expect(e.generos).toEqual(["drama", "crime", "thriller"]);
  });

  it("série no ar em que a pessoa está em dia entra como vendo", () => {
    const [e] = entradasDaResposta({
      watched_shows: [
        {
          show: serie({ status: "returning series", aired_episodes: 8 }),
          seasons: temporadas([1, 8]),
        },
      ],
    });
    expect(e.statusExterno).toBe("WATCHING");
    expect(e.progresso).toBe(8);
  });

  // A armadilha que o anilist.js documentou primeiro: "assistido 1 vez"
  // como progresso viraria um filme de 1 minuto.
  it("filme assistido entra com a DURAÇÃO, não com o número de vezes", () => {
    const [e] = entradasDaResposta({
      watched_movies: [{ movie: filme(), plays: 3 }],
    });
    expect(e).toMatchObject({
      tipo: "filme",
      progresso: 0,
      total: 132,
      statusExterno: "COMPLETED",
    });
  });

  it("a watchlist vira a fila, com a anotação da pessoa", () => {
    const [e] = entradasDaResposta({
      watchlist: [{ type: "show", show: serie(), notes: "a irmã indicou" }],
    });
    expect(e).toMatchObject({
      statusExterno: "PLANTOWATCH",
      progresso: 0,
      notas: "a irmã indicou",
    });
  });

  it("o que está assistido E na watchlist entra uma vez só, como assistido", () => {
    const entradas = entradasDaResposta({
      watched_movies: [{ movie: filme(), plays: 1 }],
      watchlist: [{ type: "movie", movie: filme() }],
    });
    expect(entradas).toHaveLength(1);
    expect(entradas[0].statusExterno).toBe("COMPLETED");
  });

  it("filme com nota e sem histórico entra; série com nota e sem histórico, não", () => {
    const entradas = entradasDaResposta({
      ratings: [
        { type: "movie", rating: 9, movie: filme() },
        { type: "show", rating: 8, show: serie() },
      ],
    });
    expect(entradas).toHaveLength(1);
    expect(entradas[0]).toMatchObject({ titulo: "Parasita", statusExterno: "COMPLETED", nota: 9 });
  });

  it("item torto não derruba a lista nem entra sem título", () => {
    const entradas = entradasDaResposta({
      watched_shows: [null, { show: null }, { show: serie({ title: "" }) }, { show: serie() }],
      watched_movies: [{}],
      watchlist: [{ type: "show" }],
      ratings: [{ type: "movie" }],
    });
    expect(entradas).toHaveLength(1);
    expect(entradas[0].titulo).toBe("Breaking Bad");
  });

  it("episódio na watchlist não entra como se fosse a série", () => {
    const entradas = entradasDaResposta({
      watchlist: [{ type: "episode", show: serie(), episode: { title: "Ozymandias" } }],
    });
    expect(entradas).toEqual([]);
  });

  it("resposta vazia não é erro, é lista vazia", () => {
    expect(entradasDaResposta({})).toEqual([]);
    expect(entradasDaResposta(null)).toEqual([]);
  });
});

// ---------- o outro lado da ponte ----------
// As ENTRADAS só valem se o lib/importar.js as entender. Aqui a resposta
// do Trakt vai até a OBRA que seria gravada — é onde apareceria um
// status que a tabela não conhece, uma tag em inglês ou o filme de 1
// minuto.
describe("da resposta do Trakt até a obra da estante", () => {
  it("a série que acabou vira obra finalizada, com tag em português", () => {
    const [entrada] = entradasDaResposta({
      watched_shows: [{ show: serie(), seasons: temporadas([1, 62]) }],
      ratings: [{ type: "show", rating: 9.5, show: serie() }],
    });
    const obra = obraDeEntrada(entrada);

    expect(obra).toMatchObject({
      name: "Breaking Bad",
      tipo: "serie",
      status: "finalizado",
      chapter: 62,
      last_chapter: 62,
      rating: 9.5,
      pub_status: "finalizada",
    });
    expect(obra.tags).toEqual(["Drama", "Crime", "Suspense"]);
  });

  it("o filme assistido chega na estante com os minutos, não com 1", () => {
    const [entrada] = entradasDaResposta({ watched_movies: [{ movie: filme(), plays: 1 }] });
    const obra = obraDeEntrada(entrada);
    expect(obra).toMatchObject({ tipo: "filme", status: "finalizado", chapter: 132 });
  });

  it("o dorama da watchlist cai na fila de começar", () => {
    const [entrada] = entradasDaResposta({
      watchlist: [
        { type: "show", show: serie({ title: "Round 6", country: "kr", genres: ["drama"] }) },
      ],
    });
    const obra = obraDeEntrada(entrada);
    expect(obra).toMatchObject({ tipo: "dorama", status: "comecar", chapter: 0 });
  });

  it("a prévia acha a obra que já está na estante", () => {
    const entradas = entradasDaResposta({
      watched_shows: [{ show: serie(), seasons: temporadas([1, 62]) }],
    });
    const { novas, duplicadas } = prepararImportacao(entradas, [
      { name: "breaking bad", tipo: "serie" },
    ]);
    expect(novas).toHaveLength(0);
    expect(duplicadas).toHaveLength(1);
  });
});
