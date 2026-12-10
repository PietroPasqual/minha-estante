import { describe, expect, it } from "vitest";
import type { Ambiente } from "./episodios";
import {
  FRESCA_DIAS,
  MAX_TEMPORADAS_POR_RODADA,
  PAGINAS_POR_PROVEDOR,
  fatiaDaHora,
  fatiaDoPedido,
  idsDaDescoberta,
  marcasDasLinhas,
  semear,
  temporadasParaSemear,
  urlDaDescoberta,
} from "./semeadura";

const HORA = 3_600_000;
const DIA = 24 * HORA;
const AGORA = Date.parse("2026-12-09T12:00:00Z");

const ambiente = (vars: Record<string, string>): Ambiente => ({
  get: (n) => vars[n],
});
const COMPLETO = ambiente({
  TMDB_KEY: "chave",
  SUPABASE_URL: "https://proj.supabase.co",
  SUPABASE_SERVICE_ROLE_KEY: "service-jwt",
});

describe("as fatias", () => {
  it("a hora percorre os 4 streamings e as páginas, sem repetir num ciclo", () => {
    const vistas = new Set<string>();
    const total = 4 * PAGINAS_POR_PROVEDOR;
    for (let h = 0; h < total; h++) {
      const f = fatiaDaHora(h * HORA);
      vistas.add(`${f.provedor}:${f.pagina}`);
    }
    expect(vistas.size).toBe(total);
    expect(fatiaDaHora(0)).toEqual({ provedor: "netflix", pagina: 1 });
    expect(fatiaDaHora(1 * HORA)).toEqual({ provedor: "max", pagina: 1 });
    expect(fatiaDaHora(4 * HORA)).toEqual({ provedor: "netflix", pagina: 2 });
    expect(fatiaDaHora(total * HORA)).toEqual(fatiaDaHora(0));
  });

  it("o pedido escolhe a fatia; corpo vazio é a fatia da hora; resto é recusa", () => {
    expect(fatiaDoPedido({}, 5 * HORA)).toEqual(fatiaDaHora(5 * HORA));
    expect(fatiaDoPedido({ provedor: "crunchyroll", pagina: 3 }, 0)).toEqual({
      provedor: "crunchyroll",
      pagina: 3,
    });
    expect(fatiaDoPedido({ provedor: "disney" }, 0)).toEqual({
      provedor: "disney",
      pagina: 1,
    });
    expect(fatiaDoPedido({ provedor: "prime" }, 0)).toEqual({ invalido: true });
    expect(fatiaDoPedido({ provedor: "netflix", pagina: 0 }, 0)).toEqual({
      invalido: true,
    });
    expect(fatiaDoPedido({ provedor: "netflix", pagina: 51 }, 0)).toEqual({
      invalido: true,
    });
    expect(fatiaDoPedido({ pagina: 2 }, 0)).toEqual({ invalido: true });
  });

  it("a descoberta filtra pelo provedor no Brasil, pelo mais popular", () => {
    const url = new URL(urlDaDescoberta("k", { provedor: "max", pagina: 2 }));
    expect(url.pathname).toBe("/3/discover/tv");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      api_key: "k",
      language: "pt-BR",
      watch_region: "BR",
      with_watch_providers: "1899|384",
      sort_by: "popularity.desc",
      page: "2",
    });
  });

  it("ids da descoberta: só números, sem repetir", () => {
    expect(
      idsDaDescoberta({
        results: [{ id: 1 }, { id: "2" }, { id: 1 }, { id: "x" }, {}],
      }),
    ).toEqual(["1", "2"]);
    expect(idsDaDescoberta(null)).toEqual([]);
  });
});

describe("o que baixar de cada série", () => {
  const detalhe = (emProducao: boolean) => ({
    in_production: emProducao,
    seasons: [
      { season_number: 0, episode_count: 5 },
      { season_number: 1, episode_count: 8 },
      { season_number: 2, episode_count: 8 },
      { season_number: 3, episode_count: 0 },
    ],
  });

  it("série nova: todas as temporadas com episódio, a última primeiro, sem especiais", () => {
    expect(temporadasParaSemear("9", detalhe(false), new Map(), AGORA)).toEqual(
      [2, 1],
    );
  });

  it("o que está fresco fica; o vencido volta", () => {
    const marcas = new Map([
      ["9:1", AGORA - 2 * DIA],
      ["9:2", AGORA - (FRESCA_DIAS + 1) * DIA],
    ]);
    expect(temporadasParaSemear("9", detalhe(false), marcas, AGORA)).toEqual([
      2,
    ]);
  });

  it("série em produção: a última vence em dias", () => {
    const marcas = new Map([
      ["9:1", AGORA - 5 * DIA],
      ["9:2", AGORA - 5 * DIA],
    ]);
    expect(temporadasParaSemear("9", detalhe(true), marcas, AGORA)).toEqual([
      2,
    ]);
    expect(temporadasParaSemear("9", detalhe(false), marcas, AGORA)).toEqual(
      [],
    );
  });

  it("detalhe torto: nada", () => {
    expect(temporadasParaSemear("9", null, new Map(), AGORA)).toEqual([]);
    expect(
      temporadasParaSemear("9", { seasons: "x" }, new Map(), AGORA),
    ).toEqual([]);
  });

  it("as marcas guardam a mais recente de cada temporada", () => {
    const m = marcasDasLinhas([
      { tmdb_id: "9", temporada: 1, atualizado_em: "2026-12-01T00:00:00Z" },
      { tmdb_id: "9", temporada: 1, atualizado_em: "2026-12-05T00:00:00Z" },
      { tmdb_id: "9", temporada: "x", atualizado_em: "2026-12-05T00:00:00Z" },
    ]);
    expect([...m]).toEqual([["9:1", Date.parse("2026-12-05T00:00:00Z")]]);
  });
});

// ---------- a rodada inteira, contra um TMDB e um banco de mentira ----------
type Ida = { url: string; init?: RequestInit };

function mundo(opcoes: {
  series: Record<
    string,
    { nome: string; temporadas: number[]; emProducao?: boolean }
  >;
  marcas?: { tmdb_id: string; temporada: number; atualizado_em: string }[];
  descobertaStatus?: number;
  bancoStatus?: number;
}) {
  const idas: Ida[] = [];
  const gravadas: Record<string, unknown>[][] = [];
  const fn = async (url: string, init?: RequestInit): Promise<Response> => {
    idas.push({ url, init });
    const u = new URL(url);
    const ok = (corpo: unknown) =>
      new Response(JSON.stringify(corpo), { status: 200 });
    if (u.pathname === "/3/discover/tv") {
      if (opcoes.descobertaStatus)
        return new Response("", { status: opcoes.descobertaStatus });
      return ok({
        results: Object.keys(opcoes.series).map((id) => ({ id: Number(id) })),
      });
    }
    const temporada = /^\/3\/tv\/(\d+)\/season\/(\d+)$/.exec(u.pathname);
    if (temporada) {
      const ingles = u.searchParams.get("language") === "en-US";
      return ok({
        episodes: [1, 2].map((n) => ({
          episode_number: n,
          name: `${ingles ? "Episode" : "Episódio"} ${temporada[2]}x${n} ${ingles ? "en" : "pt"}`,
          runtime: 45,
        })),
      });
    }
    const serie = /^\/3\/tv\/(\d+)$/.exec(u.pathname);
    if (serie) {
      const s = opcoes.series[serie[1]!]!;
      return ok({
        name: s.nome,
        original_language: "en",
        original_name: s.nome,
        in_production: Boolean(s.emProducao),
        genres: [],
        origin_country: ["US"],
        seasons: s.temporadas.map((n) => ({
          season_number: n,
          episode_count: 2,
        })),
      });
    }
    if (
      u.pathname === "/rest/v1/midias_episodios" &&
      (init?.method ?? "GET") === "GET"
    ) {
      if (opcoes.bancoStatus)
        return new Response("", { status: opcoes.bancoStatus });
      return ok(opcoes.marcas ?? []);
    }
    if (u.pathname === "/rest/v1/midias_episodios" && init?.method === "POST") {
      gravadas.push(JSON.parse(String(init.body)));
      return new Response(null, { status: 201 });
    }
    return new Response("", { status: 404 });
  };
  return { fn, idas, gravadas };
}

describe("semear", () => {
  it("descobre, consulta o que já está no índice e grava cada temporada", async () => {
    const m = mundo({
      series: {
        "100": { nome: "Dark", temporadas: [1, 2] },
        "200": { nome: "1899", temporadas: [1] },
      },
      marcas: [
        {
          tmdb_id: "100",
          temporada: 1,
          atualizado_em: new Date(AGORA - DIA).toISOString(),
        },
      ],
    });
    const r = await semear(
      COMPLETO,
      m.fn,
      { provedor: "netflix", pagina: 1 },
      AGORA,
    );
    expect(r).toEqual({
      fatia: { provedor: "netflix", pagina: 1 },
      series: 2,
      temporadasGravadas: 2,
      temporadasComFalha: 0,
      adiadas: 0,
    });

    // A consulta das marcas: só o episódio 1 das séries da página, com a service_role.
    const marcas = m.idas.find((i) =>
      i.url.includes("/rest/v1/midias_episodios?"),
    )!;
    const q = new URL(marcas.url).searchParams;
    expect(q.get("tmdb_id")).toBe("in.(100,200)");
    expect(q.get("episodio")).toBe("eq.1");
    expect((marcas.init!.headers as Record<string, string>).Authorization).toBe(
      "Bearer service-jwt",
    );

    // Dark T1 estava fresca: só Dark T2 e 1899 T1 foram gravadas.
    const gravadas = m.gravadas
      .map((l) => `${l[0]!.tmdb_id}:${l[0]!.temporada}`)
      .sort();
    expect(gravadas).toEqual(["100:2", "200:1"]);
    expect(m.gravadas[0]![0]).toMatchObject({
      serie_nome_pt: expect.any(String),
      nome_pt: expect.stringContaining("pt"),
      nome_en: expect.stringContaining("en"),
      duracao_min: 45,
      atualizado_em: new Date(AGORA).toISOString(),
    });
  });

  it("o teto por rodada adia o resto, cortando a cauda da popularidade", async () => {
    const muitas = Array.from(
      { length: MAX_TEMPORADAS_POR_RODADA + 5 },
      (_, i) => i + 1,
    );
    const m = mundo({ series: { "1": { nome: "Longa", temporadas: muitas } } });
    const r = await semear(
      COMPLETO,
      m.fn,
      { provedor: "crunchyroll", pagina: 1 },
      AGORA,
    );
    expect(r.temporadasGravadas).toBe(MAX_TEMPORADAS_POR_RODADA);
    expect(r.adiadas).toBe(5);
  });

  it("sem a chave do TMDB, não chama nada", async () => {
    const m = mundo({ series: {} });
    const r = await semear(
      ambiente({}),
      m.fn,
      { provedor: "netflix", pagina: 1 },
      AGORA,
    );
    expect(r.semChave).toBe(true);
    expect(m.idas).toHaveLength(0);
  });

  it("sem o banco (ou sem a service_role), não baixa temporada nenhuma", async () => {
    const m = mundo({
      series: { "1": { nome: "A", temporadas: [1] } },
      bancoStatus: 500,
    });
    const r = await semear(
      COMPLETO,
      m.fn,
      { provedor: "netflix", pagina: 1 },
      AGORA,
    );
    expect(r.semBanco).toBe(true);
    expect(m.idas.some((i) => i.url.includes("/season/"))).toBe(false);

    const semSegredo = ambiente({
      TMDB_KEY: "chave",
      SUPABASE_URL: "https://proj.supabase.co",
    });
    const m2 = mundo({ series: { "1": { nome: "A", temporadas: [1] } } });
    expect(
      (
        await semear(
          semSegredo,
          m2.fn,
          { provedor: "netflix", pagina: 1 },
          AGORA,
        )
      ).semBanco,
    ).toBe(true);
  });

  it("o TMDB no limite: para na descoberta e diz", async () => {
    const m = mundo({ series: {}, descobertaStatus: 429 });
    const r = await semear(
      COMPLETO,
      m.fn,
      { provedor: "netflix", pagina: 1 },
      AGORA,
    );
    expect(r.limiteDoTmdb).toBe(true);
    expect(m.idas).toHaveLength(1);
  });
});
