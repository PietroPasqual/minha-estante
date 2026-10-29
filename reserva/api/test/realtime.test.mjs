import { test, after } from "node:test";
import assert from "node:assert/strict";
import { subir } from "./ajuda.mjs";

let s, ana, bia;
const pronto = (async () => {
  s = await subir();
  const a = s.cliente(); const b = s.cliente();
  ana = { sb: a, id: (await a.auth.signUp({ email: "ana@x.com", password: "senha123" })).data.user.id };
  bia = { sb: b, id: (await b.auth.signUp({ email: "bia@x.com", password: "senha123" })).data.user.id };
})();
after(async () => { await pronto; for (const c of [ana, bia]) await c.sb.removeAllChannels(); await s.parar(); });

const esperar = (cond, ms = 3000) => new Promise((ok, no) => {
  const t0 = Date.now();
  const f = () => (cond() ? ok() : Date.now() - t0 > ms ? no(new Error("tempo esgotado")) : setTimeout(f, 20));
  f();
});

function assinar(sb, nome, filtro, tabela = "obras") {
  const eventos = [];
  let status;
  sb.channel(nome)
    .on("postgres_changes", { event: "*", schema: "public", table: tabela, filter: filtro }, (p) => eventos.push(p))
    .subscribe((st) => { status = st; });
  return { eventos, pronto: () => esperar(() => status === "SUBSCRIBED"), status: () => status };
}

test("handshake do supabase-js completa e chega INSERT da própria estante", async () => {
  await pronto;
  const c = assinar(ana.sb, "obras-ana", `user_id=eq.${ana.id}`);
  await c.pronto();
  s.fonte.tabelas.obras.push({ id: 10, user_id: ana.id, name: "Berserk", chapter: 3 });
  s.fonte.emitir({ t: "obras", op: "INSERT", id: 10 });
  await esperar(() => c.eventos.length === 1);
  assert.equal(c.eventos[0].eventType, "INSERT");
  assert.equal(c.eventos[0].new.name, "Berserk");
  assert.equal(c.eventos[0].table, "obras");
});

test("UPDATE chega com a linha nova e o id antigo", async () => {
  await pronto;
  const c = assinar(ana.sb, "obras-ana-2", `user_id=eq.${ana.id}`);
  await c.pronto();
  s.fonte.tabelas.obras.find((o) => o.id === 10).chapter = 4;
  s.fonte.emitir({ t: "obras", op: "UPDATE", id: 10 });
  await esperar(() => c.eventos.length === 1);
  assert.equal(c.eventos[0].eventType, "UPDATE");
  assert.equal(c.eventos[0].new.chapter, 4);
  assert.equal(c.eventos[0].old.id, 10);
});

test("a estante de outra pessoa não vaza: nem pela RLS, nem pelo filtro", async () => {
  await pronto;
  const c = assinar(bia.sb, "obras-bia", `user_id=eq.${bia.id}`);
  const espiao = assinar(bia.sb, "obras-espia", `user_id=eq.${ana.id}`); // tenta ouvir a Ana
  await c.pronto(); await espiao.pronto();
  s.fonte.tabelas.obras.push({ id: 11, user_id: ana.id, name: "Segredo" });
  s.fonte.emitir({ t: "obras", op: "INSERT", id: 11 });
  s.fonte.emitir({ t: "obras", op: "DELETE", id: 11, old: { id: 11, user_id: ana.id } });
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(c.eventos.length, 0);
  assert.equal(espiao.eventos.length, 0);
});

test("DELETE chega só para o dono, só com o id", async () => {
  await pronto;
  const c = assinar(ana.sb, "obras-del", `user_id=eq.${ana.id}`);
  await c.pronto();
  s.fonte.emitir({ t: "obras", op: "DELETE", id: 10, old: { id: 10, user_id: ana.id, name: "Berserk", notes: "privado" } });
  await esperar(() => c.eventos.length === 1);
  assert.equal(c.eventos[0].eventType, "DELETE");
  assert.deepEqual(c.eventos[0].old, { id: 10 });
});

test("mensagem para mim chega; mensagem para outra pessoa, não", async () => {
  await pronto;
  const c = assinar(ana.sb, "msgs-ana", `para=eq.${ana.id}`, "mensagens");
  await c.pronto();
  s.fonte.tabelas.mensagens.push({ id: 1, de: bia.id, para: ana.id, texto: "oi" }, { id: 2, de: ana.id, para: bia.id, texto: "oi de volta" });
  s.fonte.emitir({ t: "mensagens", op: "INSERT", id: 2 });
  s.fonte.emitir({ t: "mensagens", op: "INSERT", id: 1 });
  await esperar(() => c.eventos.length === 1);
  await new Promise((r) => setTimeout(r, 150));
  assert.equal(c.eventos.length, 1);
  assert.equal(c.eventos[0].new.texto, "oi");
});

test("tabela fora da lista e filtro estranho são recusados no join", async () => {
  await pronto;
  let st1, st2;
  ana.sb.channel("x1").on("postgres_changes", { event: "*", schema: "public", table: "perfis" }, () => {}).subscribe((st) => { st1 = st; });
  ana.sb.channel("x2").on("postgres_changes", { event: "*", schema: "public", table: "obras", filter: "user_id=in.(1,2)" }, () => {}).subscribe((st) => { st2 = st; });
  await esperar(() => st1 === "CHANNEL_ERROR" && st2 === "CHANNEL_ERROR");
});

test("sem token válido o canal não abre", async () => {
  await pronto;
  const WebSocket = globalThis.WebSocket;
  const ws = new WebSocket(`${s.url.replace("http", "ws")}/realtime/v1/websocket?apikey=lixo&vsn=2.0.0`);
  const resposta = await new Promise((ok) => {
    ws.onopen = () => ws.send(JSON.stringify(["1", "1", "realtime:x", "phx_join", { config: { postgres_changes: [] }, access_token: "lixo" }]));
    ws.onmessage = (m) => ok(JSON.parse(m.data));
  });
  assert.equal(resposta[3], "phx_reply");
  assert.equal(resposta[4].status, "error");
  ws.close();
});
