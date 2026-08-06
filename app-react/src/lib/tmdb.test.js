import { describe, it, expect } from "vitest";
import { estadoDe, capaDe, mapaDeTemporadas, lerSerie, lerFilme, lerLista } from "./tmdb";

describe("estadoDe: a situação da obra no mundo", () => {
  it("cai nos três valores que a coluna pub_status aceita", () => {
    expect(estadoDe("Ended")).toBe("finalizada");
    expect(estadoDe("Canceled")).toBe("pausada");
    expect(estadoDe("Returning Series")).toBe("lancamento");
    expect(estadoDe("In Production")).toBe("lancamento");
    expect(estadoDe("Released")).toBe("finalizada");
  });

  it("não liga para caixa nem espaço", () => {
    expect(estadoDe("  ENDED ")).toBe("finalizada");
  });

  // O TMDB escreve "Canceled"; parte da internet escreve "Cancelled".
  it("aceita as duas grafias de cancelada", () => {
    expect(estadoDe("Cancelled")).toBe("pausada");
  });

  it("status desconhecido ou ausente vira lançamento, que é o default da coluna", () => {
    expect(estadoDe("Sei La")).toBe("lancamento");
    expect(estadoDe(null)).toBe("lancamento");
    expect(estadoDe("")).toBe("lancamento");
  });
});

describe("capaDe", () => {
  it("monta o endereço completo", () => {
    expect(capaDe("/abc123.jpg")).toBe("https://image.tmdb.org/t/p/w500/abc123.jpg");
  });

  it("sem pôster, sem capa — e não 'undefined' na tela", () => {
    expect(capaDe(null)).toBe(null);
    expect(capaDe("")).toBe(null);
    expect(capaDe("   ")).toBe(null);
  });
});

// A numeração de episódio do app é contínua ("episódio 24"), não
// "temporada 2, episódio 12" — então as faixas são cumulativas.
describe("mapaDeTemporadas", () => {
  it("soma as temporadas em faixas contínuas", () => {
    expect(
      mapaDeTemporadas([
        { season_number: 1, episode_count: 12 },
        { season_number: 2, episode_count: 12 },
        { season_number: 3, episode_count: 10 },
      ])
    ).toEqual([
      { v: 1, de: 1, ate: 12 },
      { v: 2, de: 13, ate: 24 },
      { v: 3, de: 25, ate: 34 },
    ]);
  });

  // `season_number: 0` é "Especiais" no TMDB. Entraria como temporada
  // zero na frente da primeira e empurraria toda a numeração.
  it("Especiais (temporada 0) fica de fora", () => {
    expect(
      mapaDeTemporadas([
        { season_number: 0, episode_count: 5 },
        { season_number: 1, episode_count: 12 },
      ])
    ).toEqual([{ v: 1, de: 1, ate: 12 }]);
  });

  // Temporada anunciada e ainda não exibida vem com episode_count 0; uma
  // faixa vazia bagunçaria a contagem de todas as seguintes.
  it("temporada ainda sem episódio não entra", () => {
    expect(
      mapaDeTemporadas([
        { season_number: 1, episode_count: 8 },
        { season_number: 2, episode_count: 0 },
      ])
    ).toEqual([{ v: 1, de: 1, ate: 8 }]);
  });

  it("temporadas fora de ordem são ordenadas antes de somar", () => {
    expect(
      mapaDeTemporadas([
        { season_number: 2, episode_count: 10 },
        { season_number: 1, episode_count: 6 },
      ])
    ).toEqual([
      { v: 1, de: 1, ate: 6 },
      { v: 2, de: 7, ate: 16 },
    ]);
  });

  it("resposta sem temporadas devolve mapa vazio, sem estourar", () => {
    expect(mapaDeTemporadas(null)).toEqual([]);
    expect(mapaDeTemporadas([])).toEqual([]);
    expect(mapaDeTemporadas("nada")).toEqual([]);
    expect(mapaDeTemporadas([null, {}])).toEqual([]);
  });
});

const serie = (extra = {}) => ({
  id: 1396,
  name: "Breaking Bad",
  original_name: "Breaking Bad",
  overview: "Um professor de química descobre que tem câncer.",
  poster_path: "/bb.jpg",
  first_air_date: "2008-01-20",
  number_of_episodes: 62,
  status: "Ended",
  adult: false,
  seasons: [
    { season_number: 0, episode_count: 9 },
    { season_number: 1, episode_count: 7 },
    { season_number: 2, episode_count: 13 },
  ],
  external_ids: { imdb_id: "tt0903747" },
  ...extra,
});

describe("lerSerie", () => {
  it("lê o que o card e o formulário precisam", () => {
    const r = lerSerie(serie());
    expect(r).toMatchObject({
      titulo: "Breaking Bad",
      total: 62,
      aprox: false,
      pub: "finalizada",
      capa: "https://image.tmdb.org/t/p/w500/bb.jpg",
      ano: 2008,
      adulto: false,
    });
    expect(r.sinopse).toMatch(/professor de química/);
  });

  it("o mapa de temporadas vem pronto, sem digitar nada", () => {
    expect(lerSerie(serie()).temporadas).toEqual([
      { v: 1, de: 1, ate: 7 },
      { v: 2, de: 8, ate: 20 },
    ]);
  });

  // Sem o número oficial, o total sai da soma das temporadas — e aí é
  // aproximado, que é o que faz o app mostrar "~" antes do número.
  it("sem number_of_episodes, soma as temporadas e marca como aproximado", () => {
    const r = lerSerie(serie({ number_of_episodes: 0 }));
    expect(r.total).toBe(20);
    expect(r.aprox).toBe(true);
  });

  it("os ids saem como texto, do jeito que o catálogo exige", () => {
    expect(lerSerie(serie()).ids).toEqual({ tmdb: "1396", imdb: "tt0903747" });
  });

  it("cai no título original quando não há nome traduzido", () => {
    expect(lerSerie(serie({ name: "", original_name: "오징어 게임" })).titulo).toBe("오징어 게임");
  });

  it("resposta capenga devolve null em vez de estourar", () => {
    expect(lerSerie(null)).toBe(null);
    expect(lerSerie({})).toBe(null);
    expect(lerSerie({ id: 1 })).toBe(null);
  });
});

const filme = (extra = {}) => ({
  id: 372058,
  title: "Your Name.",
  original_title: "君の名は。",
  overview: "Dois adolescentes trocam de corpo.",
  poster_path: "/yn.jpg",
  release_date: "2016-08-26",
  runtime: 106,
  status: "Released",
  adult: false,
  imdb_id: "tt5311514",
  ...extra,
});

describe("lerFilme", () => {
  // A coluna `chapter` guarda MINUTOS quando o tipo é filme.
  it("o total de um filme é a duração em minutos", () => {
    const r = lerFilme(filme());
    expect(r.total).toBe(106);
    expect(r.pub).toBe("finalizada");
    expect(r.ano).toBe(2016);
  });

  it("filme sem duração cadastrada não inventa número", () => {
    expect(lerFilme(filme({ runtime: null })).total).toBe(0);
    expect(lerFilme(filme({ runtime: 0 })).total).toBe(0);
  });

  it("o imdb_id do filme vem solto, não dentro de external_ids", () => {
    expect(lerFilme(filme()).ids).toEqual({ tmdb: "372058", imdb: "tt5311514" });
  });

  it("filme não tem temporadas", () => {
    expect(lerFilme(filme()).temporadas).toEqual([]);
  });

  it("resposta capenga devolve null", () => {
    expect(lerFilme(null)).toBe(null);
    expect(lerFilme({ id: 1 })).toBe(null);
  });
});

// ---------- Resposta REAL, conferida no ar ----------
// Consulta de verdade à Edge Function publicada, em 2026. Vale mais que
// qualquer suposição tirada da documentação — e foi assim que a
// MangaUpdates nos ensinou, com o número certo escondido num campo de
// texto em vez do campo numérico.
const FRIENDS = {
  midia: "tv",
  id: 1668,
  name: "Friends",
  original_name: "Friends",
  title: null,
  original_title: null,
  overview:
    "Seis jovens são unidos por laços familiares, românticos e, principalmente, de amizade, enquanto tentam vingar em Nova York.",
  poster_path: "/oY3ck2Sdu8qsEWFnuiX2HEfr65k.jpg",
  first_air_date: "1994-09-22",
  release_date: null,
  status: "Ended",
  adult: false,
  number_of_episodes: 228,
  number_of_seasons: 10,
  seasons: [
    { season_number: 0, episode_count: 39, name: "Especiais" },
    { season_number: 1, episode_count: 24, name: "Temporada 1" },
    { season_number: 2, episode_count: 24, name: "Temporada 2" },
    { season_number: 3, episode_count: 25, name: "Temporada 3" },
    { season_number: 4, episode_count: 23, name: "Temporada 4" },
    { season_number: 5, episode_count: 23, name: "Temporada 5" },
    { season_number: 6, episode_count: 23, name: "Temporada 6" },
    { season_number: 7, episode_count: 23, name: "Temporada 7" },
    { season_number: 8, episode_count: 23, name: "Temporada 8" },
    { season_number: 9, episode_count: 23, name: "Temporada 9" },
    { season_number: 10, episode_count: 17, name: "Temporada 10" },
  ],
  external_ids: { imdb_id: "tt0108778" },
  runtime: null,
  imdb_id: null,
  // Os dois campos que só existem na versão republicada da função: os
  // gêneros por extenso (a busca só manda `genre_ids` numérico) e as
  // outras quatro opções da busca, que viram a lista de sugestões.
  genres: ["Comédia"],
  resultados: [
    {
      id: 1668,
      name: "Friends",
      original_name: "Friends",
      title: null,
      original_title: null,
      overview:
        "Seis jovens são unidos por laços familiares, românticos e, principalmente, de amizade, enquanto tentam vingar em Nova York.",
      poster_path: "/oY3ck2Sdu8qsEWFnuiX2HEfr65k.jpg",
      first_air_date: "1994-09-22",
      release_date: null,
      adult: false,
    },
    {
      id: 241609,
      name: "Seus Amigos e Vizinhos",
      original_name: "Your Friends & Neighbors",
      title: null,
      original_title: null,
      overview:
        "Quando o titã das finanças de repente se descobre divorciado e desempregado, ele começa a roubar de seus vizinhos ricos para manter seu padrão de vida.",
      poster_path: "/o5Vm3l82wzNSsvyr3lqNAUFJMQb.jpg",
      first_air_date: "2025-04-10",
      release_date: null,
      adult: false,
    },
    {
      id: 2304,
      name: "Thomas e Seus Amigos",
      original_name: "Thomas & Friends",
      title: null,
      original_title: null,
      overview:
        "Uma série de televisão infantil estadunidense-britânica baseada na série de livros The Railway Series.",
      poster_path: "/uLrK6UqD6JWUBuCK2JxkSgex6H0.jpg",
      first_air_date: "1984-10-09",
      release_date: null,
      adult: false,
    },
    {
      id: 4887,
      name: "Barney e Seus Amigos",
      original_name: "Barney & Friends",
      title: null,
      original_title: null,
      overview:
        "A série apresenta Barney, um dinossauro púrpura e verde de quase dois metros de altura.",
      poster_path: "/ijt54PA1pZ2ae68ODBk3vfWSKOe.jpg",
      first_air_date: "1992-04-06",
      release_date: null,
      adult: false,
    },
    {
      id: 4606,
      name: "Garfield e Seus Amigos",
      original_name: "Garfield and Friends",
      title: null,
      original_title: null,
      overview: "Jon Arbuckle é um solteirão convicto que está sempre metido em trapalhadas.",
      poster_path: "/77BdW2capfbFCzXz4t1Tx0jAm8x.jpg",
      first_air_date: "1988-09-17",
      release_date: null,
      adult: false,
    },
  ],
};

describe("Friends: a resposta que veio da função publicada", () => {
  it("lê o que o card mostra", () => {
    expect(lerSerie(FRIENDS)).toMatchObject({
      titulo: "Friends",
      total: 228,
      aprox: false,
      pub: "finalizada",
      ano: 1994,
      adulto: false,
      capa: "https://image.tmdb.org/t/p/w500/oY3ck2Sdu8qsEWFnuiX2HEfr65k.jpg",
    });
  });

  it("a sinopse vem em português, sem precisar traduzir nada", () => {
    expect(lerSerie(FRIENDS).sinopse).toMatch(/Seis jovens/);
  });

  // A suposição mais arriscada que eu tinha escrito, agora confirmada:
  // "Especiais" É a temporada 0, e tem 39 episódios. Sem tirá-la, a
  // primeira temporada começaria no episódio 40.
  it("os 39 Especiais não empurram a temporada 1", () => {
    const t = lerSerie(FRIENDS).temporadas;
    expect(t[0]).toEqual({ v: 1, de: 1, ate: 24 });
    expect(t.some((f) => f.v === 0)).toBe(false);
  });

  it("as dez temporadas viram faixas contínuas", () => {
    expect(lerSerie(FRIENDS).temporadas).toEqual([
      { v: 1, de: 1, ate: 24 },
      { v: 2, de: 25, ate: 48 },
      { v: 3, de: 49, ate: 73 },
      { v: 4, de: 74, ate: 96 },
      { v: 5, de: 97, ate: 119 },
      { v: 6, de: 120, ate: 142 },
      { v: 7, de: 143, ate: 165 },
      { v: 8, de: 166, ate: 188 },
      { v: 9, de: 189, ate: 211 },
      { v: 10, de: 212, ate: 228 },
    ]);
  });

  // As duas contas do TMDB fecham entre si: o `number_of_episodes`
  // oficial também exclui os especiais. Se um dia deixarem de fechar,
  // este teste avisa antes de o número errado chegar na estante.
  it("o fim do mapa bate com o total oficial", () => {
    const r = lerSerie(FRIENDS);
    expect(r.temporadas[r.temporadas.length - 1].ate).toBe(r.total);
  });

  it("os ids saem prontos para o catálogo canônico", () => {
    expect(lerSerie(FRIENDS).ids).toEqual({ tmdb: "1668", imdb: "tt0108778" });
  });

  // Em série o TMDB manda `runtime` e `imdb_id` nulos — eles são campos
  // de filme. O leitor de série não pode tropeçar neles.
  it("campos de filme vindo nulos não atrapalham", () => {
    expect(() => lerSerie(FRIENDS)).not.toThrow();
    expect(lerSerie(FRIENDS).total).toBe(228);
  });

  // O detalhe manda o gênero POR EXTENSO e em português; a busca só
  // manda `genre_ids` numérico, que não diz nada a ninguém. É por isso
  // que os gêneros só aparecem depois de escolher a obra.
  it("os gêneros vêm em português, prontos para virar tag", () => {
    expect(lerSerie(FRIENDS).generos).toEqual(["Comédia"]);
  });
});

// A lista de sugestões sai da MESMA requisição que trouxe o detalhe.
// "Friends" é o pior caso possível: quatro das cinco opções são séries
// infantis que só têm a palavra "Friends" no título original, e a certa
// vem em primeiro por relevância.
describe("Friends: as cinco opções da lista de sugestões", () => {
  const lista = lerLista(FRIENDS, "serie");

  it("são cinco, e a certa vem primeiro", () => {
    expect(lista).toHaveLength(5);
    expect(lista[0]).toMatchObject({ id: "1668", titulo: "Friends", ano: 1994 });
  });

  // Título traduzido é o que a pessoa reconhece na lista. Se o app
  // mostrasse `original_name`, "Seus Amigos e Vizinhos" apareceria como
  // "Your Friends & Neighbors".
  it("mostram o título em português, que é o que se reconhece", () => {
    expect(lista.map((s) => s.titulo)).toEqual([
      "Friends",
      "Seus Amigos e Vizinhos",
      "Thomas e Seus Amigos",
      "Barney e Seus Amigos",
      "Garfield e Seus Amigos",
    ]);
  });

  // A busca do TMDB não devolve contagem — só o detalhe tem. Escolher
  // uma dispara a segunda busca, que completa o número. É o mesmo
  // caminho do mangá em lançamento, que chega sem `lastChapter`.
  it("vêm sem contagem de propósito: quem escolher dispara a busca", () => {
    expect(lista.every((s) => s.total === 0)).toBe(true);
  });

  it("cada uma já traz o id do TMDB, para o vínculo com o catálogo", () => {
    expect(lista.map((s) => s.ids.tmdb)).toEqual(["1668", "241609", "2304", "4887", "4606"]);
  });

  it("e a capa montada, para o card não ficar cinza", () => {
    expect(lista[0].capa).toBe("https://image.tmdb.org/t/p/w500/oY3ck2Sdu8qsEWFnuiX2HEfr65k.jpg");
  });
});

// Também da função publicada, no mesmo dia. Filme tem uma forma
// DIFERENTE de série, e é bom que os dois estejam presos por teste.
const INTERESTELAR = {
  midia: "movie",
  id: 157336,
  name: null,
  original_name: null,
  title: "Interestelar",
  original_title: "Interstellar",
  overview:
    "As reservas naturais da Terra estão chegando ao fim e um grupo de astronautas recebe a missão de verificar possíveis planetas para receberem a população mundial.",
  poster_path: "/6ricSDD83BClJsFdGB6x7cMOMFQ.jpg",
  first_air_date: null,
  release_date: "2014-11-05",
  status: "Released",
  adult: false,
  number_of_episodes: null,
  number_of_seasons: null,
  seasons: [],
  external_ids: { imdb_id: null },
  runtime: 169,
  imdb_id: "tt0816692",
};

describe("Interestelar: a resposta de FILME que veio da função publicada", () => {
  it("o total é a duração em minutos, que é o que a coluna guarda", () => {
    expect(lerFilme(INTERESTELAR)).toMatchObject({
      titulo: "Interestelar",
      total: 169,
      pub: "finalizada",
      ano: 2014,
      adulto: false,
    });
  });

  // Melhor que o AniList, que só tem inglês e romaji: o TMDB devolve o
  // título em português e guarda o original em `original_title`.
  it("o título vem traduzido", () => {
    expect(lerFilme(INTERESTELAR).titulo).toBe("Interestelar");
    expect(lerFilme({ ...INTERESTELAR, title: null }).titulo).toBe("Interstellar");
  });

  // A diferença que obrigou o leitor a olhar nos dois lugares: em FILME
  // o imdb_id vem solto e o external_ids vem nulo. Em SÉRIE é o inverso.
  it("o imdb do filme está solto, e o external_ids vem nulo", () => {
    expect(lerFilme(INTERESTELAR).ids).toEqual({ tmdb: "157336", imdb: "tt0816692" });
  });

  it("filme não tem temporada nenhuma, e isso não é um erro", () => {
    expect(lerFilme(INTERESTELAR).temporadas).toEqual([]);
  });

  // Os campos de série vêm nulos aqui; o leitor de filme não pode
  // tropeçar neles.
  it("campos de série vindo nulos não atrapalham", () => {
    expect(() => lerFilme(INTERESTELAR)).not.toThrow();
  });
});
