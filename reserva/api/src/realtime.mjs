// ============================================================
//  Realtime próprio — o protocolo Phoenix (v2, arrays JSON) que o
//  supabase-js fala, só com o recurso que o app usa: `postgres_changes`.
//
//  Como funciona:
//   1. um gatilho no Postgres (reserva/sql/20-realtime.sql) faz
//      `pg_notify('estanty_mudanca', {t, op, id, old})` a cada mudança
//      em obras / mensagens / grupo_mensagens;
//   2. este módulo ouve o canal (LISTEN) e, para cada inscrito, RELÊ a
//      linha COM O PAPEL DELE — assim a RLS decide quem pode ver, e o
//      aviso nunca carrega linha que a pessoa não leria;
//   3. DELETE não tem linha para reler: só vai para o DONO da linha
//      (`user_id` = quem está inscrito), e só com o `id`.
//
//  Fora de escopo (o app não usa): presence e broadcast. Respondem "ok"
//  e não fazem nada, para o cliente não ficar esperando.
// ============================================================
import { WebSocketServer } from "ws";
import { verificar } from "./jwt.mjs";

const FILTRO_RE = /^([a-z_][a-z0-9_]*)=eq\.([A-Za-z0-9_.:-]+)$/;
const EVENTOS = new Set(["*", "INSERT", "UPDATE", "DELETE"]);

export function criarRealtime({ cfg, fonte, log = () => {} }) {
  const wss = new WebSocketServer({ noServer: true });
  let proximoId = 1;
  const conexoes = new Set();

  const enviar = (ws, msg) => ws.readyState === 1 && ws.send(JSON.stringify(msg));

  function validarSub(f) {
    if (!f || typeof f !== "object") return null;
    if (f.schema !== "public" || !cfg.tabelasRealtime.includes(f.table)) return null;
    if (!EVENTOS.has(f.event)) return null;
    let filtro = null;
    if (f.filter) {
      const m = FILTRO_RE.exec(f.filter);
      if (!m) return null;
      filtro = { coluna: m[1], valor: m[2] };
    }
    return { event: f.event, schema: "public", table: f.table, filter: f.filter, filtro };
  }

  function aoReceber(ws, estado, bruto) {
    let msg;
    try { msg = JSON.parse(bruto.toString()); } catch { return; }
    if (!Array.isArray(msg) || msg.length < 5) return;
    const [joinRef, ref, topic, evento, payload] = msg;
    const responder = (status, response = {}) =>
      enviar(ws, [joinRef, ref, topic, "phx_reply", { status, response }]);

    if (topic === "phoenix" && evento === "heartbeat") {
      return enviar(ws, [null, ref, "phoenix", "phx_reply", { status: "ok", response: {} }]);
    }

    if (evento === "phx_join") {
      const token = payload?.access_token || estado.apikey;
      const claims = verificar(token, cfg.segredo);
      if (!claims || !["anon", "authenticated"].includes(claims.role)) {
        return responder("error", { reason: "Invalid JWT" });
      }
      const pedidos = payload?.config?.postgres_changes ?? [];
      const subs = [];
      for (const p of pedidos) {
        const s = validarSub(p);
        if (!s) return responder("error", { reason: "Unsupported postgres_changes filter" });
        subs.push({ ...s, id: proximoId++ });
      }
      estado.canais.set(topic, { joinRef, claims, subs });
      responder("ok", {
        postgres_changes: subs.map(({ id, event, schema, table, filter }) => ({
          id, event, schema, table, ...(filter ? { filter } : {}),
        })),
      });
      if (subs.length) {
        enviar(ws, [joinRef, null, topic, "system", {
          message: "Subscribed to PostgreSQL", status: "ok", extension: "postgres_changes", channel: topic.replace(/^realtime:/, ""),
        }]);
      }
      return;
    }

    const canal = estado.canais.get(topic);
    if (evento === "access_token") {
      const claims = verificar(payload?.access_token, cfg.segredo);
      if (canal && claims && ["anon", "authenticated"].includes(claims.role)) canal.claims = claims;
      return responder(claims ? "ok" : "error", claims ? {} : { reason: "Invalid JWT" });
    }
    if (evento === "phx_leave") {
      estado.canais.delete(topic);
      responder("ok");
      return enviar(ws, [joinRef, null, topic, "phx_close", {}]);
    }
    // presence / broadcast: aceita e ignora
    if (canal) return responder("ok");
  }

  async function despachar(mudanca) {
    const { t: tabela, op, id, old: antigo } = mudanca;
    for (const estado of conexoes) {
      for (const [topic, canal] of estado.canais) {
        const alvos = canal.subs.filter((s) => s.table === tabela && (s.event === "*" || s.event === op));
        if (!alvos.length) continue;
        try {
          let registro = {};
          let linha = null;
          if (op === "DELETE") {
            // Sem linha para reler: só o dono é avisado, e só com o id.
            if (!antigo || canal.claims.role !== "authenticated" || antigo.user_id !== canal.claims.sub) continue;
            linha = antigo;
            registro = { id: antigo.id ?? id };
          } else {
            linha = await fonte.lerComoUsuario(tabela, id, canal.claims);
            if (!linha) continue; // a RLS não deixa esta pessoa ver
            registro = linha;
          }
          const ids = alvos
            .filter((s) => !s.filtro || String(linha[s.filtro.coluna]) === s.filtro.valor)
            .map((s) => s.id);
          if (!ids.length) continue;
          enviar(estado.ws, [canal.joinRef, null, topic, "postgres_changes", {
            ids,
            data: {
              schema: "public",
              table: tabela,
              commit_timestamp: new Date().toISOString(),
              type: op,
              columns: [],
              record: op === "DELETE" ? {} : registro,
              old_record: op === "INSERT" ? {} : { id: linha.id ?? id },
              errors: null,
            },
          }]);
        } catch (e) {
          log("realtime: falha ao despachar", e.message);
        }
      }
    }
  }

  fonte.aoMudar((m) => { despachar(m).catch((e) => log("realtime", e.message)); });

  return {
    // Chamado pelo servidor HTTP no evento `upgrade`.
    aceitar(req, socket, head, url) {
      wss.handleUpgrade(req, socket, head, (ws) => {
        const estado = { ws, apikey: url.searchParams.get("apikey"), canais: new Map() };
        conexoes.add(estado);
        ws.on("message", (b) => aoReceber(ws, estado, b));
        ws.on("close", () => conexoes.delete(estado));
        ws.on("error", () => conexoes.delete(estado));
      });
    },
    fechar() { for (const e of conexoes) e.ws.terminate(); wss.close(); },
    total: () => conexoes.size,
  };
}

// ---------- a fonte de verdade: Postgres ----------
const IDENT = /^[a-z_][a-z0-9_]*$/;

export function fontePg({ pool, criarCliente, log = () => {} }) {
  const ouvintes = new Set();
  let parado = false;

  async function ouvir(tentativa = 0) {
    if (parado) return;
    const c = criarCliente();
    const recomecar = () => {
      c.removeAllListeners();
      c.end().catch(() => {});
      if (!parado) setTimeout(() => ouvir(tentativa + 1), Math.min(30_000, 500 * 2 ** tentativa));
    };
    c.on("error", (e) => { log("LISTEN caiu:", e.message); recomecar(); });
    c.on("end", recomecar);
    c.on("notification", (n) => {
      try { const m = JSON.parse(n.payload); for (const f of ouvintes) f(m); }
      catch (e) { log("aviso ilegível:", e.message); }
    });
    try {
      await c.connect();
      await c.query("listen estanty_mudanca");
      tentativa = 0;
    } catch (e) {
      log("LISTEN não conectou:", e.message);
      recomecar();
    }
  }
  ouvir();

  return {
    aoMudar: (cb) => ouvintes.add(cb),
    parar: () => { parado = true; },
    // A linha, como esta pessoa a enxerga (a RLS decide).
    async lerComoUsuario(tabela, id, claims) {
      if (!IDENT.test(tabela)) return null;
      const papel = claims.role === "authenticated" ? "authenticated" : "anon";
      const cli = await pool.connect();
      try {
        await cli.query("begin");
        await cli.query(`set local role ${papel}`);
        await cli.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(claims)]);
        const r = await cli.query(`select to_jsonb(t) as r from public.${tabela} t where id = $1`, [id]);
        await cli.query("commit");
        return r.rows[0]?.r ?? null;
      } catch (e) {
        await cli.query("rollback").catch(() => {});
        throw e;
      } finally {
        cli.release();
      }
    },
  };
}
