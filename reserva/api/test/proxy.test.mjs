import { test, after } from "node:test";
import assert from "node:assert/strict";
import { subir, servidorFalso, SITE } from "./ajuda.mjs";

const abertos = [];
after(async () => { for (const a of abertos) await a.parar(); });

test("/rest/v1 chega ao PostgREST com o token do usuário e sem o prefixo", async () => {
  const pg = await servidorFalso((p, res) => { res.writeHead(200, { "content-type": "application/json", "content-range": "0-0/1" }); res.end('[{"id":1}]'); });
  const s = await subir({ postgrestUrl: pg.url });
  abertos.push(pg, s);
  const sb = s.cliente();
  const cad = await sb.auth.signUp({ email: "a@x.com", password: "senha123" });
  const { data, error } = await sb.from("obras").select("id").eq("user_id", cad.data.user.id);
  assert.equal(error, null);
  assert.deepEqual(data, [{ id: 1 }]);
  const p = pg.pedidos.at(-1);
  assert.match(p.caminho, /^\/obras\?select=id&user_id=eq\./);
  assert.equal(p.cab.authorization, `Bearer ${cad.data.session.access_token}`);
});

test("sem Authorization, a apikey (anon) vira o token — como o Supabase faz", async () => {
  const pg = await servidorFalso((p, res) => { res.writeHead(200); res.end("[]"); });
  const s = await subir({ postgrestUrl: pg.url });
  abertos.push(pg, s);
  const r = await fetch(`${s.url}/rest/v1/midias?select=id`, { headers: { apikey: s.chaves.anon } });
  assert.equal(r.status, 200);
  assert.equal(pg.pedidos.at(-1).cab.authorization, `Bearer ${s.chaves.anon}`);
  assert.equal((await fetch(`${s.url}/rest/v1/midias`)).status, 401);
});

test("rpc com corpo JSON atravessa inteiro", async () => {
  const pg = await servidorFalso((p, res) => { res.writeHead(200, { "content-type": "application/json" }); res.end("true"); });
  const s = await subir({ postgrestUrl: pg.url });
  abertos.push(pg, s);
  const { data } = await s.cliente().rpc("nick_disponivel", { p_nick: "maria" });
  assert.equal(data, true);
  assert.equal(pg.pedidos.at(-1).caminho, "/rpc/nick_disponivel");
  assert.deepEqual(JSON.parse(pg.pedidos.at(-1).corpo), { p_nick: "maria" });
});

test("o esquema OpenAPI da raiz só aparece para a chave de serviço", async () => {
  const pg = await servidorFalso((p, res) => { res.writeHead(200); res.end("{}"); });
  const s = await subir({ postgrestUrl: pg.url });
  abertos.push(pg, s);
  assert.equal((await fetch(`${s.url}/rest/v1/`, { headers: { apikey: s.chaves.anon } })).status, 404);
  assert.equal((await fetch(`${s.url}/rest/v1/`, { headers: { apikey: s.chaves.service_role } })).status, 200);
});

test("PostgREST fora do ar vira 502 limpo, sem derrubar o gateway", async () => {
  const s = await subir({ postgrestUrl: "http://127.0.0.1:1" });
  abertos.push(s);
  const r = await fetch(`${s.url}/rest/v1/obras`, { headers: { apikey: s.chaves.anon } });
  assert.equal(r.status, 502);
  assert.equal((await fetch(`${s.url}/saude`)).status, 200);
});

test("funções: exigem JWT do projeto e repassam o corpo", async () => {
  const fn = await servidorFalso((p, res) => { res.writeHead(200, { "content-type": "application/json" }); res.end('{"ok":true}'); });
  const s = await subir({ funcoesUrl: fn.url });
  abertos.push(fn, s);
  const { data, error } = await s.cliente().functions.invoke("buscar-tmdb", { body: { nome: "Berserk" } });
  assert.equal(error, null);
  assert.deepEqual(data, { ok: true });
  assert.equal(fn.pedidos.at(-1).caminho, "/buscar-tmdb");
  assert.deepEqual(JSON.parse(fn.pedidos.at(-1).corpo), { nome: "Berserk" });

  const sem = await fetch(`${s.url}/functions/v1/buscar-tmdb`, { method: "POST" });
  assert.equal(sem.status, 401);
  const falso = await fetch(`${s.url}/functions/v1/buscar-tmdb`, { method: "POST", headers: { authorization: "Bearer a.b.c" } });
  assert.equal(falso.status, 401);
  const estranho = await fetch(`${s.url}/functions/v1/..%2Fx`, { method: "POST", headers: { authorization: `Bearer ${s.chaves.anon}` } });
  assert.equal(estranho.status, 404);
});

test("CORS também vale para o preflight de funções e rest", async () => {
  const s = await subir();
  abertos.push(s);
  const r = await fetch(`${s.url}/rest/v1/obras`, { method: "OPTIONS", headers: { origin: SITE, "access-control-request-headers": "apikey,authorization,prefer" } });
  assert.equal(r.status, 204);
  assert.match(r.headers.get("access-control-allow-headers"), /prefer/);
});
