// ---------- a conferência da extensão ----------
// Roda com `node --test extensao/conferir.mjs`, sem dependência nenhuma.
// Confere o que a extensão promete: a permissão mínima, os ícones que o
// manifesto cita, e o endereço que um clique abre.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import vm from "node:vm";

const pasta = dirname(fileURLToPath(import.meta.url));
const manifesto = JSON.parse(readFileSync(join(pasta, "manifest.json"), "utf8"));

test("o manifesto é MV3 e pede só activeTab", () => {
  assert.equal(manifesto.manifest_version, 3);
  assert.deepEqual(manifesto.permissions, ["activeTab"]);
  assert.equal(manifesto.host_permissions, undefined);
  assert.equal(manifesto.content_scripts, undefined);
});

test("todo ícone citado existe", () => {
  const caminhos = [
    ...Object.values(manifesto.icons),
    ...Object.values(manifesto.action.default_icon),
  ];
  for (const c of caminhos) assert.ok(existsSync(join(pasta, c)), c);
});

// O fundo.js roda num contexto com um `chrome` de mentira, e o clique é
// simulado com abas de verdade como o navegador as entrega.
function clicar(aba) {
  let ouvinte = null;
  const criadas = [];
  const chrome = {
    action: { onClicked: { addListener: (f) => (ouvinte = f) } },
    tabs: { create: (o) => criadas.push(o) },
  };
  vm.runInNewContext(readFileSync(join(pasta, "fundo.js"), "utf8"), { chrome, URL });
  ouvinte(aba);
  return criadas;
}

test("o clique abre o Estanty ao lado, com o título da aba", () => {
  const [nova] = clicar({ id: 7, index: 2, title: "Vinland Saga Chapter 187 - MangaDex" });
  const url = new URL(nova.url);
  assert.equal(url.origin, "https://estanty.com.br");
  assert.equal(url.searchParams.get("atualizar"), "Vinland Saga Chapter 187 - MangaDex");
  assert.equal(nova.index, 3);
  assert.equal(nova.openerTabId, 7);
});

test("o endereço da página de leitura não vai junto", () => {
  const [nova] = clicar({
    id: 1,
    index: 0,
    title: "Berserk Ch.375",
    url: "https://leitor.exemplo/berserk/375?token=segredo",
  });
  assert.ok(!nova.url.includes("leitor.exemplo"));
  assert.ok(!nova.url.includes("segredo"));
});

test("aba sem título abre o Estanty sem atalho", () => {
  const [nova] = clicar({ id: 1, index: 0, title: "" });
  assert.equal(nova.url, "https://estanty.com.br/");
});

test("título gigante é cortado", () => {
  const [nova] = clicar({ id: 1, index: 0, title: "x".repeat(5000) });
  assert.equal(new URL(nova.url).searchParams.get("atualizar").length, 200);
});
