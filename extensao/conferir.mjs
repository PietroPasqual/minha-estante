// ---------- a conferência da extensão ----------
// Roda com `node --test extensao/conferir.mjs`, sem dependência nenhuma.
// Confere o que a extensão promete: as permissões mínimas, os arquivos
// que o manifesto cita, e o endereço que cada clique abre.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import vm from "node:vm";
import { inflateRawSync } from "node:zlib";
import { crc32, empacotar } from "./empacotar.mjs";

const pasta = dirname(fileURLToPath(import.meta.url));
const ler = (arquivo) => readFileSync(join(pasta, arquivo), "utf8");
const manifesto = JSON.parse(ler("manifest.json"));

// ---------- o manifesto ----------
// Cada permissão a mais é uma linha a mais no aviso de instalação, ou uma
// pergunta a mais na revisão das lojas. Nenhuma destas três gera aviso:
// `activeTab` vale só para a aba clicada, no momento do clique.
test("o manifesto é MV3 e pede só o que não gera aviso", () => {
  assert.equal(manifesto.manifest_version, 3);
  assert.deepEqual([...manifesto.permissions].sort(), ["activeTab", "contextMenus", "storage"]);
  assert.equal(manifesto.host_permissions, undefined);
  assert.equal(manifesto.optional_permissions, undefined);
  assert.equal(manifesto.content_scripts, undefined);
});

test("todo arquivo citado existe", () => {
  const caminhos = [
    ...Object.values(manifesto.icons),
    ...Object.values(manifesto.action.default_icon),
    manifesto.background.service_worker,
    ...manifesto.background.scripts,
    manifesto.options_ui.page,
  ];
  for (const c of caminhos) assert.ok(existsSync(join(pasta, c)), c);
});

// O Firefox carrega `background.scripts` em ordem, e o fundo.js usa o que
// o site.js define. Ao contrário, o fundo quebra no Firefox e só nele.
test("no Firefox, o site.js vem antes do fundo.js", () => {
  assert.deepEqual(manifesto.background.scripts, ["site.js", "fundo.js"]);
});

test("a página de opções carrega o site.js antes do próprio script", () => {
  const html = ler(manifesto.options_ui.page);
  const scripts = [...html.matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(scripts, ["site.js", "opcoes.js"]);
  // a CSP das páginas de extensão barra script inline
  assert.doesNotMatch(html, /<script>(?!<\/script>)/);
});

// ---------- o endereço escolhido ----------
const contextoDoSite = () => {
  const ctx = vm.createContext({ URL });
  vm.runInContext(ler("site.js"), ctx);
  return ctx;
};

test("o endereço das opções: https, ou http só na própria máquina", () => {
  const { siteValido } = contextoDoSite();
  assert.equal(siteValido("https://estanty.com.br"), "https://estanty.com.br/");
  assert.equal(siteValido("  https://meu.exemplo/estanty?x=1#y "), "https://meu.exemplo/estanty/");
  assert.equal(siteValido("http://localhost:3000"), "http://localhost:3000/");
  assert.equal(siteValido("http://127.0.0.1:5173/"), "http://127.0.0.1:5173/");
  assert.equal(siteValido("http://app.localhost/"), "http://app.localhost/");
  assert.equal(
    siteValido("http://estanty.com.br"),
    null,
    "http na rede entrega o título em texto puro"
  );
  assert.equal(siteValido("javascript:alert(1)"), null);
  assert.equal(siteValido("https://quem:senha@exemplo.com/"), null);
  assert.equal(siteValido("não é endereço"), null);
  assert.equal(siteValido(""), null);
});

// ---------- os cliques ----------
// O fundo.js roda num contexto com um `chrome` de mentira, e os cliques
// são simulados com abas como o navegador as entrega. Sem `site.js`
// carregado antes, o fundo o pede por importScripts, como no Chrome.
function carregarFundo({ siteGuardado } = {}) {
  const ouvintes = {};
  const criadas = [];
  const menus = [];
  const ouvir = (nome) => ({ addListener: (f) => (ouvintes[nome] = f) });
  const chrome = {
    action: { onClicked: ouvir("acao") },
    runtime: { onInstalled: ouvir("instalada"), lastError: undefined },
    contextMenus: {
      create: (item, pronto) => {
        menus.push(item);
        pronto?.();
      },
      onClicked: ouvir("menu"),
    },
    storage: {
      sync: {
        get: async (padrao) => (siteGuardado === undefined ? padrao : { site: siteGuardado }),
      },
    },
    tabs: { create: async (o) => criadas.push(o) },
  };
  const ctx = vm.createContext({ chrome, URL });
  ctx.importScripts = (arquivo) => vm.runInContext(ler(arquivo), ctx);
  vm.runInContext(ler("fundo.js"), ctx);
  return { ouvintes, criadas, menus };
}

async function clicar(aba, opcoes) {
  const { ouvintes, criadas } = carregarFundo(opcoes);
  await ouvintes.acao(aba);
  return criadas;
}

test("o clique abre o Estanty ao lado, com o título da aba", async () => {
  const [nova] = await clicar({ id: 7, index: 2, title: "Vinland Saga Chapter 187 - MangaDex" });
  const url = new URL(nova.url);
  assert.equal(url.origin, "https://estanty.com.br");
  assert.equal(url.searchParams.get("atualizar"), "Vinland Saga Chapter 187 - MangaDex");
  assert.equal(nova.index, 3);
  assert.equal(nova.openerTabId, 7);
});

test("o endereço da página de leitura não vai junto", async () => {
  const [nova] = await clicar({
    id: 1,
    index: 0,
    title: "Berserk Ch.375",
    url: "https://leitor.exemplo/berserk/375?token=segredo",
  });
  assert.ok(!nova.url.includes("leitor.exemplo"));
  assert.ok(!nova.url.includes("segredo"));
});

test("aba sem título abre o Estanty sem atalho", async () => {
  const [nova] = await clicar({ id: 1, index: 0, title: "" });
  assert.equal(nova.url, "https://estanty.com.br/");
});

test("título gigante é cortado", async () => {
  const [nova] = await clicar({ id: 1, index: 0, title: "x".repeat(5000) });
  assert.equal(new URL(nova.url).searchParams.get("atualizar").length, 200);
});

test("o endereço escolhido nas opções é o que abre", async () => {
  const [nova] = await clicar(
    { id: 1, index: 0, title: "Berserk Ch.375" },
    { siteGuardado: "http://localhost:3000/" }
  );
  assert.equal(new URL(nova.url).origin, "http://localhost:3000");
});

// O valor guardado passa pela mesma régua da página de opções: um valor
// estranho no storage (outra versão, outra extensão de sincronia) não
// manda o título para qualquer lugar.
test("endereço guardado que não serve volta ao padrão", async () => {
  for (const ruim of ["http://exemplo.com/", "javascript:alert(1)", 42, null]) {
    const [nova] = await clicar({ id: 1, index: 0, title: "Berserk" }, { siteGuardado: ruim });
    assert.equal(new URL(nova.url).origin, "https://estanty.com.br", String(ruim));
  }
});

// ---------- o menu do botão direito ----------
test("a instalação cria os dois itens do menu", () => {
  const { ouvintes, menus } = carregarFundo();
  ouvintes.instalada({ reason: "install" });
  // os arrays nascem dentro do vm (outro realm): JSON os traz para cá
  assert.deepEqual(JSON.parse(JSON.stringify(menus.map((m) => [m.id, m.contexts]))), [
    ["estanty-pagina", ["page"]],
    ["estanty-selecao", ["selection"]],
  ]);
  assert.match(menus[1].title, /%s/, "o item da seleção mostra o trecho selecionado");
});

test("no menu da página, vai o título da aba", async () => {
  const { ouvintes, criadas } = carregarFundo();
  await ouvintes.menu(
    { menuItemId: "estanty-pagina" },
    { id: 3, index: 1, title: "Berserk Ch.375" }
  );
  assert.equal(new URL(criadas[0].url).searchParams.get("atualizar"), "Berserk Ch.375");
  assert.equal(criadas[0].index, 2);
});

test("no menu da seleção, vai o trecho selecionado, e não o título", async () => {
  const { ouvintes, criadas } = carregarFundo();
  await ouvintes.menu(
    { menuItemId: "estanty-selecao", selectionText: "  Vinland Saga\n Capítulo 187 " },
    { id: 3, index: 1, title: "Leitor Online — página 4" }
  );
  assert.equal(new URL(criadas[0].url).searchParams.get("atualizar"), "Vinland Saga Capítulo 187");
});

// Clique no menu de uma página sem aba (o leitor de PDF, a devtools): a
// aba vem vazia, ou com o id -1. Abre o Estanty do mesmo jeito.
test("menu sem aba de verdade não quebra", async () => {
  const { ouvintes, criadas } = carregarFundo();
  await ouvintes.menu({ menuItemId: "estanty-selecao", selectionText: "Berserk" }, undefined);
  await ouvintes.menu({ menuItemId: "estanty-selecao", selectionText: "Berserk" }, { id: -1 });
  assert.equal(criadas.length, 2);
  assert.equal(criadas[0].openerTabId, undefined);
  assert.equal(criadas[1].openerTabId, undefined);
});

// ---------- o pacote das lojas ----------
// O zip é lido de volta pelo diretório central, como qualquer
// descompactador faz, e cada arquivo é conferido byte a byte.
function lerZip(zip) {
  const fim = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const total = zip.readUInt16LE(fim + 10);
  let p = zip.readUInt32LE(fim + 16);
  const arquivos = new Map();
  for (let i = 0; i < total; i++) {
    assert.equal(zip.readUInt32LE(p), 0x02014b50);
    const crc = zip.readUInt32LE(p + 16);
    const tamanho = zip.readUInt32LE(p + 20);
    const tamNome = zip.readUInt16LE(p + 28);
    const local = zip.readUInt32LE(p + 42);
    const nome = zip.subarray(p + 46, p + 46 + tamNome).toString("utf8");
    const inicio = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    arquivos.set(nome, { crc, dados: inflateRawSync(zip.subarray(inicio, inicio + tamanho)) });
    p += 46 + tamNome;
  }
  return arquivos;
}

test("o pacote leva só o que a extensão usa, e cada arquivo inteiro", () => {
  const { zip, nomes } = empacotar();
  const lidos = lerZip(zip);
  assert.deepEqual([...lidos.keys()], nomes);
  for (const fora of ["README.md", "LOJAS.md", "conferir.mjs", "empacotar.mjs"]) {
    assert.ok(!lidos.has(fora), `${fora} não vai para a loja`);
  }
  for (const essencial of ["manifest.json", "fundo.js", "site.js", "opcoes.html", "opcoes.js"]) {
    assert.ok(lidos.has(essencial), `${essencial} faltou no pacote`);
  }
  for (const [nome, { crc, dados }] of lidos) {
    const original = readFileSync(join(pasta, nome));
    assert.ok(dados.equals(original), `${nome} saiu diferente`);
    assert.equal(crc, crc32(original), `${nome}: CRC errado`);
  }
});

test("o pacote sai igual a cada vez", () => {
  assert.ok(empacotar().zip.equals(empacotar().zip));
});

test("o CRC-32 é o do zip (o mesmo do zlib)", () => {
  assert.equal(crc32(Buffer.from("123456789")), 0xcbf43926);
  assert.equal(crc32(Buffer.alloc(0)), 0);
});
