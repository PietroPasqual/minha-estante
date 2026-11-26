import { porteiroAniList, porteiroOpenLibrary } from "@/recursos/catalogo/buscar";
import type { AmbienteDaContagem } from "@/recursos/catalogo/contagem";
import { buscarVolumes, completarObra, mangaConfiavel } from "@/recursos/catalogo/completar";

// ---------- completar uma obra que já existe (ADR 0034) ----------
type Chamada = { nome: string; corpo: Record<string, unknown> };
const resposta = (corpo: unknown, status = 200) =>
  ({
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => null },
    json: async () => corpo,
  }) as unknown as Response;

function ambiente(
  funcoes: Record<string, (corpo: Record<string, unknown>) => { data?: unknown; error?: unknown }>,
  anilist: (corpo: { query: string }) => Response = () => resposta({ data: null })
): AmbienteDaContagem & { chamadas: Chamada[] } {
  const chamadas: Chamada[] = [];
  return {
    chamadas,
    agora: () => 1_000_000,
    async invocar(nome, corpo) {
      chamadas.push({ nome, corpo });
      const f = funcoes[nome];
      if (!f) return { data: null, error: null };
      const r = f(corpo);
      return { data: r.data ?? null, error: r.error ?? null };
    },
    buscar: (async (url: string, opcoes: RequestInit = {}) => {
      if (String(url).includes("anilist")) return anilist(JSON.parse(String(opcoes.body)));
      return resposta({ docs: [] });
    }) as unknown as typeof fetch,
  };
}

const manga = (id: string, en: string) => ({ id, attributes: { title: { en } } });

beforeEach(() => {
  porteiroAniList.liberar();
  porteiroOpenLibrary.liberar();
});

describe("o mangá certo entre os cinco do MangaDex", () => {
  it("o primeiro cujo título é a obra, e não o mais relevante", () => {
    const r = { data: [manga("x", "Berserk of Gluttony"), manga("y", "Berserk")] };
    expect(mangaConfiavel(r, "Berserk")).toEqual({ id: "y", titulo: "Berserk" });
  });

  it("sem título inglês, o primeiro que houver; sem id, não serve", () => {
    expect(
      mangaConfiavel({ data: [{ id: "z", attributes: { title: { ja: "Vagabond" } } }] }, "Vagabond")
    ).toEqual({ id: "z", titulo: "Vagabond" });
    expect(
      mangaConfiavel({ data: [{ attributes: { title: { en: "Vagabond" } } }] }, "Vagabond")
    ).toBeNull();
    expect(mangaConfiavel(null, "Vagabond")).toBeNull();
  });
});

describe("buscar volumes", () => {
  const AGG = {
    volumes: {
      1: { chapters: { 3: {}, 2: {}, 1: {} } },
      2: { chapters: { 6: {}, 5: {}, 4: {} } },
      none: { chapters: { 7: {} } },
    },
  };

  it("acha o mangá, pede o aggregate dele, e devolve o mapa", async () => {
    const amb = ambiente({
      "buscar-mangadex": (c) =>
        String(c.path).startsWith("/manga?")
          ? { data: { data: [manga("abc", "Vagabond")] } }
          : { data: AGG },
    });
    expect(await buscarVolumes("  Vagabond  ", amb)).toEqual({
      estado: "achou",
      valor: {
        titulo: "Vagabond",
        mapa: [
          { v: 1, de: 1, ate: 3 },
          { v: 2, de: 4, ate: 6 },
        ],
      },
    });
    const [busca, agg] = amb.chamadas;
    // acompanhar não estreita a classificação
    expect(busca?.corpo.path).toContain("contentRating[]=pornographic");
    expect(busca?.corpo.path).toContain("title=Vagabond");
    expect(agg?.corpo).toEqual({ path: "/manga/abc/aggregate" });
  });

  it("não achou é diferente de não respondeu", async () => {
    expect(
      await buscarVolumes(
        "Vagabond",
        ambiente({ "buscar-mangadex": () => ({ data: { data: [] } }) })
      )
    ).toEqual({ estado: "nao_achou" });
    expect(
      await buscarVolumes(
        "Vagabond",
        ambiente({ "buscar-mangadex": () => ({ error: { message: "500" } }) })
      )
    ).toEqual({ estado: "falhou" });
    expect(
      await buscarVolumes(
        "Vagabond",
        ambiente({
          "buscar-mangadex": () => {
            throw new Error("sem rede");
          },
        })
      )
    ).toEqual({ estado: "falhou" });
  });

  it("o aggregate que falha é falha; o vazio é 'não achei'", async () => {
    const com = (agg: { data?: unknown; error?: unknown }) =>
      ambiente({
        "buscar-mangadex": (c) =>
          String(c.path).startsWith("/manga?") ? { data: { data: [manga("a", "Vagabond")] } } : agg,
      });
    expect(await buscarVolumes("Vagabond", com({ error: { message: "x" } }))).toEqual({
      estado: "falhou",
    });
    expect(await buscarVolumes("Vagabond", com({ data: { volumes: [] } }))).toEqual({
      estado: "nao_achou",
    });
  });

  it("menos de três letras nem pergunta", async () => {
    const amb = ambiente({});
    expect(await buscarVolumes(" Xy ", amb)).toEqual({ estado: "nao_achou" });
    expect(amb.chamadas).toEqual([]);
  });
});

describe("buscar total e capa", () => {
  const SERIE = {
    id: 1396,
    name: "Breaking Bad",
    status: "Ended",
    poster_path: "/bb.jpg",
    first_air_date: "2008-01-20",
    genres: ["Drama", "Crime"],
    number_of_episodes: 62,
    seasons: [
      { season_number: 1, episode_count: 7 },
      { season_number: 2, episode_count: 13 },
    ],
  };

  it("série: o detalhe do TMDB traz total, capa, situação, temporadas e gêneros", async () => {
    const amb = ambiente({ "buscar-tmdb": () => ({ data: SERIE }) });
    const r = await completarObra("Breaking Bad", "serie", amb);
    expect(r).toEqual({
      estado: "achou",
      valor: {
        titulo: "Breaking Bad",
        total: 62,
        aprox: false,
        pub: "finalizada",
        capa: "https://image.tmdb.org/t/p/w500/bb.jpg",
        temporadas: [
          { v: 1, de: 1, ate: 7 },
          { v: 2, de: 8, ate: 20 },
        ],
        generos: ["Drama", "Crime"],
      },
    });
    expect(amb.chamadas[0]).toEqual({
      nome: "buscar-tmdb",
      corpo: { nome: "Breaking Bad", tipo: "serie" },
    });
  });

  it("filme: a duração é o total, sem temporadas", async () => {
    const amb = ambiente({
      "buscar-tmdb": () => ({
        data: { id: 1, title: "A Origem", status: "Released", runtime: 148, poster_path: "/o.jpg" },
      }),
    });
    const r = await completarObra("A Origem", "filme", amb);
    expect(r.estado === "achou" && r.valor).toMatchObject({ total: 148, temporadas: [] });
  });

  it("o TMDB com OUTRA obra não serve: segue para o AniList", async () => {
    const amb = ambiente(
      { "buscar-tmdb": () => ({ data: { ...SERIE, name: "Better Call Saul" } }) },
      () =>
        resposta({
          data: {
            Media: {
              title: { english: "Breaking Bad" },
              episodes: 62,
              status: "FINISHED",
            },
          },
        })
    );
    const r = await completarObra("Breaking Bad", "serie", amb);
    expect(r).toMatchObject({
      estado: "achou",
      valor: { titulo: "Breaking Bad", total: 62, pub: "finalizada", capa: null, temporadas: [] },
    });
  });

  it("o TMDB fora do ar derruba a busca, como na web", async () => {
    for (const falha of [
      { error: { message: "500" } },
      { data: { erro: "x" } },
      { data: { limite: true } },
    ]) {
      expect(
        await completarObra("Breaking Bad", "serie", ambiente({ "buscar-tmdb": () => falha }))
      ).toEqual({ estado: "falhou" });
    }
  });

  it("anime: a contagem dá o total; a capa vem da sugestão de título confiável", async () => {
    const amb = ambiente({}, (corpo) =>
      corpo.query.includes("Page")
        ? resposta({
            data: {
              Page: {
                media: [
                  {
                    id: 9,
                    title: { english: "Frieren Spin-off" },
                    coverImage: { large: "https://img.exemplo/spin.jpg" },
                  },
                  {
                    id: 10,
                    title: { english: "Frieren" },
                    coverImage: { large: "https://img.exemplo/frieren.jpg" },
                    genres: ["Fantasy"],
                  },
                ],
              },
            },
          })
        : resposta({
            data: { Media: { title: { english: "Frieren" }, episodes: 28, status: "FINISHED" } },
          })
    );
    const r = await completarObra("Frieren", "anime", amb);
    expect(r).toEqual({
      estado: "achou",
      valor: {
        titulo: "Frieren",
        total: 28,
        aprox: false,
        pub: "finalizada",
        capa: "https://img.exemplo/frieren.jpg",
        temporadas: [],
        generos: ["Fantasy"],
      },
    });
  });

  it("nada em lugar nenhum: não achei", async () => {
    expect(await completarObra("Obra Inexistente", "anime", ambiente({}))).toEqual({
      estado: "nao_achou",
    });
    expect(await completarObra("ab", "serie", ambiente({}))).toEqual({ estado: "nao_achou" });
  });
});
