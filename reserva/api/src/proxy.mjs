// Repasse HTTP em streaming (PostgREST e funções). Sem bufferizar corpo.
import http from "node:http";
import { verificar, tokenDaRequisicao } from "./jwt.mjs";
import { json } from "./http.mjs";

const SALTAR = new Set(["connection", "keep-alive", "transfer-encoding", "upgrade", "host", "content-length"]);

function repassar(req, res, alvo, caminho, cabecalhosExtras = {}, timeoutMs = 60_000) {
  const destino = new URL(caminho, alvo);
  const cab = {};
  for (const [k, v] of Object.entries(req.headers)) if (!SALTAR.has(k)) cab[k] = v;
  Object.assign(cab, cabecalhosExtras, { host: destino.host });
  if (req.headers["content-length"]) cab["content-length"] = req.headers["content-length"];
  if (req.headers["transfer-encoding"]) cab["transfer-encoding"] = req.headers["transfer-encoding"];

  const saida = http.request(
    { hostname: destino.hostname, port: destino.port, path: destino.pathname + destino.search, method: req.method, headers: cab, timeout: timeoutMs },
    (r) => {
      const h = {};
      for (const [k, v] of Object.entries(r.headers)) if (!["connection", "keep-alive", "transfer-encoding"].includes(k)) h[k] = v;
      res.writeHead(r.statusCode, h);
      r.pipe(res);
    },
  );
  saida.on("timeout", () => saida.destroy(new Error("timeout")));
  saida.on("error", () => {
    if (!res.headersSent) json(res, 502, { message: "serviço de destino indisponível" });
    else res.destroy();
  });
  req.pipe(saida);
}

export function criarProxyRest({ cfg }) {
  return function rest(req, res, url) {
    const caminho = url.pathname.replace(/^\/rest\/v1/, "") + url.search;
    const token = tokenDaRequisicao(req.headers);
    if (!token) return json(res, 401, { message: "No API key found in request", hint: "No `apikey` request header or url param was found." });
    // O esquema da API (OpenAPI) só para a chave de serviço.
    if (url.pathname.replace(/\/$/, "") === "/rest/v1") {
      const c = verificar(token, cfg.segredo);
      if (c?.role !== "service_role") return json(res, 404, { message: "Not found" });
    }
    repassar(req, res, cfg.postgrestUrl, caminho || "/", { authorization: `Bearer ${token}` });
  };
}

export function criarProxyFuncoes({ cfg }) {
  return function funcoes(req, res, url) {
    const m = /^\/functions\/v1\/([a-z0-9-]+)\/?$/.exec(url.pathname);
    if (!m) return json(res, 404, { message: "Function not found" });
    // Como o Supabase com verify_jwt: qualquer JWT válido do projeto (anon, usuário ou serviço).
    const claims = verificar(tokenDaRequisicao(req.headers), cfg.segredo);
    if (!claims) return json(res, 401, { code: 401, message: "Invalid JWT" });
    repassar(req, res, cfg.funcoesUrl, `/${m[1]}${url.search}`, { authorization: req.headers.authorization || "" }, 150_000);
  };
}
