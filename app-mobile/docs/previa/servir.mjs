// node servir.mjs <pasta> <porta> — estático, com volta ao index.html e os
// cabeçalhos que o SQLite do navegador pede (SharedArrayBuffer).
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
const [raiz, porta] = [process.argv[2], Number(process.argv[3] || 8080)];
const TIPOS = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".ttf": "font/ttf", ".woff2": "font/woff2", ".wasm": "application/wasm", ".ico": "image/x-icon", ".jpg": "image/jpeg" };
createServer(async (req, res) => {
  const caminho = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
  let arquivo = join(raiz, caminho);
  try { if ((await stat(arquivo)).isDirectory()) arquivo = join(arquivo, "index.html"); }
  catch { arquivo = extname(caminho) ? arquivo : join(raiz, "index.html"); }
  try {
    const corpo = await readFile(arquivo);
    res.writeHead(200, { "content-type": TIPOS[extname(arquivo)] ?? "application/octet-stream", "cross-origin-opener-policy": "same-origin", "cross-origin-embedder-policy": "credentialless" });
    res.end(corpo);
  } catch { res.writeHead(404); res.end("nao achei"); }
}).listen(porta, () => console.log("servindo", raiz, porta));
