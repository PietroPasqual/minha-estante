import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { bate, criarAgendador } from "../src/agendador.mjs";

const d = (s) => new Date(s);

test("expressões do cron", () => {
  assert.equal(bate("7 * * * *", d("2026-10-29T03:07:00Z")), true);
  assert.equal(bate("7 * * * *", d("2026-10-29T03:08:00Z")), false);
  assert.equal(bate("41 4 * * *", d("2026-10-29T04:41:00Z")), true);
  assert.equal(bate("*/15 * * * *", d("2026-10-29T03:45:00Z")), true);
  assert.equal(bate("*/15 * * * *", d("2026-10-29T03:46:00Z")), false);
  assert.equal(bate("0 9-17 * * 1-5", d("2026-10-29T10:00:00Z")), true); // quinta
  assert.equal(bate("0 9-17 * * 1-5", d("2026-10-31T10:00:00Z")), false); // sábado
  assert.throws(() => bate("* * *", new Date()));
});

test("o jobs.json são os três jobs do pg_cron de produção + o push", () => {
  const jobs = JSON.parse(readFileSync(new URL("../jobs.json", import.meta.url)));
  assert.deepEqual(jobs.map((j) => j.nome).sort(), ["avisar-capitulos", "em-alta-de-hora-em-hora", "interno-catalogo-faxina", "interno-limites-faxina"]);
  assert.equal(jobs.find((j) => j.nome === "em-alta-de-hora-em-hora").cron, "7 * * * *");
  assert.equal(jobs.find((j) => j.nome === "interno-limites-faxina").cron, "41 4 * * *");
  assert.equal(jobs.find((j) => j.nome === "interno-catalogo-faxina").cron, "47 4 * * *");
});

test("roda o job na hora certa, uma vez por minuto, sem sobrepor", async () => {
  const rodou = [];
  let t = d("2026-10-29T03:07:10Z");
  let soltar;
  const trava = new Promise((r) => { soltar = r; });
  const ag = criarAgendador({
    jobs: [{ nome: "a", cron: "7 * * * *" }],
    executar: async (j) => { rodou.push(j.nome); await trava; },
    agora: () => t,
  });
  assert.deepEqual(await ag.tick(), ["a"]);
  t = d("2026-10-29T03:07:50Z");
  assert.deepEqual(await ag.tick(), []); // mesmo minuto
  t = d("2026-10-29T04:07:00Z");
  assert.deepEqual(await ag.tick(), []); // job anterior ainda rodando: não sobrepõe
  soltar();
  await new Promise((r) => setTimeout(r, 10));
  t = d("2026-10-29T05:07:00Z");
  assert.deepEqual(await ag.tick(), ["a"]);
  assert.equal(rodou.length, 2);
});
