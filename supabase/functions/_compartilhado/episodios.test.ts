import { describe, expect, it } from "vitest";
import {
  candidatosDoIndice,
  candidatosDoTrakt,
  chaveDoAmbiente,
  chaveDoPedidoDeEpisodio,
  consultarIndice,
  episodiosDasRespostas,
  gravarNoIndice,
  linhasDoIndice,
  normalizarTitulo,
  pedidoDeEpisodio,
  pedidoReverso,
  serieDoDetalhe,
  tipoDaSerie,
  tokenDaRequisicao,
  type Ambiente,
} from "./episodios";

const ambiente = (vars: Record<string, string>): Ambiente => ({
  get: (n) => vars[n],
});

function rede(status = 200, corpo: unknown = []) {
  const idas: { url: string; init?: RequestInit }[] = [];
  const fn = async (url: string, init?: RequestInit) => {
    idas.push({ url, init });
    return new Response(JSON.stringify(corpo), { status });
  };
  return { fn, idas };
}

// ---------- a chave tem de ser a MESMA do app ----------
// O índice grava `nome_pt_norm` aqui e o app pergunta com o `normalizar`
// de app-mobile/src/nucleo/tipos.ts. Uma divergência faz o índice
// guardar chaves que ninguém nunca procura.
describe("normalizarTitulo", () => {
  it.each([
    ["Velhos Conhecidos", "velhos conhecidos"],
    ["O Início da Jornada!", "o inicio da jornada"],
    ["  Ação — Parte 2 ", "acao parte 2"],
    ["The Journey's End", "the journey s end"],
    ["葬送のフリーレン", ""],
    [null, ""],
  ])("%s -> %s", (entrada, saida) => {
    expect(normalizarTitulo(entrada)).toBe(saida);
  });
});

describe("tipoDaSerie e serieDoDetalhe", () => {
  it("animação japonesa é anime", () => {
    expect(tipoDaSerie({ genres: [{ id: 16 }], origin_country: ["JP"] })).toBe(
      "anime",
    );
    expect(tipoDaSerie({ genres: [{ id: 16 }], original_language: "ja" })).toBe(
      "anime",
    );
  });

  it("live-action asiático é dorama, e animação ocidental é série", () => {
    expect(tipoDaSerie({ genres: [{ id: 18 }], origin_country: ["KR"] })).toBe(
      "dorama",
    );
    expect(tipoDaSerie({ genres: [{ id: 16 }], origin_country: ["US"] })).toBe(
      "serie",
    );
    expect(tipoDaSerie(null)).toBe("serie");
  });

  it("lê o nome pt-BR e o inglês das traduções", () => {
    expect(
      serieDoDetalhe({
        name: "A Casa do Dragão",
        original_name: "House of the Dragon",
        original_language: "en",
        translations: {
          translations: [
            { iso_639_1: "es", data: { name: "La Casa del Dragón" } },
            { iso_639_1: "en", data: { name: "House of the Dragon" } },
          ],
        },
        origin_country: ["US"],
      }),
    ).toEqual({
      nomePt: "A Casa do Dragão",
      nomeEn: "House of the Dragon",
      tipo: "serie",
    });
  });

  it("sem tradução em inglês usa o original quando ele é inglês; nome igual vira null", () => {
    expect(
      serieDoDetalhe({
        name: "Breaking Bad",
        original_name: "Breaking Bad",
        original_language: "en",
      }),
    ).toEqual({ nomePt: "Breaking Bad", nomeEn: null, tipo: "serie" });
    expect(
      serieDoDetalhe({
        name: "",
        original_name: "Round 6",
        translations: { translations: [] },
      }),
    ).toEqual({ nomePt: "Round 6", nomeEn: null, tipo: "serie" });
  });

  it("sem nome nenhum não há série", () => {
    expect(serieDoDetalhe({ name: "  " })).toBeNull();
    expect(serieDoDetalhe("x")).toBeNull();
  });
});

describe("linhasDoIndice", () => {
  const serie = {
    nomePt: "A Casa do Dragão",
    nomeEn: "House of the Dragon",
    tipo: "serie" as const,
  };
  const agora = new Date("2026-12-08T12:00:00Z");

  it("normaliza os títulos e descarta o que não tem chave", () => {
    const linhas = linhasDoIndice(
      "94997",
      1,
      serie,
      [
        {
          numero: 3,
          nomePt: "Segundo de Seu Nome",
          nomeEn: "Second of His Name",
          duracaoMin: 64,
        },
        { numero: 4, nomePt: "葬送", duracaoMin: null },
        { numero: 0, nomePt: "Zero", duracaoMin: 10 },
        { numero: 5, nomePt: "Sem Inglês", duracaoMin: -2 },
      ],
      agora,
    );
    expect(linhas).toEqual([
      {
        tmdb_id: "94997",
        temporada: 1,
        episodio: 3,
        serie_nome_pt: "A Casa do Dragão",
        serie_nome_en: "House of the Dragon",
        serie_tipo: "serie",
        nome_pt: "Segundo de Seu Nome",
        nome_pt_norm: "segundo de seu nome",
        nome_en: "Second of His Name",
        nome_en_norm: "second of his name",
        duracao_min: 64,
        atualizado_em: "2026-12-08T12:00:00.000Z",
      },
      expect.objectContaining({
        episodio: 5,
        nome_en: null,
        nome_en_norm: null,
        duracao_min: null,
      }),
    ]);
  });

  it("id ou temporada inválidos não geram linha", () => {
    expect(
      linhasDoIndice(
        "abc",
        1,
        serie,
        [{ numero: 1, nomePt: "A", duracaoMin: 1 }],
        agora,
      ),
    ).toEqual([]);
    expect(
      linhasDoIndice(
        "1",
        0,
        serie,
        [{ numero: 1, nomePt: "A", duracaoMin: 1 }],
        agora,
      ),
    ).toEqual([]);
  });
});

describe("os pedidos", () => {
  it("reversa: números opcionais, e número inválido recusa o pedido inteiro", () => {
    expect(
      pedidoReverso({
        titulo: "Velhos Conhecidos",
        temporada: 1,
        episodio: "3",
        duracaoMin: 52,
      }),
    ).toEqual({
      tituloNorm: "velhos conhecidos",
      temporada: 1,
      episodio: 3,
      duracaoMin: 52,
    });
    expect(pedidoReverso({ titulo: "X", temporada: "" })).toEqual({
      tituloNorm: "x",
      temporada: null,
      episodio: null,
      duracaoMin: null,
    });
    expect(pedidoReverso({ titulo: "X", temporada: 1.5 })).toEqual({
      invalido: true,
    });
    expect(pedidoReverso({ titulo: 42, episodio: -1 })).toEqual({
      invalido: true,
    });
    expect(pedidoReverso({})).toMatchObject({ tituloNorm: "" });
  });

  it("episódio do Trakt: chave de cache estável", () => {
    const p = pedidoDeEpisodio({ titulo: "  Pilot ", temporada: 1 });
    expect(p).toEqual({
      titulo: "Pilot",
      tituloNorm: "pilot",
      temporada: 1,
      episodio: null,
    });
    expect(
      chaveDoPedidoDeEpisodio(p as Exclude<typeof p, { invalido: true }>),
    ).toBe("ep:pilot:1:");
    expect(pedidoDeEpisodio({ titulo: "Pilot", episodio: "a" })).toEqual({
      invalido: true,
    });
    expect(pedidoDeEpisodio({})).toMatchObject({ titulo: "", tituloNorm: "" });
  });
});

describe("as respostas enxutas", () => {
  it("candidatosDoIndice mapeia as colunas e descarta linha torta", () => {
    expect(
      candidatosDoIndice([
        {
          tmdb_id: "94997",
          serie_nome_pt: "A Casa do Dragão",
          serie_nome_en: "House of the Dragon",
          serie_tipo: "serie",
          temporada: 1,
          episodio: 3,
          nome_pt: "Segundo de Seu Nome",
          nome_en: "Second of His Name",
          duracao_min: 64,
        },
        {
          tmdb_id: "1",
          serie_nome_pt: "S",
          serie_tipo: "outro",
          temporada: 1,
          episodio: 1,
          nome_pt: "E",
        },
        {
          tmdb_id: "2",
          serie_nome_pt: "S",
          temporada: "x",
          episodio: 1,
          nome_pt: "E",
        },
        {
          tmdb_id: 3,
          serie_nome_pt: "S",
          temporada: 1,
          episodio: 1,
          nome_pt: "E",
        },
      ]),
    ).toEqual([
      {
        tmdbId: "94997",
        serieNomePt: "A Casa do Dragão",
        serieNomeEn: "House of the Dragon",
        serieTipo: "serie",
        temporada: 1,
        episodio: 3,
        nomePt: "Segundo de Seu Nome",
        nomeEn: "Second of His Name",
        duracaoMin: 64,
      },
      expect.objectContaining({
        tmdbId: "1",
        serieTipo: "serie",
        nomeEn: null,
        duracaoMin: null,
      }),
    ]);
    expect(candidatosDoIndice({})).toEqual([]);
  });

  it("candidatosDoTrakt exige o id do TMDB e corta em 5", () => {
    const item = (tmdb: unknown, season = 1, number = 1) => ({
      type: "episode",
      score: 10,
      episode: { season, number, title: "Pilot", runtime: 58 },
      show: { title: "Breaking Bad", year: 2008, ids: { tmdb } },
    });
    expect(candidatosDoTrakt([item(1396)])).toEqual([
      {
        tmdbId: "1396",
        showTitle: "Breaking Bad",
        showYear: 2008,
        season: 1,
        number: 1,
        episodeTitle: "Pilot",
        runtime: 58,
      },
    ]);
    expect(
      candidatosDoTrakt([item(null), item(1, 0), item(2, 1, 0), item("x")]),
    ).toEqual([]);
    expect(
      candidatosDoTrakt(Array.from({ length: 8 }, (_, i) => item(i + 1))),
    ).toHaveLength(5);
    expect(
      candidatosDoTrakt([
        { episode: { season: 1, number: 2 }, show: { ids: { tmdb: "9" } } },
      ]),
    ).toEqual([
      {
        tmdbId: "9",
        showTitle: null,
        showYear: null,
        season: 1,
        number: 2,
        episodeTitle: null,
        runtime: null,
      },
    ]);
    expect(candidatosDoTrakt(null)).toEqual([]);
  });
});

describe("o PostgREST do projeto", () => {
  const linha = linhasDoIndice(
    "1",
    1,
    { nomePt: "S", nomeEn: null, tipo: "serie" },
    [{ numero: 1, nomePt: "E", duracaoMin: 30 }],
    new Date(0),
  );

  it("chaveDoAmbiente prefere a chave nova e cai na legada", () => {
    expect(
      chaveDoAmbiente(
        ambiente({ NOVA: '{"default":"sb_secret_x"}', VELHA: "jwt" }),
        "NOVA",
        "VELHA",
      ),
    ).toBe("sb_secret_x");
    expect(
      chaveDoAmbiente(
        ambiente({ NOVA: "{quebrado", VELHA: "jwt" }),
        "NOVA",
        "VELHA",
      ),
    ).toBe("jwt");
    expect(chaveDoAmbiente(ambiente({}), "NOVA", "VELHA")).toBeNull();
  });

  it("grava com a service_role e upsert pela chave primária", async () => {
    const r = rede(201);
    const ok = await gravarNoIndice(
      ambiente({
        SUPABASE_URL: "https://x.supabase.co/",
        SUPABASE_SERVICE_ROLE_KEY: "jwt-secreto",
      }),
      r.fn,
      linha,
    );
    expect(ok).toBe(true);
    expect(r.idas[0]!.url).toBe(
      "https://x.supabase.co/rest/v1/midias_episodios?on_conflict=tmdb_id,temporada,episodio",
    );
    const h = r.idas[0]!.init!.headers as Record<string, string>;
    expect(h.Authorization).toBe("Bearer jwt-secreto");
    expect(h.Prefer).toContain("merge-duplicates");
    expect(JSON.parse(String(r.idas[0]!.init!.body))).toHaveLength(1);
  });

  it("a chave secreta nova vai só no apikey", async () => {
    const r = rede(201);
    await gravarNoIndice(
      ambiente({
        SUPABASE_URL: "https://x",
        SUPABASE_SECRET_KEYS: '{"default":"sb_secret_y"}',
      }),
      r.fn,
      linha,
    );
    const h = r.idas[0]!.init!.headers as Record<string, string>;
    expect(h.apikey).toBe("sb_secret_y");
    expect(h.Authorization).toBeUndefined();
  });

  it("sem chave, sem linhas ou com a rede caída, não grava e não lança", async () => {
    const r = rede(201);
    expect(
      await gravarNoIndice(
        ambiente({ SUPABASE_URL: "https://x" }),
        r.fn,
        linha,
      ),
    ).toBe(false);
    expect(await gravarNoIndice(ambiente({}), r.fn, [])).toBe(false);
    expect(r.idas).toHaveLength(0);
    const quebrada = async () => {
      throw new Error("offline");
    };
    expect(
      await gravarNoIndice(
        ambiente({ SUPABASE_URL: "https://x", SUPABASE_SERVICE_ROLE_KEY: "k" }),
        quebrada,
        linha,
      ),
    ).toBe(false);
  });

  it("consulta pela RPC com a sessão de quem chamou", async () => {
    const r = rede(200, [
      {
        tmdb_id: "1",
        serie_nome_pt: "S",
        temporada: 1,
        episodio: 1,
        nome_pt: "E",
        duracao_min: 30,
      },
    ]);
    const env = ambiente({
      SUPABASE_URL: "https://x",
      SUPABASE_ANON_KEY: "anon",
    });
    const pedido = {
      tituloNorm: "e",
      temporada: 1,
      episodio: 1,
      duracaoMin: null,
    };
    const achados = await consultarIndice(env, r.fn, "token-da-sessao", pedido);
    expect(achados).toHaveLength(1);
    expect(r.idas[0]!.url).toBe(
      "https://x/rest/v1/rpc/buscar_episodio_reverso",
    );
    const h = r.idas[0]!.init!.headers as Record<string, string>;
    expect(h.Authorization).toBe("Bearer token-da-sessao");
    expect(h.apikey).toBe("anon");
    expect(JSON.parse(String(r.idas[0]!.init!.body))).toEqual({
      p_titulo_norm: "e",
      p_temporada: 1,
      p_episodio: 1,
      p_duracao_min: null,
    });
  });

  it("sem sessão de verdade, com erro ou sem rede, devolve null", async () => {
    const env = ambiente({
      SUPABASE_URL: "https://x",
      SUPABASE_ANON_KEY: "anon",
    });
    const pedido = {
      tituloNorm: "e",
      temporada: null,
      episodio: null,
      duracaoMin: null,
    };
    expect(await consultarIndice(env, rede().fn, null, pedido)).toBeNull();
    expect(
      await consultarIndice(env, rede().fn, "sb_publishable_x", pedido),
    ).toBeNull();
    expect(await consultarIndice(env, rede(401).fn, "t", pedido)).toBeNull();
    expect(
      await consultarIndice(ambiente({}), rede().fn, "t", pedido),
    ).toBeNull();
    const quebrada = async () => {
      throw new Error("offline");
    };
    expect(await consultarIndice(env, quebrada, "t", pedido)).toBeNull();
  });

  it("tokenDaRequisicao lê o Bearer", () => {
    const req = new Request("https://x", {
      headers: { Authorization: "Bearer abc" },
    });
    expect(tokenDaRequisicao(req)).toBe("abc");
    expect(tokenDaRequisicao(new Request("https://x"))).toBeNull();
  });
});

describe("busca aproximada no índice", () => {
  const env = ambiente({
    SUPABASE_URL: "https://x",
    SUPABASE_ANON_KEY: "anon",
  });

  it("chama a RPC aproximada e lê a semelhança", async () => {
    const r = rede(200, [
      {
        tmdb_id: "70523",
        serie_nome_pt: "Dark",
        temporada: 1,
        episodio: 4,
        nome_pt: "Vidas Dúplices",
        duracao_min: 51,
        semelhanca: 0.52,
      },
    ]);
    const pedido = {
      tituloNorm: "vidas duplas",
      temporada: 1,
      episodio: 4,
      duracaoMin: 50,
    };
    const achados = await consultarIndice(env, r.fn, "t", pedido, true);
    expect(r.idas[0]!.url).toBe(
      "https://x/rest/v1/rpc/buscar_episodio_reverso_aproximado",
    );
    expect(achados).toEqual([
      expect.objectContaining({ tmdbId: "70523", semelhanca: 0.52 }),
    ]);
  });

  it("sem temporada ou episódio nem pergunta", async () => {
    const r = rede(200, []);
    const pedido = {
      tituloNorm: "vidas duplas",
      temporada: null,
      episodio: 4,
      duracaoMin: 50,
    };
    expect(await consultarIndice(env, r.fn, "t", pedido, true)).toEqual([]);
    expect(r.idas).toHaveLength(0);
  });

  it("a busca exata não traz semelhança", () => {
    const [c] = candidatosDoIndice([
      {
        tmdb_id: "1",
        serie_nome_pt: "S",
        temporada: 1,
        episodio: 1,
        nome_pt: "E",
      },
    ]);
    expect(c).not.toHaveProperty("semelhanca");
  });
});

describe("episodiosDasRespostas", () => {
  it("junta pt-BR e en-US, e guarda o inglês só quando difere", () => {
    const pt = {
      episodes: [
        { episode_number: 1, name: "Segredos", runtime: 51.4 },
        { episode_number: 2, name: "Mentiras", runtime: 0 },
        { episode_number: 0, name: "Especial" },
        { episode_number: 3, name: "" },
      ],
    };
    const en = {
      episodes: [
        { episode_number: 1, name: "Secrets" },
        { episode_number: 2, name: "Mentiras" },
      ],
    };
    expect(episodiosDasRespostas(pt, en)).toEqual([
      { numero: 1, nomePt: "Segredos", nomeEn: "Secrets", duracaoMin: 51 },
      { numero: 2, nomePt: "Mentiras", duracaoMin: null },
    ]);
  });

  it("sem en-US, só pt-BR; resposta torta, nada", () => {
    expect(
      episodiosDasRespostas(
        { episodes: [{ episode_number: 1, name: "A" }] },
        null,
      ),
    ).toEqual([{ numero: 1, nomePt: "A", duracaoMin: null }]);
    expect(episodiosDasRespostas(null, null)).toEqual([]);
    expect(episodiosDasRespostas({ episodes: "x" }, undefined)).toEqual([]);
  });
});
