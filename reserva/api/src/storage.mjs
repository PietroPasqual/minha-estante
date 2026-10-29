// ============================================================
//  Storage próprio — arquivos em disco, na API que o supabase-js usa.
//
//  Cobre: upload (POST/PUT, multipart ou corpo cru), remove, list,
//  download autenticado, URL pública e URL assinada. As regras são as
//  de `supabase/storage-completo.sql`: três baldes públicos para LEITURA,
//  escrita/listagem/remoção só na PRÓPRIA pasta (`<user_id>/…`), 5 MB e
//  tipos de imagem por balde.
//
//  O disco é a fonte da verdade: não há tabela `storage.objects` neste
//  caminho. Para trocar por S3/R2 depois, só este arquivo muda.
// ============================================================
import { createHash } from "node:crypto";
import { mkdir, open, readdir, rm, stat, writeFile, rename } from "node:fs/promises";
import { createReadStream } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { assinar, verificar } from "./jwt.mjs";
import { json, lerCorpo, lerJson } from "./http.mjs";

const MB5 = 5 * 1024 * 1024;
export const BALDES = {
  avatars: { publico: true, limite: MB5, tipos: ["image/jpeg", "image/png", "image/webp"] },
  capas: {
    publico: true,
    limite: MB5,
    tipos: ["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif", "image/heic"],
  },
  posts: { publico: true, limite: MB5, tipos: ["image/jpeg", "image/png", "image/webp"] },
};

// O tipo vem do CONTEÚDO (bytes iniciais), não do nome nem do cabeçalho:
// a extensão é livre (o app a tira do nome do arquivo da pessoa) e o
// cabeçalho é declaração. Só o que a assinatura confirma como imagem é
// aceito e servido — um HTML renomeado para .jpg não passa.
export function tipoPorConteudo(b) {
  if (b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP") return "image/webp";
  if (b.toString("latin1", 0, 4) === "GIF8") return "image/gif";
  if (b.toString("latin1", 4, 8) === "ftyp") {
    const marca = b.toString("latin1", 8, 12);
    if (marca === "avif" || marca === "avis") return "image/avif";
    if (["heic", "heix", "hevc", "hevx", "mif1", "msf1"].includes(marca)) return "image/heic";
  }
  return null;
}

async function tipoDoArquivo(caminho) {
  const fh = await open(caminho, "r");
  try {
    const buf = Buffer.alloc(16);
    const { bytesRead } = await fh.read(buf, 0, 16, 0);
    return tipoPorConteudo(buf.subarray(0, bytesRead));
  } finally {
    await fh.close();
  }
}

const erro = (res, status, error, message) =>
  json(res, status, { statusCode: String(status), error, message });

// Caminho relativo seguro: sem "..", sem barra inicial, sem NUL, sem
// segmento vazio. Devolve a lista de segmentos ou null.
export function segmentosSeguros(caminho) {
  let txt;
  try { txt = decodeURIComponent(caminho); } catch { return null; }
  if (!txt || txt.includes("\0") || txt.includes("\\")) return null;
  const seg = txt.split("/");
  if (seg.some((s) => s === "" || s === "." || s === "..")) return null;
  return seg;
}

export function criarStorage({ cfg, raiz }) {
  const base = resolve(raiz);

  const arquivoDe = (balde, seg) => {
    const alvo = resolve(join(base, balde, ...seg));
    return alvo.startsWith(join(base, balde) + sep) ? alvo : null;
  };

  function quem(req) {
    const m = /^Bearer\s+(.+)$/i.exec(req.headers.authorization || "");
    const c = m && verificar(m[1], cfg.segredo);
    if (!c) return null;
    if (c.role === "service_role") return { admin: true };
    if (c.role === "authenticated" && c.sub) return { admin: false, id: c.sub };
    return null;
  }

  // Pode mexer neste caminho? (a pasta de topo tem de ser o próprio id)
  const ehDele = (u, seg) => !!u && (u.admin || seg[0] === u.id);

  async function servir(req, res, caminhoFisico, seg) {
    let st;
    try { st = await stat(caminhoFisico); } catch { st = null; }
    const tipo = st?.isFile() ? await tipoDoArquivo(caminhoFisico) : null;
    if (!st || !tipo) return erro(res, 404, "not_found", "Object not found");
    const etag = `"${st.size.toString(16)}-${Math.floor(st.mtimeMs).toString(16)}"`;
    const cab = {
      "content-type": tipo,
      "content-length": st.size,
      etag,
      "last-modified": st.mtime.toUTCString(),
      "cache-control": "public, max-age=3600",
      // O arquivo é de usuário: nunca interpretado como página.
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; sandbox",
      "cross-origin-resource-policy": "cross-origin",
    };
    if (req.headers["if-none-match"] === etag) { res.writeHead(304, cab); return res.end(); }
    res.writeHead(200, cab);
    if (req.method === "HEAD") return res.end();
    createReadStream(caminhoFisico).pipe(res);
  }

  async function gravar(req, res, balde, seg, upsert) {
    const cfgB = BALDES[balde];
    let corpo;
    try { corpo = await lerCorpo(req, cfgB.limite + 64 * 1024); }
    catch { return erro(res, 413, "Payload too large", "The object exceeded the maximum allowed size"); }

    const ct = req.headers["content-type"] || "";
    let bytes = corpo;
    let tipoEnviado = ct.split(";")[0].trim();
    if (/^multipart\/form-data/i.test(ct)) {
      let form;
      try {
        form = await new Request("http://x/", { method: "POST", headers: { "content-type": ct }, body: corpo }).formData();
      } catch { return erro(res, 400, "invalid_request", "multipart inválido"); }
      const arq = [...form.values()].find((v) => typeof v === "object" && typeof v.arrayBuffer === "function");
      if (!arq) return erro(res, 400, "invalid_request", "arquivo ausente");
      bytes = Buffer.from(await arq.arrayBuffer());
      tipoEnviado = arq.type;
    }
    if (bytes.length > cfgB.limite) {
      return erro(res, 413, "Payload too large", "The object exceeded the maximum allowed size");
    }
    // Vale o que o conteúdo é; o declarado só não pode contradizê-lo.
    const tipoReal = tipoPorConteudo(bytes);
    if (!tipoReal || !cfgB.tipos.includes(tipoReal)) {
      return erro(res, 415, "invalid_mime_type", "mime type not supported");
    }
    if (tipoEnviado && tipoEnviado !== "application/octet-stream" && tipoEnviado !== tipoReal) {
      return erro(res, 415, "invalid_mime_type", "mime type não confere com o conteúdo");
    }

    const alvo = arquivoDe(balde, seg);
    if (!alvo) return erro(res, 400, "invalid_request", "caminho inválido");
    let existe = false;
    try { existe = (await stat(alvo)).isFile(); } catch { /* novo */ }
    if (existe && !upsert) return erro(res, 409, "Duplicate", "The resource already exists");
    await mkdir(dirname(alvo), { recursive: true });
    const tmp = `${alvo}.${process.pid}.tmp`;
    await writeFile(tmp, bytes);
    await rename(tmp, alvo); // troca atômica: leitor nunca vê arquivo pela metade
    return json(res, 200, { Id: createHash("sha1").update(`${balde}/${seg.join("/")}`).digest("hex"), Key: `${balde}/${seg.join("/")}` });
  }

  async function listar(res, balde, corpo, usuario) {
    const prefixo = String(corpo.prefix || "");
    const seg = prefixo ? segmentosSeguros(prefixo.replace(/\/$/, "")) : [];
    if (!seg) return erro(res, 400, "invalid_request", "prefixo inválido");
    // Sem pasta de topo = listaria as pastas de todo mundo. Só o admin.
    if (!seg.length ? !usuario?.admin : !ehDele(usuario, seg)) return json(res, 200, []);
    const dir = seg.length ? arquivoDe(balde, [...seg, "x"]) : join(base, balde, "x");
    if (!dir) return json(res, 200, []);
    let nomes;
    try { nomes = await readdir(dirname(dir), { withFileTypes: true }); } catch { return json(res, 200, []); }
    const busca = String(corpo.search || "").toLowerCase();
    const itens = [];
    for (const e of nomes) {
      if (e.name.endsWith(".tmp")) continue;
      if (busca && !e.name.toLowerCase().includes(busca)) continue;
      if (e.isDirectory()) { itens.push({ name: e.name, id: null, updated_at: null, created_at: null, last_accessed_at: null, metadata: null }); continue; }
      if (!e.isFile()) continue;
      const st = await stat(join(dirname(dir), e.name));
      itens.push({
        name: e.name,
        id: createHash("sha1").update(`${balde}/${[...seg, e.name].join("/")}`).digest("hex"),
        updated_at: st.mtime.toISOString(),
        created_at: st.birthtime.toISOString(),
        last_accessed_at: st.atime.toISOString(),
        metadata: { size: st.size, mimetype: (await tipoDoArquivo(join(dirname(dir), e.name))) || "application/octet-stream", cacheControl: "max-age=3600" },
      });
    }
    itens.sort((a, b) => a.name.localeCompare(b.name));
    const off = Math.max(0, Number(corpo.offset) || 0);
    const lim = Math.min(1000, Math.max(1, Number(corpo.limit) || 100));
    return json(res, 200, itens.slice(off, off + lim));
  }

  async function remover(res, balde, corpo, usuario) {
    const prefixos = Array.isArray(corpo.prefixes) ? corpo.prefixes : [];
    const removidos = [];
    for (const p of prefixos) {
      const seg = segmentosSeguros(String(p));
      const alvo = seg && ehDele(usuario, seg) ? arquivoDe(balde, seg) : null;
      if (!alvo) continue; // fora da pasta própria: ignora em silêncio, como a RLS faria
      try {
        if ((await stat(alvo)).isFile()) {
          await rm(alvo);
          removidos.push({ name: seg.join("/"), bucket_id: balde, id: createHash("sha1").update(`${balde}/${seg.join("/")}`).digest("hex") });
        }
      } catch { /* já não existia */ }
    }
    return json(res, 200, removidos);
  }

  async function tratar(req, res, url) {
    const rota = url.pathname.replace(/^\/storage\/v1/, "");
    const m = /^\/object\/(?:(public|authenticated|sign|list)\/)?([^/]+)(?:\/(.+))?$/.exec(rota);
    if (!m) return erro(res, 404, "not_found", "Rota de storage desconhecida");
    const [, modo, balde, resto] = m;
    if (!BALDES[balde]) return erro(res, 404, "Bucket not found", "Bucket not found");
    const usuario = quem(req);
    const seg = resto ? segmentosSeguros(resto) : null;
    if (resto && !seg) return erro(res, 400, "invalid_request", "caminho inválido");

    // Leitura pública
    if (modo === "public" && ["GET", "HEAD"].includes(req.method) && seg) {
      if (!BALDES[balde].publico) return erro(res, 404, "not_found", "Object not found");
      const f = arquivoDe(balde, seg);
      return f ? servir(req, res, f, seg) : erro(res, 404, "not_found", "Object not found");
    }

    // URL assinada: GET com token / POST para gerar
    if (modo === "sign" && seg) {
      if (req.method === "GET") {
        const c = verificar(url.searchParams.get("token"), cfg.segredo);
        if (!c || c.url !== `${balde}/${seg.join("/")}`) return erro(res, 400, "invalid_signature", "invalid signature");
        const f = arquivoDe(balde, seg);
        return f ? servir(req, res, f, seg) : erro(res, 404, "not_found", "Object not found");
      }
      if (req.method === "POST") {
        if (!ehDele(usuario, seg)) return erro(res, 404, "not_found", "Object not found");
        const { expiresIn } = await lerJson(req);
        const token = assinar({ url: `${balde}/${seg.join("/")}` }, cfg.segredo, { expiraEm: Math.min(Number(expiresIn) || 3600, 7 * 86400) });
        return json(res, 200, { signedURL: `/object/sign/${balde}/${seg.map(encodeURIComponent).join("/")}?token=${token}` });
      }
    }

    // Listagem
    if (modo === "list" && req.method === "POST") return listar(res, balde, await lerJson(req), usuario);

    // Download autenticado (própria pasta)
    if ((modo === "authenticated" || !modo) && ["GET", "HEAD"].includes(req.method) && seg) {
      if (!ehDele(usuario, seg)) return erro(res, 404, "not_found", "Object not found");
      const f = arquivoDe(balde, seg);
      return f ? servir(req, res, f, seg) : erro(res, 404, "not_found", "Object not found");
    }

    // Escrita
    if (!modo && seg && (req.method === "POST" || req.method === "PUT")) {
      if (!usuario) return erro(res, 401, "Unauthorized", "Invalid JWT");
      if (!ehDele(usuario, seg) || seg.length < 2) {
        return erro(res, 403, "Unauthorized", "new row violates row-level security policy");
      }
      const upsert = String(req.headers["x-upsert"]) === "true" || req.method === "PUT";
      return gravar(req, res, balde, seg, upsert);
    }

    // Remoção (por lista de caminhos)
    if (!modo && !seg && req.method === "DELETE") {
      if (!usuario) return erro(res, 401, "Unauthorized", "Invalid JWT");
      return remover(res, balde, await lerJson(req), usuario);
    }

    return erro(res, 404, "not_found", "Rota de storage desconhecida");
  }

  return { tratar };
}
