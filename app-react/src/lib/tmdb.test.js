import { describe, it, expect } from "vitest";
import { estadoDe, capaDe, mapaDeTemporadas, lerSerie, lerFilme } from "./tmdb";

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
    expect(mapaDeTemporadas([
      { season_number: 1, episode_count: 12 },
      { season_number: 2, episode_count: 12 },
      { season_number: 3, episode_count: 10 },
    ])).toEqual([
      { v: 1, de: 1, ate: 12 },
      { v: 2, de: 13, ate: 24 },
      { v: 3, de: 25, ate: 34 },
    ]);
  });

  // `season_number: 0` é "Especiais" no TMDB. Entraria como temporada
  // zero na frente da primeira e empurraria toda a numeração.
  it("Especiais (temporada 0) fica de fora", () => {
    expect(mapaDeTemporadas([
      { season_number: 0, episode_count: 5 },
      { season_number: 1, episode_count: 12 },
    ])).toEqual([{ v: 1, de: 1, ate: 12 }]);
  });

  // Temporada anunciada e ainda não exibida vem com episode_count 0; uma
  // faixa vazia bagunçaria a contagem de todas as seguintes.
  it("temporada ainda sem episódio não entra", () => {
    expect(mapaDeTemporadas([
      { season_number: 1, episode_count: 8 },
      { season_number: 2, episode_count: 0 },
    ])).toEqual([{ v: 1, de: 1, ate: 8 }]);
  });

  it("temporadas fora de ordem são ordenadas antes de somar", () => {
    expect(mapaDeTemporadas([
      { season_number: 2, episode_count: 10 },
      { season_number: 1, episode_count: 6 },
    ])).toEqual([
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
