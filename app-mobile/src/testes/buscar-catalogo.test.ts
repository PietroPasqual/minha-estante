import { NOMES_DE_TIPO, type NomeDeTipo } from "@/nucleo/tipos";
import type { SugestaoComNota } from "@/nucleo/catalogo/mesclar";
import {
  CLASSIFICACAO_DESCOBERTA,
  FONTES,
  MINIMO_DE_LETRAS,
  QUANTAS_SUGESTOES,
  buscarComPrazo,
  buscarSugestoes,
  buscarSugestoesComAviso,
  combinaOFormato,
  fonteDe,
  porteiroAniList,
  porteiroOpenLibrary,
  semContagemAlheia,
  type Ambiente,
  type Cache,
} from "@/recursos/catalogo/buscar";

type Chamada = { nome: string; corpo: Record<string, unknown> };
type Ida = { url: string; corpo: unknown };

const resposta = (corpo: unknown, status = 200, cabecalhos: Record<string, string> = {}) =>
  ({
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (k: string) => cabecalhos[k] ?? null },
    json: async () => corpo,
  }) as unknown as Response;

// O dublê roteia por URL e por nome de função: mangá e livro chamam DUAS
// fontes em paralelo, e um dublê que respondesse a mesma coisa às duas
// esconderia justamente o que a mescla faz.
function ambiente(
  respostas: {
    funcoes?: Record<string, { data?: unknown; error?: unknown } | (() => never)>;
    anilist?: Response;
    openlibrary?: Response;
  } = {}
): Ambiente & { chamadas: Chamada[]; idas: Ida[] } {
  const chamadas: Chamada[] = [];
  const idas: Ida[] = [];
  return {
    chamadas,
    idas,
    agora: () => 1_000_000,
    async invocar(nome, corpo) {
      chamadas.push({ nome, corpo });
      const r = respostas.funcoes?.[nome];
      if (typeof r === "function") r();
      const corpoDaResposta = (r ?? {}) as { data?: unknown; error?: unknown };
      return { data: corpoDaResposta.data ?? null, error: corpoDaResposta.error ?? null };
    },
    buscar: (async (url: string, opcoes: RequestInit = {}) => {
      idas.push({ url: String(url), corpo: opcoes.body });
      if (String(url).includes("anilist")) return respostas.anilist ?? resposta({ data: null });
      return respostas.openlibrary ?? resposta({ docs: [] });
    }) as unknown as typeof fetch,
  };
}

const DO_TMDB = {
  resultados: [
    { id: 1396, name: "Breaking Bad", poster_path: "/a.jpg", first_air_date: "2008-01-20" },
  ],
};

const DO_MANGADEX = {
  data: [
    {
      id: "md-1",
      attributes: {
        title: { "ko-ro": "Na Honjaman Level Up" },
        altTitles: [{ en: "Solo Leveling" }],
        status: "completed",
        lastChapter: "201",
        contentRating: "safe",
        year: 2016,
        description: { "pt-br": "Dez anos atrás." },
        tags: [{ attributes: { group: "genre", name: { en: "Action" } } }],
        links: { al: "105398" },
      },
      relationships: [{ type: "cover_art", attributes: { fileName: "capa.jpg" } }],
    },
  ],
};

const doAniList = (media: unknown[]) => resposta({ data: { Page: { media } } });

const MEDIA_MANGA = {
  id: 105398,
  title: { english: "Solo Leveling", romaji: "Ore dake Level Up na Ken" },
  status: "FINISHED",
  chapters: 201,
  format: "MANGA",
  isAdult: false,
  coverImage: { large: "https://s4.anilist.co/x.jpg" },
  averageScore: 84,
};

const MEDIA_NOVEL = { ...MEDIA_MANGA, id: 2, format: "NOVEL", title: { english: "Uma novel" } };
const MEDIA_SEM_FORMATO = {
  ...MEDIA_MANGA,
  id: 3,
  format: null,
  title: { english: "Sem formato" },
};

beforeEach(() => {
  porteiroOpenLibrary.liberar();
  porteiroAniList.liberar();
});

// ---------- a lista de sugestões é onde aparece obra que ninguém pediu ----------
// Quem digita três letras não pediu capa pornográfica. O primeiro portão é
// a consulta; o segundo é o filtro na volta.
describe("os dois portões do adulto", () => {
  it("o MangaDex é consultado só até `suggestive`", async () => {
    const a = ambiente({ funcoes: { "buscar-mangadex": { data: DO_MANGADEX } } });
    await buscarSugestoes("solo leveling", "manga", a);

    const path = String(a.chamadas.find((c) => c.nome === "buscar-mangadex")?.corpo.path);
    expect(path).toContain(CLASSIFICACAO_DESCOBERTA);
    expect(path).not.toContain("pornographic");
    expect(path).not.toContain("erotica");
  });

  it("o AniList é consultado com isAdult: false, na própria consulta", async () => {
    const a = ambiente({ anilist: doAniList([MEDIA_MANGA]) });
    await buscarSugestoes("solo leveling", "anime", a);

    expect(String(a.idas[0]?.corpo)).toContain("isAdult: false");
  });

  // O segundo portão: a mescla junta por id, e um item pode entrar pela
  // lista de um catálogo carregando o `adulto` do outro.
  it("o que passar pela consulta ainda é barrado na volta", async () => {
    const adulta = {
      data: [
        {
          ...DO_MANGADEX.data[0],
          id: "md-adulta",
          attributes: { ...DO_MANGADEX.data[0]?.attributes, contentRating: "pornographic" },
        },
      ],
    };
    const a = ambiente({ funcoes: { "buscar-mangadex": { data: adulta } } });
    expect(await buscarSugestoes("qualquer coisa", "manga", a)).toEqual([]);
  });

  it("e o TMDB também — `adult` dele é lido e filtrado", async () => {
    const comAdulta = {
      resultados: [{ id: 9, name: "Nada disso", poster_path: null, adult: true }],
    };
    const a = ambiente({ funcoes: { "buscar-tmdb": { data: comAdulta } } });
    expect(await buscarSugestoes("nada disso", "serie", a)).toEqual([]);
  });
});

describe("onde procurar cada tipo", () => {
  it("todo tipo do app está na tabela", () => {
    expect(Object.keys(FONTES).sort()).toEqual([...NOMES_DE_TIPO].sort());
  });

  it("tipo desconhecido cai em mangá, como o tipoDe", () => {
    expect(fonteDe("nao-existe" as NomeDeTipo)).toBe(FONTES.manga);
  });

  it("anime não usa TMDB de propósito", () => {
    expect(FONTES.anime.tmdb).toBe(false);
    expect(FONTES.anime.anilist).toBe("ANIME");
  });

  it("filme conta duração, e os outros contam episódio ou capítulo", () => {
    expect(FONTES.filme.campo).toBe("duration");
    expect(FONTES.serie.campo).toBe("episodes");
    expect(FONTES.manga.campo).toBe("chapters");
  });

  // ---------- a assimetria não é acidente ----------
  // "Não sei o formato" pode ficar na prateleira larga; não pode ser
  // PROMOVIDO para a estreita, senão mangá volta para a lista de livro.
  it("formato ausente entra em mangá e não entra em livro", () => {
    expect(combinaOFormato({ format: null }, FONTES.manga)).toBe(true);
    expect(combinaOFormato({ format: null }, FONTES.livro)).toBe(false);
  });

  it("novel fica fora de mangá e dentro de livro", () => {
    expect(combinaOFormato({ format: "NOVEL" }, FONTES.manga)).toBe(false);
    expect(combinaOFormato({ format: "NOVEL" }, FONTES.livro)).toBe(true);
  });

  it("o corte por formato acontece de verdade na busca de mangá", async () => {
    const a = ambiente({ anilist: doAniList([MEDIA_MANGA, MEDIA_NOVEL, MEDIA_SEM_FORMATO]) });
    const achadas = await buscarSugestoes("solo", "manga", a);
    expect(achadas.map((s) => s.titulo)).toEqual(["Solo Leveling", "Sem formato"]);
  });

  it("e na de livro, do outro lado", async () => {
    const a = ambiente({ anilist: doAniList([MEDIA_MANGA, MEDIA_NOVEL, MEDIA_SEM_FORMATO]) });
    const achadas = await buscarSugestoes("solo", "livro", a);
    expect(achadas.map((s) => s.titulo)).toEqual(["Uma novel"]);
  });
});

// ---------- livro conta PÁGINA, e o AniList conta CAPÍTULO ----------
// A mescla resolve `total` pela maior das duas, o que compararia página com
// capítulo e deixaria vencer o número maior, não o certo.
describe("a contagem alheia", () => {
  it("o AniList entra sem total em livro", () => {
    expect(semContagemAlheia([{ total: 201 }], "livro")).toEqual([{ total: 0 }]);
  });

  it("e com total em todo o resto", () => {
    for (const tipo of NOMES_DE_TIPO.filter((t) => t !== "livro")) {
      expect(semContagemAlheia([{ total: 201 }], tipo)).toEqual([{ total: 201 }]);
    }
  });

  it("na busca de livro o número do AniList não aparece", async () => {
    const a = ambiente({ anilist: doAniList([MEDIA_NOVEL]) });
    expect((await buscarSugestoes("uma novel", "livro", a))[0]?.total).toBe(0);
  });
});

// ---------- em cascata a segunda fonte nunca era consultada ----------
// E a lista ficava com os defeitos da primeira mesmo quando a outra sabia
// responder melhor.
describe("mangá pergunta às duas e junta", () => {
  it("as duas são consultadas, mesmo quando a primeira responde", async () => {
    const a = ambiente({
      funcoes: { "buscar-mangadex": { data: DO_MANGADEX } },
      anilist: doAniList([MEDIA_MANGA]),
    });
    await buscarSugestoes("solo leveling", "manga", a);

    expect(a.chamadas.map((c) => c.nome)).toEqual(["buscar-mangadex"]);
    expect(a.idas.map((i) => i.url)).toEqual(["https://graphql.anilist.co"]);
  });

  it("a obra que está nas duas vira UMA, com o melhor de cada", async () => {
    const a = ambiente({
      funcoes: { "buscar-mangadex": { data: DO_MANGADEX } },
      anilist: doAniList([MEDIA_MANGA]),
    });
    const achadas = await buscarSugestoes("solo leveling", "manga", a);

    expect(achadas).toHaveLength(1);
    // o título do MangaDex é o que a pessoa reconhece, e ele veio primeiro
    expect(achadas[0]?.titulo).toBe("Solo Leveling");
    // a capa do mangadex.org é um cartão de aviso fora do domínio dele
    expect(achadas[0]?.capa).toBe("https://s4.anilist.co/x.jpg");
    expect(achadas[0]?.ids).toMatchObject({ mangadex: "md-1", anilist: "105398" });
  });

  it("com o MangaDex fora do ar, o AniList sozinho responde", async () => {
    const a = ambiente({
      funcoes: {
        "buscar-mangadex": () => {
          throw new Error("function not found");
        },
      },
      anilist: doAniList([MEDIA_MANGA]),
    });
    expect((await buscarSugestoes("solo", "manga", a)).map((s) => s.titulo)).toEqual([
      "Solo Leveling",
    ]);
  });
});

// ---------- o TMDB sem chave cai para o AniList ----------
// É o que fecha o buraco do passo anterior: sem a chave cadastrada, série,
// dorama e filme ficavam mudos.
describe("série, dorama e filme", () => {
  it("o TMDB responde e o AniList nem é consultado", async () => {
    const a = ambiente({ funcoes: { "buscar-tmdb": { data: DO_TMDB } } });
    const achadas = await buscarSugestoes("breaking bad", "serie", a);

    expect(achadas.map((s) => s.titulo)).toEqual(["Breaking Bad"]);
    expect(a.idas).toEqual([]);
  });

  it.each([
    ["sem a chave cadastrada", { semChave: true }],
    ["com a cota estourada", { limite: true }],
    ["sem resultado", { vazio: true }],
    ["com erro da função", { erro: "qualquer" }],
  ])("%s, a busca cai para o AniList", async (_nome, corpo) => {
    const a = ambiente({
      funcoes: { "buscar-tmdb": { data: corpo } },
      anilist: doAniList([{ ...MEDIA_MANGA, title: { english: "Do AniList" } }]),
    });
    expect((await buscarSugestoes("qualquer", "serie", a)).map((s) => s.titulo)).toEqual([
      "Do AniList",
    ]);
  });
});

describe("a Open Library", () => {
  it("pede só os campos que o app usa, e escapa o termo", async () => {
    const a = ambiente({ openlibrary: resposta({ docs: [] }) });
    await buscarSugestoes("tom & jerry", "livro", a);

    const url = a.idas.find((i) => i.url.includes("openlibrary"))?.url ?? "";
    expect(url).toContain("q=tom%20%26%20jerry");
    expect(url).toContain(`limit=${QUANTAS_SUGESTOES}`);
    expect(url).toContain("number_of_pages_median");
    expect(url).not.toContain("*");
  });

  it("junta com o AniList por TÍTULO — os dois catálogos não têm id em comum", async () => {
    const a = ambiente({
      openlibrary: resposta({
        docs: [{ key: "/works/OL1W", title: "Solo Leveling", number_of_pages_median: 0 }],
      }),
      anilist: doAniList([{ ...MEDIA_NOVEL, title: { english: "Solo Leveling" } }]),
    });
    const achadas = await buscarSugestoes("solo leveling", "livro", a);

    expect(achadas).toHaveLength(1);
    expect(achadas[0]?.ids).toMatchObject({ openlibrary: "OL1W", anilist: "2" });
  });
});

describe("o limite de requisição", () => {
  it("um 429 do AniList fecha a porta, e a segunda busca não sai", async () => {
    const a = ambiente({ anilist: resposta(null, 429, { "Retry-After": "120" }) });

    await buscarSugestoes("solo", "anime", a);
    await buscarSugestoes("solo", "anime", a);

    expect(a.idas).toHaveLength(1);
    expect(porteiroAniList.espera(1_000_000)).toBe(120);
  });

  it("o porteiro do AniList e o da Open Library são separados", async () => {
    const a = ambiente({ anilist: resposta(null, 429, { "Retry-After": "120" }) });
    await buscarSugestoes("solo", "anime", a);

    expect(porteiroAniList.barrado(1_000_000)).toBe(true);
    expect(porteiroOpenLibrary.barrado(1_000_000)).toBe(false);
  });
});

describe("o que nem sai do app", () => {
  it("termo com menos de três letras não vira requisição", async () => {
    const a = ambiente({ funcoes: { "buscar-mangadex": { data: DO_MANGADEX } } });
    expect(await buscarSugestoes("so", "manga", a)).toEqual([]);
    expect(await buscarSugestoes("   ", "manga", a)).toEqual([]);
    expect(a.chamadas).toEqual([]);
    expect(a.idas).toEqual([]);
    expect(MINIMO_DE_LETRAS).toBe(3);
  });
});

describe("o prazo da requisição", () => {
  it("aborta quando o tempo passa", async () => {
    const buscar = ((_url: string, opcoes: RequestInit) =>
      new Promise<Response>((_resolver, rejeitar) => {
        opcoes.signal?.addEventListener("abort", () => rejeitar(new Error("abortado")));
      })) as unknown as typeof fetch;

    await expect(buscarComPrazo("https://exemplo", 10, {}, buscar)).rejects.toThrow("abortado");
  });

  it("resposta rápida não é abortada", async () => {
    const buscar = (async () => resposta({ ok: 1 })) as unknown as typeof fetch;
    await expect(buscarComPrazo("https://exemplo", 1000, {}, buscar)).resolves.toBeTruthy();
  });
});

// ---------- o cache fica por fora, e o filtro por fora dele ----------
// O cache do aparelho guarda a resposta ANTIGA. Uma versão futura que
// apertasse a regra do adulto encontraria no banco listas montadas pela
// regra velha — e o cache as devolveria sem ir à rede. Por isso o que se
// guarda é a lista como a rede a devolveu, e o filtro envolve o cache.
describe("o cache de busca", () => {
  function cacheFalso(guardado: SugestaoComNota[] | null = null) {
    const gravadas: { termo: string; lista: SugestaoComNota[] }[] = [];
    let lido = 0;
    const cache: Cache = {
      async ler() {
        lido += 1;
        return guardado;
      },
      async gravar(termo, _tipo, _limite, lista) {
        gravadas.push({ termo, lista: [...lista] });
        return true;
      },
    };
    return { cache, gravadas, vezesLido: () => lido };
  }

  it("achando no cache, a rede não é tocada", async () => {
    const { cache } = cacheFalso([
      {
        id: "x",
        titulo: "Do cache",
        total: 7,
        pub: "lancamento",
        capa: null,
        ano: null,
        sinopse: "",
        generos: [],
        altTitles: [],
        adulto: false,
        ids: {},
      },
    ]);
    const a = { ...ambiente({ funcoes: { "buscar-mangadex": { data: DO_MANGADEX } } }), cache };
    const achadas = await buscarSugestoes("solo leveling", "manga", a);

    expect(achadas.map((s) => s.titulo)).toEqual(["Do cache"]);
    expect(a.chamadas).toEqual([]);
    expect(a.idas).toEqual([]);
  });

  it("não achando, a busca acontece e o resultado é guardado", async () => {
    const { cache, gravadas } = cacheFalso(null);
    const a = { ...ambiente({ funcoes: { "buscar-mangadex": { data: DO_MANGADEX } } }), cache };
    await buscarSugestoes("solo leveling", "manga", a);

    expect(a.chamadas.map((c) => c.nome)).toEqual(["buscar-mangadex"]);
    expect(gravadas).toHaveLength(1);
    expect(gravadas[0]?.termo).toBe("solo leveling");
  });

  // O TESTE DESTE PASSO. Uma entrada guardada por uma versão sem o portão
  // continuaria passando se o filtro morasse dentro do cache.
  it("obra adulta guardada no cache ainda é barrada na saída", async () => {
    const { cache } = cacheFalso([
      {
        id: "velha",
        titulo: "Guardada por uma versão sem portão",
        total: 0,
        pub: "lancamento",
        capa: null,
        ano: null,
        sinopse: "",
        generos: [],
        altTitles: [],
        adulto: true,
        ids: {},
      },
    ]);
    const a = { ...ambiente(), cache };
    expect(await buscarSugestoes("qualquer coisa", "manga", a)).toEqual([]);
  });

  it("o que se guarda é a lista da REDE, e não a já filtrada", async () => {
    const comAdulta = {
      data: [
        {
          ...DO_MANGADEX.data[0],
          id: "md-adulta",
          attributes: { ...DO_MANGADEX.data[0]?.attributes, contentRating: "pornographic" },
        },
      ],
    };
    const { cache, gravadas } = cacheFalso(null);
    const a = { ...ambiente({ funcoes: { "buscar-mangadex": { data: comAdulta } } }), cache };

    expect(await buscarSugestoes("qualquer coisa", "manga", a)).toEqual([]);
    expect(gravadas[0]?.lista.map((s) => s.adulto)).toEqual([true]);
  });

  it("termo curto não chega nem ao cache", async () => {
    const { cache, vezesLido } = cacheFalso(null);
    const a = { ...ambiente(), cache };
    await buscarSugestoes("so", "manga", a);
    expect(vezesLido()).toBe(0);
  });

  // Falha do cache nunca impede uma busca: o pior caso é a busca de sempre.
  it("cache que estoura ao ler não derruba a busca", async () => {
    const cache: Cache = {
      async ler() {
        throw new Error("banco travado");
      },
      async gravar() {
        return true;
      },
    };
    const a = { ...ambiente({ funcoes: { "buscar-mangadex": { data: DO_MANGADEX } } }), cache };
    expect((await buscarSugestoes("solo leveling", "manga", a)).length).toBeGreaterThan(0);
  });

  it("cache que estoura ao gravar não derruba a busca", async () => {
    const cache: Cache = {
      async ler() {
        return null;
      },
      async gravar() {
        throw new Error("disco cheio");
      },
    };
    const a = { ...ambiente({ funcoes: { "buscar-mangadex": { data: DO_MANGADEX } } }), cache };
    expect((await buscarSugestoes("solo leveling", "manga", a)).length).toBeGreaterThan(0);
  });

  it("sem cache nenhum a busca funciona igual", async () => {
    const a = ambiente({ funcoes: { "buscar-mangadex": { data: DO_MANGADEX } } });
    expect((await buscarSugestoes("solo leveling", "manga", a)).length).toBeGreaterThan(0);
  });
});

// ---------- "não achei" não é "não respondeu" ----------
// A Nova obra diz uma coisa ou outra, como o site. `falhou` só quando
// NENHUMA fonte perguntada respondeu: uma que olhou e não achou basta.
describe("a busca que diz se o catálogo respondeu", () => {
  const fora = () => {
    throw new Error("fora do ar");
  };

  it("mangá: MangaDex e AniList fora do ar é falha", async () => {
    const a = ambiente({ funcoes: { "buscar-mangadex": fora }, anilist: resposta({}, 503) });
    expect(await buscarSugestoesComAviso("berserk", "manga", a)).toEqual({
      lista: [],
      falhou: true,
    });
  });

  it("mangá: o AniList olhou e não achou, então é 'não achei'", async () => {
    const a = ambiente({ funcoes: { "buscar-mangadex": fora }, anilist: doAniList([]) });
    expect(await buscarSugestoesComAviso("xyzw", "manga", a)).toEqual({
      lista: [],
      falhou: false,
    });
  });

  it("livro: Open Library e AniList fora do ar é falha", async () => {
    const a = ambiente({ openlibrary: resposta({}, 503), anilist: resposta({}, 500) });
    expect((await buscarSugestoesComAviso("dom casmurro", "livro", a)).falhou).toBe(true);
  });

  it("série: TMDB com erro e AniList fora do ar é falha", async () => {
    const a = ambiente({
      funcoes: { "buscar-tmdb": { data: { erro: "qualquer" } } },
      anilist: resposta({}, 500),
    });
    expect((await buscarSugestoesComAviso("cavaleiro da lua", "serie", a)).falhou).toBe(true);
  });

  it("série: o TMDB olhou e não achou, e o AniList também — 'não achei'", async () => {
    const a = ambiente({
      funcoes: { "buscar-tmdb": { data: { vazio: true } } },
      anilist: doAniList([]),
    });
    expect((await buscarSugestoesComAviso("xyzw", "filme", a)).falhou).toBe(false);
  });

  it("o TMDB sem chave não conta: só o AniList decide", async () => {
    const semChave = { "buscar-tmdb": { data: { semChave: true } } };
    const caiu = ambiente({ funcoes: semChave, anilist: resposta({}, 500) });
    expect((await buscarSugestoesComAviso("xyzw", "dorama", caiu)).falhou).toBe(true);
    const olhou = ambiente({ funcoes: semChave, anilist: doAniList([]) });
    expect((await buscarSugestoesComAviso("xyzw", "dorama", olhou)).falhou).toBe(false);
  });

  it("anime: o AniList pedindo pausa (429) é falha", async () => {
    const a = ambiente({ anilist: resposta({}, 429, { "Retry-After": "30" }) });
    expect((await buscarSugestoesComAviso("frieren", "anime", a)).falhou).toBe(true);
    // e, com a porta fechada, a próxima nem sai — e continua sendo falha
    expect((await buscarSugestoesComAviso("frieren", "anime", a)).falhou).toBe(true);
  });

  it("achou alguma coisa: não é falha, mesmo com uma fonte fora", async () => {
    const a = ambiente({ funcoes: { "buscar-mangadex": fora }, anilist: doAniList([MEDIA_MANGA]) });
    const r = await buscarSugestoesComAviso("solo", "manga", a);
    expect(r.falhou).toBe(false);
    expect(r.lista.map((s) => s.titulo)).toEqual(["Solo Leveling"]);
  });
});
