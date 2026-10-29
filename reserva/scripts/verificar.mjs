#!/usr/bin/env node
// Teste de fumaça da API no ar (reserva OU o que o front vai usar).
//   API=https://api.estanty.com.br ANON=eyJ... [EMAIL=… SENHA=…] node scripts/verificar.mjs
// Com EMAIL/SENHA também entra, lê a estante e confere o Realtime.
const API = (process.env.API || "").replace(/\/$/, "");
const ANON = process.env.ANON;
if (!API || !ANON) { console.error("Defina API e ANON."); process.exit(2); }

let falhas = 0;
const ok = (nome, cond, detalhe = "") => {
  console.log(`${cond ? "✔" : "✘"} ${nome}${cond ? "" : ` — ${detalhe}`}`);
  if (!cond) falhas++;
};
const H = { apikey: ANON, authorization: `Bearer ${ANON}` };

const saude = await fetch(`${API}/saude`).catch((e) => ({ status: 0, e }));
ok("gateway e banco de pé (/saude)", saude.status === 200, `status ${saude.status}`);

const rpc = await fetch(`${API}/rest/v1/rpc/nick_disponivel`, {
  method: "POST", headers: { ...H, "content-type": "application/json" }, body: JSON.stringify({ p_nick: "zzverificarzz" }),
}).catch(() => ({ status: 0 }));
ok("PostgREST responde a uma função pública (rpc/nick_disponivel)", rpc.status === 200, `status ${rpc.status}`);

const tabela = await fetch(`${API}/rest/v1/obras?select=id&limit=1`, { headers: H }).catch(() => ({ status: 0 }));
const corpo = tabela.status === 200 ? await tabela.json() : null;
ok("RLS: visitante (anon) não lê nenhuma obra", tabela.status === 200 && Array.isArray(corpo) && corpo.length === 0, `status ${tabela.status}`);

const raiz = await fetch(`${API}/rest/v1/`, { headers: H }).catch(() => ({ status: 0 }));
ok("esquema OpenAPI fechado para visitante", raiz.status === 404, `status ${raiz.status}`);

const cors = await fetch(`${API}/auth/v1/token`, { method: "OPTIONS", headers: { origin: "https://estanty.com.br" } }).catch(() => ({ headers: new Headers() }));
ok("CORS libera https://estanty.com.br", cors.headers.get("access-control-allow-origin") === "https://estanty.com.br");

if (process.env.EMAIL && process.env.SENHA) {
  const { createClient } = await import("@supabase/supabase-js");
  const sb = createClient(API, ANON, { auth: { persistSession: false } });
  const { data, error } = await sb.auth.signInWithPassword({ email: process.env.EMAIL, password: process.env.SENHA });
  ok("login com senha existente", !error && !!data?.session, error?.message);
  if (data?.session) {
    const { count, error: e2 } = await sb.from("obras").select("id", { count: "exact", head: true });
    ok(`lê a própria estante (${count ?? "?"} obras)`, !e2, e2?.message);
    const canal = await new Promise((resolve) => {
      const t = setTimeout(() => resolve("TIMEOUT"), 8000);
      sb.channel("verificar").on("postgres_changes", { event: "*", schema: "public", table: "obras", filter: `user_id=eq.${data.user.id}` }, () => {})
        .subscribe((st) => { if (["SUBSCRIBED", "CHANNEL_ERROR", "TIMED_OUT"].includes(st)) { clearTimeout(t); resolve(st); } });
    });
    ok("Realtime assina com sucesso", canal === "SUBSCRIBED", canal);
    await sb.removeAllChannels();
    await sb.auth.signOut();
  }
} else {
  console.log("· (sem EMAIL/SENHA: pulei login, leitura e Realtime)");
}
process.exit(falhas ? 1 : 0);
