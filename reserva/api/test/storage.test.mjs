import { test, after } from "node:test";
import assert from "node:assert/strict";
import { subir, PNG, JPEG } from "./ajuda.mjs";

let s, ana, bia;
const pronto = (async () => {
  s = await subir();
  const a = s.cliente(); const b = s.cliente();
  ana = { sb: a, id: (await a.auth.signUp({ email: "ana@x.com", password: "senha123" })).data.user.id };
  bia = { sb: b, id: (await b.auth.signUp({ email: "bia@x.com", password: "senha123" })).data.user.id };
})();
after(async () => { await pronto; await s.parar(); });

const blob = (bytes, type) => new Blob([bytes], { type });

test("envia na própria pasta, lê pela URL pública com o tipo certo e lista", async () => {
  await pronto;
  const caminho = `${ana.id}/foto.png`;
  const up = await ana.sb.storage.from("avatars").upload(caminho, blob(PNG, "image/png"), { contentType: "image/png", cacheControl: "3600", upsert: false });
  assert.equal(up.error, null);

  const { publicUrl } = ana.sb.storage.from("avatars").getPublicUrl(caminho).data;
  const r = await fetch(publicUrl);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("content-type"), "image/png");
  assert.equal(r.headers.get("x-content-type-options"), "nosniff");
  assert.deepEqual(Buffer.from(await r.arrayBuffer()), PNG);

  const lista = await ana.sb.storage.from("avatars").list(ana.id, { search: "foto.png", limit: 10 });
  assert.equal(lista.error, null);
  assert.deepEqual(lista.data.map((f) => f.name), ["foto.png"]);
  assert.equal(lista.data[0].metadata.mimetype, "image/png");
});

test("não grava, não lista e não apaga na pasta dos outros", async () => {
  await pronto;
  const alheio = `${ana.id}/dela.png`;
  await ana.sb.storage.from("capas").upload(alheio, blob(PNG, "image/png"), { contentType: "image/png" });

  const up = await bia.sb.storage.from("capas").upload(`${ana.id}/invasao.png`, blob(PNG, "image/png"), { contentType: "image/png" });
  assert.ok(up.error);
  const raiz = await bia.sb.storage.from("capas").list("", { limit: 100 });
  assert.deepEqual(raiz.data, []);
  const dela = await bia.sb.storage.from("capas").list(ana.id, { limit: 100 });
  assert.deepEqual(dela.data, []);
  await bia.sb.storage.from("capas").remove([alheio]);
  assert.equal((await fetch(ana.sb.storage.from("capas").getPublicUrl(alheio).data.publicUrl)).status, 200);
  // visitante (anon) também não escreve
  const anon = s.cliente();
  assert.ok((await anon.storage.from("capas").upload(`${ana.id}/anon.png`, blob(PNG, "image/png"), { contentType: "image/png" })).error);
});

test("recusa conteúdo que não é imagem, mesmo com nome .jpg e tipo declarado", async () => {
  await pronto;
  const html = Buffer.from("<html><script>alert(1)</script></html>");
  const r = await ana.sb.storage.from("avatars").upload(`${ana.id}/falso.jpg`, blob(html, "image/jpeg"), { contentType: "image/jpeg" });
  assert.ok(r.error);
});

test("o balde decide os formatos: GIF entra em capas e não em avatars", async () => {
  await pronto;
  const gif = Buffer.concat([Buffer.from("GIF89a"), Buffer.alloc(40)]);
  assert.equal((await ana.sb.storage.from("capas").upload(`${ana.id}/a.gif`, blob(gif, "image/gif"), { contentType: "image/gif" })).error, null);
  assert.ok((await ana.sb.storage.from("avatars").upload(`${ana.id}/a.gif`, blob(gif, "image/gif"), { contentType: "image/gif" })).error);
});

test("extensão livre (como o app monta o nome) funciona se o conteúdo é imagem", async () => {
  await pronto;
  const r = await ana.sb.storage.from("capas").upload(`${ana.id}/sem-ponto.foto`, blob(JPEG, "image/jpeg"), { contentType: "image/jpeg" });
  assert.equal(r.error, null);
  const get = await fetch(ana.sb.storage.from("capas").getPublicUrl(`${ana.id}/sem-ponto.foto`).data.publicUrl);
  assert.equal(get.headers.get("content-type"), "image/jpeg");
});

test("limite de 5 MB", async () => {
  await pronto;
  const grande = Buffer.concat([PNG, Buffer.alloc(5 * 1024 * 1024)]);
  assert.ok((await ana.sb.storage.from("avatars").upload(`${ana.id}/grande.png`, blob(grande, "image/png"), { contentType: "image/png" })).error);
});

test("duplicado dá erro sem upsert e troca com upsert", async () => {
  await pronto;
  const c = `${ana.id}/dup.png`;
  assert.equal((await ana.sb.storage.from("posts").upload(c, blob(PNG, "image/png"), { contentType: "image/png" })).error, null);
  assert.ok((await ana.sb.storage.from("posts").upload(c, blob(PNG, "image/png"), { contentType: "image/png" })).error);
  assert.equal((await ana.sb.storage.from("posts").upload(c, blob(JPEG, "image/jpeg"), { contentType: "image/jpeg", upsert: true })).error, null);
  const get = await fetch(ana.sb.storage.from("posts").getPublicUrl(c).data.publicUrl);
  assert.equal(get.headers.get("content-type"), "image/jpeg");
});

test("remove o próprio arquivo", async () => {
  await pronto;
  const c = `${ana.id}/some.png`;
  await ana.sb.storage.from("avatars").upload(c, blob(PNG, "image/png"), { contentType: "image/png" });
  const r = await ana.sb.storage.from("avatars").remove([c]);
  assert.equal(r.error, null);
  assert.equal(r.data.length, 1);
  assert.equal((await fetch(ana.sb.storage.from("avatars").getPublicUrl(c).data.publicUrl)).status, 404);
});

test("travessia de diretório não escapa do balde", async () => {
  await pronto;
  for (const ruim of [`${ana.id}/..%2F..%2Fsegredo.png`, `..%2F${ana.id}/x.png`, `${ana.id}/%2e%2e/x.png`]) {
    const r = await fetch(`${s.url}/storage/v1/object/avatars/${ruim}`, {
      method: "POST", headers: { authorization: `Bearer ${(await ana.sb.auth.getSession()).data.session.access_token}`, "content-type": "image/png" }, body: PNG,
    });
    assert.ok([400, 403, 404].includes(r.status), `${ruim} → ${r.status}`);
  }
  const lerPublico = await fetch(`${s.url}/storage/v1/object/public/avatars/..%2F..%2Fetc%2Fpasswd`);
  assert.ok([400, 404].includes(lerPublico.status));
});

test("a chave de serviço lista e apaga qualquer pasta (apagar-conta)", async () => {
  await pronto;
  const adm = (await import("@supabase/supabase-js")).createClient(s.url, s.chaves.service_role, { auth: { persistSession: false } });
  const l = await adm.storage.from("capas").list(ana.id, { limit: 1000 });
  assert.ok(l.data.length >= 1);
  const rm = await adm.storage.from("capas").remove(l.data.map((f) => `${ana.id}/${f.name}`));
  assert.equal(rm.error, null);
  assert.deepEqual((await adm.storage.from("capas").list(ana.id, { limit: 1000 })).data, []);
});
