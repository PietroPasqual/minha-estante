// @vitest-environment node
import { describe, expect, it } from "vitest";
import { criarAtendente } from "./atender";

const USUARIO = "11111111-1111-4111-8111-111111111111";
const MIDIA = "22222222-2222-4222-8222-222222222222";
const EXISTENTE = "33333333-3333-4333-8333-333333333333";

const AMBIENTE: Record<string, string> = {
  SUPABASE_URL: "https://projeto.test",
  SUPABASE_PUBLISHABLE_KEYS: JSON.stringify({
    default: "sb_publishable_teste",
  }),
  SUPABASE_SECRET_KEYS: JSON.stringify({ default: "sb_secret_teste" }),
  TMDB_KEY: "tmdb-teste",
};

const ANILIST = {
  data: {
    Media: {
      id: 105778,
      type: "ANIME",
      title: { english: "Título confirmado" },
      episodes: 12,
      status: "FINISHED",
      coverImage: { large: "https://s4.anilist.co/capa.jpg" },
    },
  },
};

interface Chamada {
  url: string;
  init: RequestInit;
}

interface Opcoes {
  ambiente?: Record<string, string>;
  authStatus?: number;
  preparo?: unknown;
  preparoStatus?: number;
  provedor?: unknown;
  provedorStatus?: number;
  provedorFalha?: boolean;
  gravacao?: unknown;
  gravacaoStatus?: number;
  // a segunda ida ao AniList: só a capa de uma obra do MangaDex
  capaAniList?: unknown;
  capaAniListStatus?: number;
  capaAniListFalha?: boolean;
}

function montar(op: Opcoes = {}) {
  const chamadas: Chamada[] = [];
  const env = op.ambiente ?? AMBIENTE;
  const rede = async (url: string, init: RequestInit = {}) => {
    chamadas.push({ url, init });
    if (url.endsWith("/auth/v1/user")) {
      return Response.json({ id: USUARIO }, { status: op.authStatus ?? 200 });
    }
    if (url.endsWith("/rpc/preparar_consulta_catalogo")) {
      return Response.json(op.preparo ?? { midia_id: null, consultar: true }, {
        status: op.preparoStatus ?? 200,
      });
    }
    if (
      url === "https://graphql.anilist.co" &&
      String(init.body).includes("coverImage{large}")
    ) {
      if (op.capaAniListFalha) throw new Error("tempo esgotado");
      return Response.json(op.capaAniList ?? {}, {
        status: op.capaAniListStatus ?? 200,
      });
    }
    if (
      url === "https://graphql.anilist.co" ||
      url.startsWith("https://api.mangadex.org/") ||
      url.startsWith("https://api.themoviedb.org/")
    ) {
      if (op.provedorFalha) throw new Error("tempo esgotado");
      return Response.json(op.provedor ?? ANILIST, {
        status: op.provedorStatus ?? 200,
      });
    }
    if (url.endsWith("/rpc/registrar_catalogo_verificado")) {
      return Response.json(op.gravacao === undefined ? MIDIA : op.gravacao, {
        status: op.gravacaoStatus ?? 200,
      });
    }
    throw new Error(`destino inesperado: ${url}`);
  };
  const atender = criarAtendente({ get: (nome) => env[nome] }, rede);
  const ver = (pedaco: string) =>
    chamadas.filter((c) => c.url.includes(pedaco));
  return { atender, chamadas, ver };
}

const pedir = (corpo: unknown, token = "cabecalho.conteudo.assinatura") =>
  new Request("https://projeto.test/functions/v1/catalogo-verificado", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: typeof corpo === "string" ? corpo : JSON.stringify(corpo),
  });

const ANIME = { ids: { anilist: "105778" }, tipo: "anime" };

describe("quem pode chamar", () => {
  it("sem token: 401 antes de qualquer rede", async () => {
    const { atender, chamadas } = montar();
    const res = await atender(
      new Request("https://projeto.test/functions/v1/catalogo-verificado", {
        method: "POST",
        body: "{}",
      }),
    );
    expect(res.status).toBe(401);
    expect(chamadas).toHaveLength(0);
  });

  it("a chave publicável não é sessão de ninguém", async () => {
    const { atender, chamadas } = montar();
    const res = await atender(pedir(ANIME, "sb_publishable_teste"));
    expect(res.status).toBe(401);
    expect(chamadas).toHaveLength(0);
  });

  it("sessão recusada pelo Auth: para aí", async () => {
    const { atender, chamadas } = montar({ authStatus: 401 });
    const res = await atender(pedir(ANIME));
    expect(res.status).toBe(401);
    expect(chamadas).toHaveLength(1);
  });

  it("só POST; OPTIONS responde o CORS", async () => {
    const { atender } = montar();
    const get = await atender(
      new Request("https://projeto.test/x", { method: "GET" }),
    );
    expect(get.status).toBe(405);
    const opcoes = await atender(
      new Request("https://projeto.test/x", { method: "OPTIONS" }),
    );
    expect(opcoes.status).toBe(200);
    expect(opcoes.headers.get("Access-Control-Allow-Methods")).toContain(
      "POST",
    );
  });

  it("sem as chaves do projeto: 503, e não segue sem elas", async () => {
    const { atender, chamadas } = montar({
      ambiente: { SUPABASE_URL: "https://projeto.test" },
    });
    const res = await atender(pedir(ANIME));
    expect(res.status).toBe(503);
    expect(chamadas).toHaveLength(0);
  });
});

describe("o que é gravado vem da fonte", () => {
  it("só os ids chegam do navegador; título e total são os da resposta", async () => {
    const { atender, ver } = montar();
    const res = await atender(
      pedir({
        ...ANIME,
        titulo: "FALSIFICADO",
        total: 99999,
        pub: "lancamento",
      }),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ midia_id: MIDIA });

    const [gravacao] = ver("/rpc/registrar_catalogo_verificado");
    const corpo = JSON.parse(String(gravacao.init.body));
    expect(corpo.p_usuario).toBe(USUARIO);
    expect(corpo.p_titulo).toBe("Título confirmado");
    expect(corpo.p_total).toBe(12);
    expect(corpo.p_pub).toBe("finalizada");
    expect(corpo.p_ids).toEqual({ anilist: "105778" });
  });

  it("a chave secreta nova vai só no apikey; a legada, também como Bearer", async () => {
    const nova = montar();
    await nova.atender(pedir(ANIME));
    const [g1] = nova.ver("/rpc/registrar_catalogo_verificado");
    const h1 = g1.init.headers as Record<string, string>;
    expect(h1.apikey).toBe("sb_secret_teste");
    expect(h1.Authorization).toBeUndefined();

    const legada = montar({
      ambiente: {
        SUPABASE_URL: "https://projeto.test",
        SUPABASE_ANON_KEY: "anon.jwt.legado",
        SUPABASE_SERVICE_ROLE_KEY: "servico.jwt.legado",
      },
    });
    await legada.atender(pedir(ANIME));
    const [g2] = legada.ver("/rpc/registrar_catalogo_verificado");
    expect((g2.init.headers as Record<string, string>).Authorization).toBe(
      "Bearer servico.jwt.legado",
    );
  });

  it("a resposta da fonte com outro id não grava — nem usa a reserva", async () => {
    const { atender, ver } = montar({
      preparo: { midia_id: EXISTENTE, consultar: true },
      provedor: { data: { Media: { ...ANILIST.data.Media, id: 1 } } },
    });
    const res = await atender(pedir(ANIME));
    expect(await res.json()).toEqual({ midia_id: null });
    expect(ver("/rpc/registrar_catalogo_verificado")).toHaveLength(0);
  });

  it("TMDB: a chave fica no servidor e o total do filme é a duração", async () => {
    const { atender, ver } = montar({
      provedor: {
        id: 550,
        title: "Filme confirmado",
        status: "Released",
        release_date: "1999-10-15",
        runtime: 139,
      },
    });
    const res = await atender(pedir({ ids: { tmdb: "550" }, tipo: "filme" }));
    expect(JSON.stringify(await res.json())).not.toContain("tmdb-teste");
    const [externo] = ver("api.themoviedb.org");
    expect(new URL(externo.url).searchParams.get("api_key")).toBe("tmdb-teste");
    const [gravacao] = ver("/rpc/registrar_catalogo_verificado");
    expect(JSON.parse(String(gravacao.init.body)).p_total).toBe(139);
  });

  it("MangaDex: consulta pelo id, e o total do cliente é ignorado", async () => {
    const id = "11111111-1111-1111-1111-111111111111";
    const { atender, ver } = montar({
      provedor: {
        data: {
          id,
          attributes: { title: { en: "Mangá confirmado" }, status: "ongoing" },
        },
      },
    });
    await atender(pedir({ ids: { mangadex: id }, tipo: "manga", total: 9000 }));
    expect(ver("api.mangadex.org")[0].url).toContain(`/manga/${id}?`);
    const [gravacao] = ver("/rpc/registrar_catalogo_verificado");
    const corpo = JSON.parse(String(gravacao.init.body));
    expect(corpo.p_titulo).toBe("Mangá confirmado");
    expect(corpo.p_total).toBeNull();
  });

  it("id que a gravação devolve fora do formato vira nulo", async () => {
    const { atender } = montar({ gravacao: "não-é-uuid" });
    expect(await (await atender(pedir(ANIME))).json()).toEqual({
      midia_id: null,
    });
  });
});

describe("a cota e o atalho", () => {
  it("cota estourada e obra nova: 429, sem fonte e sem gravação", async () => {
    const { atender, ver } = montar({
      preparo: { midia_id: null, consultar: false },
    });
    const res = await atender(pedir(ANIME));
    expect(res.status).toBe(429);
    expect(ver("graphql.anilist.co")).toHaveLength(0);
    expect(ver("/rpc/registrar_catalogo_verificado")).toHaveLength(0);
  });

  it("obra conferida há pouco (ou cota estourada com obra no catálogo): vincula sem consultar", async () => {
    const { atender, ver } = montar({
      preparo: { midia_id: EXISTENTE, consultar: false },
    });
    const res = await atender(pedir(ANIME));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ midia_id: EXISTENTE });
    expect(ver("graphql.anilist.co")).toHaveLength(0);
  });

  it("o preparo manda o id e a fonte que serão consultados", async () => {
    const { atender, ver } = montar();
    await atender(pedir(ANIME));
    const [preparo] = ver("/rpc/preparar_consulta_catalogo");
    expect(JSON.parse(String(preparo.init.body))).toEqual({
      p_usuario: USUARIO,
      p_fonte: "anilist",
      p_tipo: "anime",
      p_id: "105778",
    });
  });

  it("banco fora no preparo: 503, sem gastar a fonte", async () => {
    const { atender, ver } = montar({ preparoStatus: 500 });
    expect((await atender(pedir(ANIME))).status).toBe(503);
    expect(ver("graphql.anilist.co")).toHaveLength(0);
  });
});

describe("quando a fonte falha, a obra já catalogada não perde o vínculo", () => {
  it.each([
    ["429 da fonte", { provedorStatus: 429 }],
    ["500 da fonte", { provedorStatus: 500 }],
    ["tempo esgotado", { provedorFalha: true }],
    ["gravação recusada", { gravacaoStatus: 500 }],
  ])("%s, com reserva: devolve a linha existente", async (_nome, op) => {
    const { atender } = montar({
      ...op,
      preparo: { midia_id: EXISTENTE, consultar: true },
    });
    const res = await atender(pedir(ANIME));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ midia_id: EXISTENTE });
  });

  it("sem reserva: o erro chega ao app, que salva sem vínculo", async () => {
    expect(
      (await montar({ provedorStatus: 429 }).atender(pedir(ANIME))).status,
    ).toBe(429);
    expect(
      (await montar({ provedorStatus: 500 }).atender(pedir(ANIME))).status,
    ).toBe(502);
    expect(
      (await montar({ provedorFalha: true }).atender(pedir(ANIME))).status,
    ).toBe(502);
    const naoExiste = await montar({ provedorStatus: 404 }).atender(
      pedir(ANIME),
    );
    expect(await naoExiste.json()).toEqual({ midia_id: null });
  });

  it("sem a chave do TMDB: não consulta, e responde como fonte indisponível", async () => {
    const semChave = { ...AMBIENTE };
    delete semChave.TMDB_KEY;
    const { atender, ver } = montar({ ambiente: semChave });
    const res = await atender(pedir({ ids: { tmdb: "550" }, tipo: "filme" }));
    expect(res.status).toBe(502);
    expect(ver("api.themoviedb.org")).toHaveLength(0);
  });
});

describe("o corpo do pedido", () => {
  it("grande demais: 400 antes da cota e da fonte", async () => {
    const { atender, chamadas } = montar();
    const res = await atender(pedir({ ...ANIME, lixo: "x".repeat(3000) }));
    expect(res.status).toBe(400);
    expect(chamadas.map((c) => c.url)).toEqual([
      "https://projeto.test/auth/v1/user",
    ]);
  });

  it("JSON torto ou fonte não suportada: 400", async () => {
    expect((await montar().atender(pedir("{isso não é json"))).status).toBe(
      400,
    );
    expect(
      (await montar().atender(pedir({ ids: { mal: "1" }, tipo: "anime" })))
        .status,
    ).toBe(400);
  });
});

// ---------- a capa de uma obra do MangaDex vem do AniList ----------
// O `uploads.mangadex.org` responde, fora do site dele, com um cartão
// "You can read this at MangaDex". Em 26/09 eram 32 obras do catálogo
// com ele, 25 gravadas por esta função nos três dias anteriores.
describe("a capa de uma obra do MangaDex", () => {
  const MD = "11111111-1111-1111-1111-111111111111";
  const AL =
    "https://s4.anilist.co/file/anilistcdn/media/manga/cover/large/bx113138.jpg";
  const mangaDex = (links: Record<string, string> = { al: "113138" }) => ({
    data: {
      id: MD,
      attributes: { title: { en: "Jujutsu Kaisen" }, status: "ongoing", links },
      relationships: [
        { type: "cover_art", attributes: { fileName: "capa.jpg" } },
      ],
    },
  });
  const gravado = (ver: (p: string) => { init: RequestInit }[]) =>
    JSON.parse(String(ver("/rpc/registrar_catalogo_verificado")[0].init.body));
  const pedido = { ids: { mangadex: MD }, tipo: "manga" };

  it("vem do AniList ligado à obra, e nunca do MangaDex", async () => {
    const { atender, ver } = montar({
      provedor: mangaDex(),
      capaAniList: {
        data: { Media: { id: 113138, coverImage: { large: AL } } },
      },
    });
    await atender(pedir(pedido));
    const [capa] = ver("graphql.anilist.co");
    expect(JSON.parse(String(capa.init.body)).variables).toEqual({
      id: 113138,
    });
    expect(gravado(ver).p_capa_url).toBe(AL);
  });

  it("AniList fora do ar: grava sem capa, e grava", async () => {
    const { atender, ver } = montar({
      provedor: mangaDex(),
      capaAniListFalha: true,
    });
    const res = await atender(pedir(pedido));
    expect(await res.json()).toEqual({ midia_id: MIDIA });
    expect(gravado(ver).p_capa_url).toBeNull();
  });

  it("AniList respondendo outra obra ou erro: sem capa", async () => {
    const outra = montar({
      provedor: mangaDex(),
      capaAniList: { data: { Media: { id: 1, coverImage: { large: AL } } } },
    });
    await outra.atender(pedir(pedido));
    expect(gravado(outra.ver).p_capa_url).toBeNull();

    const erro = montar({ provedor: mangaDex(), capaAniListStatus: 429 });
    await erro.atender(pedir(pedido));
    expect(gravado(erro.ver).p_capa_url).toBeNull();
  });

  it("sem AniList ligado: nem pergunta, e fica sem capa", async () => {
    const { atender, ver } = montar({ provedor: mangaDex({}) });
    await atender(pedir(pedido));
    expect(ver("graphql.anilist.co")).toHaveLength(0);
    expect(gravado(ver).p_capa_url).toBeNull();
  });
});
