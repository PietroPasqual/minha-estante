import { test, after } from "node:test";
import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import { subir, SITE, SEGREDO } from "./ajuda.mjs";
import { assinar } from "../src/jwt.mjs";

const abertos = [];
const novo = async (o) => { const s = await subir(o); abertos.push(s); return s; };
after(async () => { for (const s of abertos) await s.parar(); });

test("cadastro, sessão, getUser, sair e entrar de novo", async () => {
  const s = await novo();
  const sb = s.cliente();
  const { data, error } = await sb.auth.signUp({ email: "ana@exemplo.com", password: "segredo1", options: { data: { display_name: "Ana" } } });
  assert.equal(error, null);
  assert.ok(data.session.access_token);
  assert.equal(data.user.user_metadata.display_name, "Ana");

  const u = await sb.auth.getUser();
  assert.equal(u.data.user.email, "ana@exemplo.com");
  await sb.auth.signOut();

  const outro = s.cliente();
  const ok = await outro.auth.signInWithPassword({ email: "ana@exemplo.com", password: "segredo1" });
  assert.equal(ok.error, null);
  const ruim = await outro.auth.signInWithPassword({ email: "ana@exemplo.com", password: "errada" });
  assert.match(ruim.error.message, /Invalid login credentials/);
  const fantasma = await outro.auth.signInWithPassword({ email: "ninguem@exemplo.com", password: "x12345" });
  assert.match(fantasma.error.message, /Invalid login credentials/); // mesma mensagem: não revela quem existe
});

test("conta migrada do Supabase entra com o hash bcrypt antigo", async () => {
  const s = await novo();
  const agora = new Date().toISOString();
  s.repo.m.set("11111111-1111-1111-1111-111111111111", {
    id: "11111111-1111-1111-1111-111111111111", email: "velho@exemplo.com",
    encrypted_password: bcrypt.hashSync("minha-senha-antiga", 10).replace(/^\$2b\$/, "$2a$"), // formato do GoTrue
    email_confirmed_at: agora, raw_user_meta_data: {}, raw_app_meta_data: {}, created_at: agora, updated_at: agora,
  });
  const { data, error } = await s.cliente().auth.signInWithPassword({ email: "velho@exemplo.com", password: "minha-senha-antiga" });
  assert.equal(error, null);
  assert.equal(data.user.id, "11111111-1111-1111-1111-111111111111");
});

test("e-mail repetido e senha curta são recusados com as mensagens que o app traduz", async () => {
  const s = await novo();
  const sb = s.cliente();
  await sb.auth.signUp({ email: "a@exemplo.com", password: "123456" });
  const dup = await sb.auth.signUp({ email: "a@exemplo.com", password: "123456" });
  assert.match(dup.error.message, /already registered/i);
  const fraca = await sb.auth.signUp({ email: "b@exemplo.com", password: "123" });
  assert.match(fraca.error.message, /at least 6/);
});

test("com confirmação por e-mail: não entra antes, entra depois do link", async () => {
  const s = await novo({ confirmarEmail: true });
  const sb = s.cliente();
  const { data, error } = await sb.auth.signUp({ email: "c@exemplo.com", password: "senha123", options: { emailRedirectTo: `${SITE}/` } });
  assert.equal(error, null);
  assert.equal(data.session, null);
  assert.equal(s.emails.length, 1);

  const antes = await sb.auth.signInWithPassword({ email: "c@exemplo.com", password: "senha123" });
  assert.match(antes.error.message, /Email not confirmed/);
  assert.equal(antes.error.code, "email_not_confirmed");

  const link = s.emails[0].texto.match(/https?:\/\/\S+/)[0];
  const r = await fetch(link, { redirect: "manual" });
  assert.equal(r.status, 303);
  assert.ok(r.headers.get("location").startsWith(`${SITE}/#access_token=`));

  const depois = await sb.auth.signInWithPassword({ email: "c@exemplo.com", password: "senha123" });
  assert.equal(depois.error, null);
});

test("o link só redireciona para o próprio site", async () => {
  const s = await novo({ confirmarEmail: true });
  await s.cliente().auth.signUp({ email: "d@exemplo.com", password: "senha123", options: { emailRedirectTo: "https://malvado.test/roubo" } });
  const link = s.emails[0].texto.match(/https?:\/\/\S+/)[0];
  const r = await fetch(link, { redirect: "manual" });
  assert.ok(r.headers.get("location").startsWith(`${SITE}/`), r.headers.get("location"));
});

test("link inválido ou adulterado cai no erro que o app já sabe mostrar", async () => {
  const s = await novo();
  const r = await fetch(`${s.url}/auth/v1/verify?token=lixo&type=signup&redirect_to=${encodeURIComponent(SITE)}`, { redirect: "manual" });
  assert.match(r.headers.get("location"), /error_code=otp_expired/);
});

test("recuperar senha: link, nova senha, refresh antigo morre", async () => {
  const s = await novo();
  const sb = s.cliente();
  const cad = await sb.auth.signUp({ email: "e@exemplo.com", password: "antiga123" });
  const refreshAntigo = cad.data.session.refresh_token;

  await sb.auth.resetPasswordForEmail("e@exemplo.com", { redirectTo: `${SITE}/` });
  const link = s.emails.at(-1).texto.match(/https?:\/\/\S+/)[0];
  const r = await fetch(link, { redirect: "manual" });
  const params = new URLSearchParams(r.headers.get("location").split("#")[1]);
  assert.equal(params.get("type"), "recovery");

  const nova = s.cliente();
  await nova.auth.setSession({ access_token: params.get("access_token"), refresh_token: params.get("refresh_token") });
  const up = await nova.auth.updateUser({ password: "nova-senha-9" });
  assert.equal(up.error, null);

  assert.equal((await s.cliente().auth.signInWithPassword({ email: "e@exemplo.com", password: "nova-senha-9" })).error, null);
  assert.ok((await s.cliente().auth.signInWithPassword({ email: "e@exemplo.com", password: "antiga123" })).error);
  // o refresh token de antes da troca não renova mais
  const velho = await fetch(`${s.url}/auth/v1/token?grant_type=refresh_token`, {
    method: "POST", headers: { "content-type": "application/json", apikey: s.chaves.anon },
    body: JSON.stringify({ refresh_token: refreshAntigo }),
  });
  assert.equal(velho.status, 400);
  // e o mesmo link não serve duas vezes
  const reuso = await fetch(link, { redirect: "manual" });
  assert.match(reuso.headers.get("location"), /otp_expired/);
});

test("recuperar senha não revela se o e-mail existe", async () => {
  const s = await novo();
  const r = await s.cliente().auth.resetPasswordForEmail("ninguem@exemplo.com");
  assert.equal(r.error, null);
  assert.equal(s.emails.length, 0);
});

test("refreshSession devolve tokens novos", async () => {
  const s = await novo();
  const sb = s.cliente();
  await sb.auth.signUp({ email: "f@exemplo.com", password: "senha123" });
  const r = await sb.auth.refreshSession();
  assert.equal(r.error, null);
  assert.ok(r.data.session.access_token);
});

test("troca de e-mail só vale depois do link no endereço novo", async () => {
  const s = await novo();
  const sb = s.cliente();
  await sb.auth.signUp({ email: "g@exemplo.com", password: "senha123" });
  const up = await sb.auth.updateUser({ email: "g2@exemplo.com" });
  assert.equal(up.error, null);
  assert.equal(s.emails.at(-1).para, "g2@exemplo.com");
  assert.equal((await s.cliente().auth.signInWithPassword({ email: "g2@exemplo.com", password: "senha123" })).error?.message, "Invalid login credentials");
  await fetch(s.emails.at(-1).texto.match(/https?:\/\/\S+/)[0], { redirect: "manual" });
  assert.equal((await s.cliente().auth.signInWithPassword({ email: "g2@exemplo.com", password: "senha123" })).error, null);
});

test("tokens forjados, 'alg: none', expirados ou de outro segredo não passam", async () => {
  const s = await novo();
  const id = "22222222-2222-2222-2222-222222222222";
  const pedir = (t) => fetch(`${s.url}/auth/v1/user`, { headers: { authorization: `Bearer ${t}`, apikey: s.chaves.anon } });
  s.repo.m.set(id, { id, email: "h@exemplo.com", encrypted_password: "x", raw_user_meta_data: {}, created_at: "", email_confirmed_at: "" });

  const bom = assinar({ aud: "authenticated", role: "authenticated", sub: id }, SEGREDO, { expiraEm: 60 });
  assert.equal((await pedir(bom)).status, 200);
  assert.equal((await pedir(assinar({ role: "authenticated", sub: id }, "outro-segredo-com-mais-de-32-caracteres", { expiraEm: 60 }))).status, 401);
  assert.equal((await pedir(assinar({ role: "authenticated", sub: id, exp: 1 }, SEGREDO))).status, 401);
  const semAlg = `${Buffer.from('{"alg":"none"}').toString("base64url")}.${Buffer.from(JSON.stringify({ role: "authenticated", sub: id })).toString("base64url")}.`;
  assert.equal((await pedir(semAlg)).status, 401);
  // a chave anon não é um usuário
  assert.equal((await pedir(s.chaves.anon)).status, 401);
});

test("só a chave de serviço apaga usuário", async () => {
  const s = await novo();
  const cad = await s.cliente().auth.signUp({ email: "i@exemplo.com", password: "senha123" });
  const id = cad.data.user.id;
  const apagar = (t) => fetch(`${s.url}/auth/v1/admin/users/${id}`, { method: "DELETE", headers: { authorization: `Bearer ${t}` } });
  assert.equal((await apagar(cad.data.session.access_token)).status, 403);
  assert.equal((await apagar(s.chaves.anon)).status, 403);
  assert.equal((await apagar(s.chaves.service_role)).status, 200);
  assert.equal(s.repo.m.has(id), false);
});

test("muitas tentativas de login seguidas levam 429", async () => {
  const s = await novo();
  let ultimo = 0;
  for (let i = 0; i < 25; i++) {
    const r = await fetch(`${s.url}/auth/v1/token?grant_type=password`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "j@exemplo.com", password: "x" }),
    });
    ultimo = r.status;
  }
  assert.equal(ultimo, 429);
});

test("CORS: só a origem do site recebe permissão", async () => {
  const s = await novo();
  const ok = await fetch(`${s.url}/saude`, { method: "OPTIONS", headers: { origin: SITE } });
  assert.equal(ok.headers.get("access-control-allow-origin"), SITE);
  const mal = await fetch(`${s.url}/saude`, { method: "OPTIONS", headers: { origin: "https://malvado.test" } });
  assert.equal(mal.headers.get("access-control-allow-origin"), null);
});
