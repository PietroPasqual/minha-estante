import type { SugestaoComNota } from "@/nucleo/catalogo/mesclar";
import { porteiroAniList, type Ambiente, type Cache } from "@/recursos/catalogo/buscar";
import {
  esperaDoAniList,
  idsDoAniList,
  parecidasCom,
  popularesPorGenero,
  popularesPorGeneroTmdb,
} from "@/recursos/descobrir/recomendar";
import type { FonteDaDescoberta, Resposta } from "@/recursos/descobrir/servico";

// ---------- as perguntas do "Para você" (ADR 0033) ----------
const resposta = (corpo: unknown, status = 200, cabecalhos: Record<string, string> = {}) =>
  ({
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (k: string) => cabecalhos[k] ?? null },
    json: async () => corpo,
  }) as unknown as Response;

type Ida = { query: string; variables: Record<string, unknown> };

function ambiente(
  respostas: (ida: Ida) => Response | Promise<Response>,
  extra: Partial<Ambiente> = {}
): Ambiente & { idas: Ida[]; chamadas: { nome: string; corpo: Record<string, unknown> }[] } {
  const idas: Ida[] = [];
  const chamadas: { nome: string; corpo: Record<string, unknown> }[] = [];
  return {
    idas,
    chamadas,
    agora: () => 1_000_000,
    async invocar(nome, corpo) {
      chamadas.push({ nome, corpo });
      return { data: null, error: null };
    },
    buscar: (async (_url: string, opcoes: RequestInit = {}) => {
      const ida = JSON.parse(String(opcoes.body)) as Ida;
      idas.push(ida);
      return respostas(ida);
    }) as unknown as typeof fetch,
    ...extra,
  };
}

const media = (id: number, titulo: string, extra: Record<string, unknown> = {}) => ({
  id,
  title: { english: titulo, romaji: titulo },
  chapters: 100,
  episodes: 24,
  status: "RELEASING",
  averageScore: 85,
  genres: ["Fantasy"],
  coverImage: { large: `https://capa/${id}` },
  ...extra,
});

const pagina = (lista: unknown[]) => resposta({ data: { Page: { media: lista } } });

beforeEach(() => porteiroAniList.liberar());

describe("por gênero, no AniList", () => {
  it("bem avaliadas COM público, no formato do tipo, na página pedida", async () => {
    const amb = ambiente(() =>
      pagina([media(1, "Frieren"), media(2, "Adulta", { isAdult: true }), media(3, "")])
    );
    const lista = await popularesPorGenero("Fantasy", "manga", 12, 2, amb);
    expect(lista.map((s) => s.titulo)).toEqual(["Frieren"]);
    expect(lista[0]?.nota).toBe(8.5);
    const [ida] = amb.idas;
    expect(ida?.variables).toEqual({ g: "Fantasy", t: "MANGA", n: 12, p: 2 });
    expect(ida?.query).toContain("sort: SCORE_DESC, isAdult: false");
    expect(ida?.query).toContain("format_not_in: [NOVEL]");
    expect(ida?.query).toContain("popularity_greater: 1000");
    // com resposta, o piso não desiste
    expect(amb.idas).toHaveLength(1);
  });

  it("o piso que devolve NADA desiste uma vez, sem ele", async () => {
    const amb = ambiente((ida) =>
      ida.query.includes("popularity_greater") ? pagina([]) : pagina([media(1, "Pequena")])
    );
    const lista = await popularesPorGenero("Mecha", "livro", 12, 1, amb);
    expect(lista.map((s) => s.titulo)).toEqual(["Pequena"]);
    expect(amb.idas).toHaveLength(2);
    expect(amb.idas[1]?.query).not.toContain("popularity_greater");
    // livro: a inclusão do formato, e o total do AniList (capítulo) cala
    expect(amb.idas[0]?.query).toContain("format_in: [NOVEL]");
    expect(lista[0]?.total).toBe(0);
  });

  it("anime não leva corte de formato; a página mínima é 1", async () => {
    const amb = ambiente(() => pagina([media(1, "Mob")]));
    await popularesPorGenero("Comedy", "anime", 12, 0, amb);
    expect(amb.idas[0]?.query).not.toContain("format_");
    expect(amb.idas[0]?.variables.p).toBe(1);
  });

  it("falha é falha: sobe, e o hook a conta como queda", async () => {
    await expect(
      popularesPorGenero(
        "Drama",
        "manga",
        12,
        1,
        ambiente(() => resposta({}, 500))
      )
    ).rejects.toThrow("anilist");
    const semRede = ambiente(() => {
      throw new Error("sem rede");
    });
    await expect(popularesPorGenero("Drama", "manga", 12, 1, semRede)).rejects.toThrow("sem rede");
  });

  it("o 429 é lista vazia, barra o porteiro e não tenta sem o piso", async () => {
    const amb = ambiente(() => resposta({}, 429, { "Retry-After": "30" }));
    expect(await popularesPorGenero("Drama", "manga", 12, 1, amb)).toEqual([]);
    expect(amb.idas).toHaveLength(1);
    expect(esperaDoAniList(1_000_000)).toBe(30);
    // barrado: nem sai daqui
    expect(await popularesPorGenero("Drama", "manga", 12, 1, amb)).toEqual([]);
    expect(amb.idas).toHaveLength(1);
  });

  it("gênero vazio não pergunta", async () => {
    const amb = ambiente(() => pagina([]));
    expect(await popularesPorGenero("", "manga", 12, 1, amb)).toEqual([]);
    expect(amb.idas).toHaveLength(0);
  });
});

describe("o cache do aparelho, com a chave da web", () => {
  function cache(guardada: SugestaoComNota[] | null) {
    const pedidas: unknown[][] = [];
    const gravadas: unknown[][] = [];
    const c: Cache = {
      ler: async (...args) => {
        pedidas.push(args);
        return guardada;
      },
      gravar: async (...args) => {
        gravadas.push(args);
        return true;
      },
    };
    return { c, pedidas, gravadas };
  }
  const sug = (titulo: string, adulto = false) =>
    ({ id: titulo, titulo, adulto }) as unknown as SugestaoComNota;

  it("achou: não vai à rede, e o portão do adulto vale por fora", async () => {
    const { c, pedidas } = cache([sug("Guardada"), sug("Adulta", true)]);
    const amb = ambiente(() => pagina([]), { cache: c });
    const lista = await popularesPorGenero("Fantasy", "manga", 12, 3, amb);
    expect(lista.map((s) => s.titulo)).toEqual(["Guardada"]);
    expect(amb.idas).toHaveLength(0);
    expect(pedidas[0]).toEqual(["genero:r2:Fantasy:p3", "manga", 12]);
  });

  it("as parecidas e o TMDB têm chaves próprias, com a página", async () => {
    const { c, pedidas } = cache([sug("x")]);
    const amb = ambiente(() => pagina([]), { cache: c });
    await parecidasCom(30002, "manga", 12, 2, amb);
    await popularesPorGeneroTmdb(10759, "serie", 12, 4, amb);
    expect(pedidas).toEqual([
      ["parecidas:r2:30002:p2", "manga", 12],
      ["tmdb:r2:10759:p4", "serie", 12],
    ]);
  });

  it("não achou: pergunta e guarda o que veio", async () => {
    const { c, gravadas } = cache(null);
    const amb = ambiente(() => pagina([media(1, "Frieren")]), { cache: c });
    await popularesPorGenero("Fantasy", "manga", 12, 1, amb);
    expect(gravadas[0]?.slice(0, 3)).toEqual(["genero:r2:Fantasy:p1", "manga", 12]);
  });
});

describe("quem gostou desta, gostou daquelas", () => {
  const nos = (...ms: unknown[]) =>
    resposta({
      data: { Media: { recommendations: { nodes: ms.map((m) => ({ mediaRecommendation: m })) } } },
    });

  it("o tipo E o formato conferidos na volta", async () => {
    const amb = ambiente(() =>
      nos(
        media(1, "Vagabond", { type: "MANGA", format: "MANGA" }),
        media(2, "O anime", { type: "ANIME", format: "TV" }),
        media(3, "A novel", { type: "MANGA", format: "NOVEL" }),
        null,
        media(4, "Sem formato", { type: "MANGA" })
      )
    );
    const lista = await parecidasCom("30002", "manga", 12, 1, amb);
    expect(lista.map((s) => s.titulo)).toEqual(["Vagabond", "Sem formato"]);
    expect(amb.idas[0]?.variables).toEqual({ id: 30002, n: 12, p: 1 });
    expect(amb.idas[0]?.query).toContain("recommendations(sort: RATING_DESC");
  });

  it("id que não é id não pergunta", async () => {
    const amb = ambiente(() => nos());
    for (const id of ["abc", 0, -3])
      expect(await parecidasCom(id, "manga", 12, 1, amb)).toEqual([]);
    expect(amb.idas).toHaveLength(0);
  });

  it("o 429 é vazio; o 404 do id velho sobe", async () => {
    expect(
      await parecidasCom(
        1,
        "anime",
        12,
        1,
        ambiente(() => resposta({}, 429))
      )
    ).toEqual([]);
    porteiroAniList.liberar();
    await expect(
      parecidasCom(
        1,
        "anime",
        12,
        1,
        ambiente(() => resposta({}, 404))
      )
    ).rejects.toThrow("anilist");
  });

  it("resposta sem nós é lista vazia", async () => {
    expect(
      await parecidasCom(
        1,
        "anime",
        12,
        1,
        ambiente(() => resposta({ data: null }))
      )
    ).toEqual([]);
  });
});

describe("série, dorama e filme, pelo TMDB", () => {
  const LISTA = {
    resultados: [
      { id: 1, name: "Dark", poster_path: "/d.jpg", first_air_date: "2017-12-01" },
      { id: 2, name: "Ozark", poster_path: "/o.jpg", first_air_date: "2017-07-21" },
    ],
  };
  const comFuncao = (r: { data?: unknown; error?: unknown } | (() => never)) =>
    ambiente(() => pagina([]), {
      async invocar() {
        if (typeof r === "function") r();
        const { data = null, error = null } = r as { data?: unknown; error?: unknown };
        return { data, error };
      },
    });

  it("pergunta pela Edge Function, com o gênero em número, e corta no limite", async () => {
    const chamadas: unknown[] = [];
    const amb = ambiente(() => pagina([]), {
      async invocar(nome, corpo) {
        chamadas.push({ nome, corpo });
        return { data: LISTA, error: null };
      },
    });
    const lista = await popularesPorGeneroTmdb("10759", "serie", 1, 2, amb);
    expect(chamadas).toEqual([
      { nome: "buscar-tmdb", corpo: { genero: 10759, tipo: "serie", pagina: 2 } },
    ]);
    expect(lista.map((s) => s.titulo)).toEqual(["Dark"]);
  });

  it("fonte não configurada, cota ou erro: lista vazia, e não falha", async () => {
    // As marcas valem mesmo com uma lista junto.
    for (const r of [
      { data: { ...LISTA, semChave: true } },
      { data: { ...LISTA, limite: true } },
      { data: { ...LISTA, erro: "nome muito curto" } },
      { error: { message: "500" } },
      { data: "texto" },
      () => {
        throw new Error("sem rede");
      },
    ]) {
      expect(await popularesPorGeneroTmdb(18, "serie", 12, 1, comFuncao(r))).toEqual([]);
    }
  });

  it("gênero que não é número não pergunta", async () => {
    const chamadas: unknown[] = [];
    const amb = ambiente(() => pagina([]), {
      async invocar(nome, corpo) {
        chamadas.push({ nome, corpo });
        return { data: LISTA, error: null };
      },
    });
    expect(await popularesPorGeneroTmdb("Drama", "serie", 12, 1, amb)).toEqual([]);
    expect(chamadas).toEqual([]);
  });
});

describe("o id do AniList de cada semente", () => {
  const A = "11111111-1111-4111-8111-111111111111";
  const B = "22222222-2222-4222-8222-222222222222";
  const C = "33333333-3333-4333-8333-333333333333";

  function fonte(r: Resposta) {
    const pedidas: { ids: readonly string[]; colunas: string }[] = [];
    const f = {
      midias: async (ids: readonly string[], colunas: string) => {
        pedidas.push({ ids, colunas });
        return r;
      },
    } as unknown as FonteDaDescoberta;
    return { f, pedidas };
  }

  it("uma ida só, sem repetir, só uuid, com as colunas escritas", async () => {
    const { f, pedidas } = fonte({
      data: [
        { id: A, ids_externos: { anilist: "30002", mal: "2" } },
        { id: B, ids_externos: { anilist: "0" } },
        { id: C, ids_externos: null },
      ],
      error: null,
    });
    const mapa = await idsDoAniList(f, [A, A, B, C, "tmp_1", null, ""]);
    expect(pedidas).toEqual([{ ids: [A, B, C], colunas: "id,ids_externos" }]);
    expect([...mapa]).toEqual([[A, 30002]]);
  });

  it("sem vínculo, nem pergunta; com erro, mapa vazio", async () => {
    const vazia = fonte({ data: [], error: null });
    expect((await idsDoAniList(vazia.f, ["tmp_1"])).size).toBe(0);
    expect(vazia.pedidas).toHaveLength(0);
    const quebrada = fonte({ data: null, error: { code: "57014", message: "tempo" } });
    expect((await idsDoAniList(quebrada.f, [A])).size).toBe(0);
  });
});
