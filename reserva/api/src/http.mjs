// Utilidades HTTP comuns: corpo, resposta JSON, CORS e limite de taxa.
export async function lerCorpo(req, limite = 1_000_000) {
  const partes = [];
  let total = 0;
  for await (const p of req) {
    total += p.length;
    if (total > limite) throw Object.assign(new Error("corpo grande demais"), { status: 413 });
    partes.push(p);
  }
  return Buffer.concat(partes);
}

export async function lerJson(req) {
  const buf = await lerCorpo(req);
  if (!buf.length) return {};
  try {
    return JSON.parse(buf.toString());
  } catch {
    throw Object.assign(new Error("JSON inválido"), { status: 400 });
  }
}

export function json(res, status, corpo, extra = {}) {
  const txt = corpo === undefined ? "" : JSON.stringify(corpo);
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", ...extra });
  res.end(txt);
}

const CABECALHOS_PERMITIDOS = [
  "authorization", "apikey", "content-type", "x-client-info", "prefer", "range",
  "accept-profile", "content-profile", "x-upsert", "cache-control", "x-supabase-api-version",
  "x-cron-secret",
].join(", ");

// Origem não listada não recebe `allow-origin`: o navegador bloqueia
// sozinho. Lista vazia = ninguém de navegador (só servidor-a-servidor).
export function cors(req, res, origens) {
  const origem = req.headers.origin;
  if (origem && origens.includes(origem)) {
    res.setHeader("access-control-allow-origin", origem);
    res.setHeader("vary", "Origin");
    res.setHeader("access-control-allow-headers", CABECALHOS_PERMITIDOS);
    res.setHeader("access-control-allow-methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
    res.setHeader("access-control-expose-headers", "content-range, content-length, content-type");
    res.setHeader("access-control-max-age", "86400");
  }
}

// Janela deslizante simples, em memória. Basta para uma instância só.
export function limitador({ max, janelaMs, agora = Date.now }) {
  const marcas = new Map();
  return function permitir(chave) {
    const t = agora();
    const lista = (marcas.get(chave) || []).filter((x) => t - x < janelaMs);
    if (lista.length >= max) {
      marcas.set(chave, lista);
      return false;
    }
    lista.push(t);
    marcas.set(chave, lista);
    if (marcas.size > 10_000) for (const [k, v] of marcas) if (!v.some((x) => t - x < janelaMs)) marcas.delete(k);
    return true;
  };
}

export function ipDe(req) {
  const xf = req.headers["x-forwarded-for"];
  return (xf ? String(xf).split(",")[0].trim() : req.socket.remoteAddress) || "?";
}
