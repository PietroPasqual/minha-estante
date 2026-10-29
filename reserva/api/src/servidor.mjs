// ============================================================
//  estanty-api — a porta de entrada. Uma URL só para o front:
//    /rest/v1   → PostgREST          /auth/v1    → auth próprio
//    /storage/v1→ arquivos em disco  /functions/v1→ funções Deno
//    /realtime/v1/websocket          /saude
// ============================================================
import http from "node:http";
import { pathToFileURL } from "node:url";
import { readFile } from "node:fs/promises";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { lerConfig } from "./config.mjs";
import { cors, json, limitador } from "./http.mjs";
import { criarAuth, repoPg } from "./auth.mjs";
import { criarStorage } from "./storage.mjs";
import { criarRealtime, fontePg } from "./realtime.mjs";
import { criarProxyRest, criarProxyFuncoes } from "./proxy.mjs";
import { criarEmail } from "./email.mjs";
import { criarAgendador } from "./agendador.mjs";

export function criarServidor({ cfg, repo, fonte, enviarEmail, saude = async () => true, log = console.log }) {
  const auth = criarAuth({
    repo, cfg, enviarEmail,
    limite: limitador({ max: 20, janelaMs: 60_000 }),
  });
  const storage = criarStorage({ cfg, raiz: cfg.arquivosDir });
  const realtime = criarRealtime({ cfg, fonte, log });
  const rest = criarProxyRest({ cfg });
  const funcoes = criarProxyFuncoes({ cfg });

  const servidor = http.createServer(async (req, res) => {
    cors(req, res, cfg.origens);
    if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }
    const url = new URL(req.url, "http://x");
    try {
      if (url.pathname === "/saude") {
        const ok = await saude().catch(() => false);
        return json(res, ok ? 200 : 503, { ok });
      }
      if (url.pathname.startsWith("/auth/v1/")) return await auth.tratar(req, res, url);
      if (url.pathname.startsWith("/storage/v1/")) return await storage.tratar(req, res, url);
      if (url.pathname.startsWith("/rest/v1")) return rest(req, res, url);
      if (url.pathname.startsWith("/functions/v1/")) return funcoes(req, res, url);
      return json(res, 404, { message: "Not found" });
    } catch (e) {
      log("erro:", req.method, url.pathname, e.message);
      if (!res.headersSent) json(res, e.status || 500, { message: e.status ? e.message : "Erro interno" });
      else res.destroy();
    }
  });

  servidor.on("upgrade", (req, socket, head) => {
    const url = new URL(req.url, "http://x");
    if (url.pathname !== "/realtime/v1/websocket") return socket.destroy();
    realtime.aceitar(req, socket, head, url);
  });
  servidor.on("close", () => realtime.fechar());
  return servidor;
}

// ---------- execução real ----------
async function principal() {
  const cfg = lerConfig();
  const pool = new pg.Pool({ connectionString: cfg.databaseUrl, max: 10 });
  const log = (...a) => console.log(new Date().toISOString(), ...a);
  const fonte = fontePg({ pool, criarCliente: () => new pg.Client({ connectionString: cfg.databaseUrl }), log });
  const servidor = criarServidor({
    cfg, log, fonte,
    repo: repoPg(pool),
    enviarEmail: criarEmail({ chave: cfg.resendKey, de: cfg.emailDe, log }),
    saude: async () => (await pool.query("select 1")).rowCount === 1,
  });

  const jobs = JSON.parse(await readFile(join(dirname(fileURLToPath(import.meta.url)), "..", "jobs.json"), "utf8"));
  criarAgendador({
    jobs, log,
    executar: async (j) => {
      if (j.sql) return pool.query(j.sql);
      const r = await fetch(`${cfg.funcoesUrl}/${j.funcao}`, {
        method: "POST",
        headers: { "x-cron-secret": process.env.CRON_SECRET || "" },
        signal: AbortSignal.timeout(150_000),
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
    },
  }).iniciar();

  servidor.listen(cfg.porta, "0.0.0.0", () => log(`estanty-api na porta ${cfg.porta}`));
  const sair = () => { fonte.parar(); servidor.close(); pool.end().finally(() => process.exit(0)); };
  process.on("SIGTERM", sair);
  process.on("SIGINT", sair);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  principal().catch((e) => { console.error(e.message); process.exit(1); });
}
