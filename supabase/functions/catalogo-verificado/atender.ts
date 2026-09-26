// ============================================================
//  catalogo-verificado — o caminho de uma escolha até o catálogo
//
//  O navegador manda só `{ ids, tipo }`. Daqui em diante:
//
//    1. a sessão é conferida no Auth (além do `verify_jwt` do gateway);
//    2. `preparar_consulta_catalogo` diz se a obra já está no catálogo
//       e se vale gastar uma consulta na fonte (cota por conta, e o
//       atalho da obra conferida nas últimas 24 h);
//    3. a fonte (AniList, MangaDex ou TMDB) é consultada pelo id, e a
//       resposta só vale se o id e o tipo baterem (fonte.ts);
//    4. `registrar_catalogo_verificado` grava — RPC que só a
//       `service_role` executa.
//
//  ---------- quando algo falha, a obra não perde o vínculo ----------
//  Cota estourada, fonte fora do ar, 429 da fonte, banco lento na
//  gravação: se a obra JÁ está no catálogo, a resposta é o id dela
//  (`reserva`), sem atualizar nada. É o que o `vincular_midia` antigo
//  fazia sempre — e o motivo de o app antigo nunca ter ficado sem
//  vínculo por causa de uma fonte ocupada. Obra nova sem consulta não
//  entra: aí a resposta é nula ou um erro, e o app salva a obra sem
//  vínculo, como faz com qualquer falha (midiasService).
//
//  A resposta da fonte que NÃO confere (outro id, outro tipo) não usa a
//  reserva: é a identidade escolhida que está errada, e o vínculo seria
//  com a obra errada.
//
//  Sem `Deno` aqui dentro: o ambiente e o `fetch` chegam por parâmetro,
//  e é isso que permite testar na suíte do projeto (atender.test.ts).
// ============================================================

import {
  capaDoAniList,
  pedidoDoCliente,
  QUERY_CAPA_ANILIST,
  tipoNoAniList,
  verificar,
  type Pedido,
} from "./fonte.ts";

export interface Ambiente {
  get(nome: string): string | undefined;
}

type Rede = (entrada: string, init?: RequestInit) => Promise<Response>;

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const ESPERA_MS = 5000;

const responder = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), {
    status,
    headers: { ...CORS, "Content-Type": "application/json; charset=utf-8" },
  });

// As chaves novas (`SUPABASE_SECRET_KEYS`, JSON com `default`) e, na
// falta delas, as legadas. Nenhuma sai daqui: a secreta vai só no
// cabeçalho da chamada ao PostgREST do próprio projeto.
function chaveDoAmbiente(
  env: Ambiente,
  nomeNovo: string,
  nomeLegado: string,
): string | null {
  try {
    const chaves = JSON.parse(env.get(nomeNovo) || "{}");
    if (typeof chaves.default === "string" && chaves.default)
      return chaves.default;
  } catch {
    /* segue para a legada */
  }
  return env.get(nomeLegado) || null;
}

class CorpoInvalido extends Error {}

// Lê no máximo `limite` bytes: um corpo gigante é cortado no meio da
// leitura, sem ficar inteiro na memória.
async function jsonLimitado(
  origem: { headers: Headers; body: ReadableStream<Uint8Array> | null },
  limite: number,
): Promise<unknown> {
  if (Number(origem.headers.get("content-length") || 0) > limite) {
    throw new CorpoInvalido("corpo grande demais");
  }
  const leitor = origem.body?.getReader();
  if (!leitor) throw new CorpoInvalido("corpo vazio");
  const partes: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await leitor.read();
    if (done) break;
    total += value.byteLength;
    if (total > limite) {
      await leitor.cancel();
      throw new CorpoInvalido("corpo grande demais");
    }
    partes.push(value);
  }
  const bytes = new Uint8Array(total);
  let posicao = 0;
  for (const parte of partes) {
    bytes.set(parte, posicao);
    posicao += parte.byteLength;
  }
  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new CorpoInvalido("json inválido");
  }
}

export function criarAtendente(
  env: Ambiente,
  rede: Rede,
): (req: Request) => Promise<Response> {
  async function rpc(
    url: string,
    segredo: string,
    nome: string,
    corpo: Record<string, unknown>,
  ): Promise<{ ok: boolean; valor: unknown }> {
    const headers: Record<string, string> = {
      apikey: segredo,
      "Content-Type": "application/json",
    };
    // A chave nova (`sb_secret_…`) vai só no `apikey`; a legada é um JWT.
    if (!segredo.startsWith("sb_secret_"))
      headers.Authorization = `Bearer ${segredo}`;
    const res = await rede(`${url}/rest/v1/rpc/${nome}`, {
      method: "POST",
      headers,
      body: JSON.stringify(corpo),
      signal: AbortSignal.timeout(ESPERA_MS),
      redirect: "error",
    });
    return { ok: res.ok, valor: res.ok ? await jsonLimitado(res, 4096) : null };
  }

  async function consultarFonte(
    pedido: Pedido,
    chaveTMDB: string | null,
  ): Promise<{ status: number; corpo: unknown }> {
    let res: Response;
    if (pedido.fonte === "anilist") {
      const query = `query($id:Int!,$type:MediaType!) {
        Media(id:$id,type:$type) {
          id type idMal title { english romaji native } synonyms description genres
          coverImage { large } seasonYear startDate { year } season isAdult
          episodes chapters duration status
        }
      }`;
      res = await rede("https://graphql.anilist.co", {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(ESPERA_MS),
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          query,
          variables: {
            id: Number(pedido.id),
            type: tipoNoAniList(pedido.tipo),
          },
        }),
      });
    } else if (pedido.fonte === "mangadex") {
      res = await rede(
        `https://api.mangadex.org/manga/${pedido.id}?includes%5B%5D=cover_art`,
        {
          redirect: "error",
          signal: AbortSignal.timeout(ESPERA_MS),
          headers: { Accept: "application/json" },
        },
      );
    } else {
      if (!chaveTMDB) return { status: 503, corpo: null };
      const tipo = pedido.tipo === "filme" ? "movie" : "tv";
      const params = new URLSearchParams({
        api_key: chaveTMDB,
        language: "pt-BR",
      });
      if (tipo === "tv") params.set("append_to_response", "external_ids");
      res = await rede(
        `https://api.themoviedb.org/3/${tipo}/${pedido.id}?${params}`,
        {
          redirect: "error",
          signal: AbortSignal.timeout(ESPERA_MS),
        },
      );
    }
    return {
      status: res.status,
      corpo: res.ok ? await jsonLimitado(res, 512 * 1024) : null,
    };
  }

  // ---------- a capa de uma obra do MangaDex, pelo AniList dela ----------
  // Ver `capaDoAniList` (fonte.ts): a capa do MangaDex não carrega fora
  // do site dele. Qualquer falha aqui (AniList fora, 429, id que não
  // bate) deixa a obra sem capa, e não impede a gravação.
  async function capaPeloAniList(idAniList: string): Promise<string | null> {
    try {
      const res = await rede("https://graphql.anilist.co", {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(ESPERA_MS),
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          query: QUERY_CAPA_ANILIST,
          variables: { id: Number(idAniList) },
        }),
      });
      if (!res.ok) return null;
      return capaDoAniList(await jsonLimitado(res, 64 * 1024), idAniList);
    } catch {
      return null;
    }
  }

  return async function atender(req: Request): Promise<Response> {
    if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
    if (req.method !== "POST")
      return responder({ erro: "método não permitido" }, 405);

    const url = env.get("SUPABASE_URL")?.replace(/\/$/, "");
    const publicavel = chaveDoAmbiente(
      env,
      "SUPABASE_PUBLISHABLE_KEYS",
      "SUPABASE_ANON_KEY",
    );
    const segredo = chaveDoAmbiente(
      env,
      "SUPABASE_SECRET_KEYS",
      "SUPABASE_SERVICE_ROLE_KEY",
    );
    if (!url || !publicavel || !segredo)
      return responder({ erro: "serviço indisponível" }, 503);

    // O token da SESSÃO. A chave publicável (`sb_…`) não é sessão de
    // ninguém, mesmo passando pelo gateway.
    const bearer = /^Bearer\s+(\S+)$/i.exec(
      req.headers.get("authorization") || "",
    )?.[1];
    if (!bearer || bearer.startsWith("sb_"))
      return responder({ erro: "não autorizado" }, 401);

    let usuario: string;
    try {
      const auth = await rede(`${url}/auth/v1/user`, {
        headers: { apikey: publicavel, Authorization: `Bearer ${bearer}` },
        signal: AbortSignal.timeout(ESPERA_MS),
        redirect: "error",
      });
      if (!auth.ok) return responder({ erro: "não autorizado" }, 401);
      const dados = (await jsonLimitado(auth, 64 * 1024)) as { id?: unknown };
      if (typeof dados?.id !== "string" || !UUID.test(dados.id)) {
        return responder({ erro: "não autorizado" }, 401);
      }
      usuario = dados.id;
    } catch {
      return responder({ erro: "não foi possível conferir a sessão" }, 502);
    }

    let pedido: Pedido | null;
    try {
      pedido = pedidoDoCliente(await jsonLimitado(req, 2048));
    } catch {
      return responder({ midia_id: null, erro: "pedido inválido" }, 400);
    }
    if (!pedido)
      return responder({ midia_id: null, erro: "fonte não suportada" }, 400);

    // ---------- 2. antes de gastar a fonte ----------
    let reserva: string | null = null;
    try {
      const preparo = await rpc(url, segredo, "preparar_consulta_catalogo", {
        p_usuario: usuario,
        p_fonte: pedido.fonte,
        p_tipo: pedido.tipo,
        p_id: pedido.id,
      });
      if (!preparo.ok) return responder({ erro: "catálogo indisponível" }, 503);
      const { midia_id, consultar } = (preparo.valor || {}) as {
        midia_id?: unknown;
        consultar?: unknown;
      };
      reserva =
        typeof midia_id === "string" && UUID.test(midia_id) ? midia_id : null;
      if (consultar !== true) {
        return reserva
          ? responder({ midia_id: reserva })
          : responder({ erro: "limite de consultas" }, 429);
      }
    } catch {
      return responder({ erro: "catálogo indisponível" }, 503);
    }

    // ---------- 3. a fonte ----------
    let fonte: { status: number; corpo: unknown };
    try {
      fonte = await consultarFonte(pedido, env.get("TMDB_KEY") || null);
    } catch {
      return reserva
        ? responder({ midia_id: reserva })
        : responder({ erro: "fonte indisponível" }, 502);
    }
    if (fonte.status !== 200) {
      if (reserva) return responder({ midia_id: reserva });
      if (fonte.status === 404) return responder({ midia_id: null });
      if (fonte.status === 429)
        return responder({ erro: "fonte ocupada" }, 429);
      return responder({ erro: "fonte indisponível" }, 502);
    }

    const verificado = verificar(pedido, fonte.corpo);
    if (!verificado) return responder({ midia_id: null });
    if (pedido.fonte === "mangadex" && verificado.p_ids.anilist) {
      verificado.p_capa_url = await capaPeloAniList(verificado.p_ids.anilist);
    }

    // ---------- 4. a gravação ----------
    try {
      const gravacao = await rpc(
        url,
        segredo,
        "registrar_catalogo_verificado",
        {
          p_usuario: usuario,
          ...verificado,
        },
      );
      if (!gravacao.ok) {
        return reserva
          ? responder({ midia_id: reserva })
          : responder({ erro: "catálogo indisponível" }, 503);
      }
      const id =
        typeof gravacao.valor === "string" && UUID.test(gravacao.valor)
          ? gravacao.valor
          : null;
      return responder({ midia_id: id });
    } catch {
      return reserva
        ? responder({ midia_id: reserva })
        : responder({ erro: "catálogo indisponível" }, 503);
    }
  };
}
