// @vitest-environment node
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";

// ---------- o pacote que ninguém pediu, e que existia mesmo assim ----------
// O `plugins/apresentacao-no-html.js` importa `esbuild`, e o comentário
// dele dizia: "o esbuild já vem com o Vite". Vinha — como dependência
// TRANSITIVA do vite 5, hoisted para a raiz do node_modules. Nunca
// esteve no `package.json`.
//
// Isso funciona até o dia em que o pacote de cima troca de motor. O vite
// 8 trocou o esbuild pelo `rolldown`, e o build morreu com
// `ERR_MODULE_NOT_FOUND: Cannot find package 'esbuild'` — não no código
// do app, mas ao carregar a PRÓPRIA vite.config.js.
//
// A lição não é sobre o esbuild. É que depender de hoisting é depender
// da árvore de outra pessoa: ela pode mudar sem aviso, e a quebra
// aparece na hora mais cara, no build.
//
// Este teste olha só o código de BUILD (plugins, scripts, a config).
// O `src/` é resolvido pelo bundler e já tem outras travas; aqui o que
// roda é Node puro, onde um pacote ausente é erro fatal.
const raiz = resolve(import.meta.dirname, "../..");
const ler = (caminho) => readFileSync(resolve(raiz, caminho), "utf8");

const pkg = JSON.parse(ler("package.json"));
const declarados = new Set([
  ...Object.keys(pkg.dependencies || {}),
  ...Object.keys(pkg.devDependencies || {}),
]);

const arquivosDeBuild = [
  "vite.config.js",
  ...["plugins", "scripts"].flatMap((dir) =>
    readdirSync(resolve(raiz, dir))
      .filter((f) => f.endsWith(".js") && !f.endsWith(".test.js"))
      .map((f) => `${dir}/${f}`)
  ),
];

// `import x from "pacote"` e `require("pacote")`, ignorando caminho
// relativo. De `@escopo/pacote/sub` interessa só `@escopo/pacote`.
function importados(fonte) {
  const achados = new Set();
  const padrao = /(?:from\s+|import\s+|require\(\s*)["']([^"']+)["']/g;
  for (const [, alvo] of fonte.matchAll(padrao)) {
    if (alvo.startsWith(".") || alvo.startsWith("/")) continue;
    if (alvo.startsWith("node:")) continue;
    const partes = alvo.split("/");
    achados.add(alvo.startsWith("@") ? partes.slice(0, 2).join("/") : partes[0]);
  }
  return achados;
}

describe("o código de build não depende de hoisting", () => {
  for (const arquivo of arquivosDeBuild) {
    it(`${arquivo} só importa o que o package.json declara`, () => {
      for (const pacote of importados(ler(arquivo))) {
        expect(
          declarados.has(pacote),
          `${arquivo} importa "${pacote}", que não está no package.json — ` +
            `hoje ele só existe porque outro pacote o arrasta, e isso ` +
            `some quando esse outro pacote mudar`
        ).toBe(true);
      }
    });
  }

  // A trava concreta, para o caso de alguém "limpar" o package.json:
  // este import é real e é o que quebrou no vite 8.
  it("o esbuild, que o plugin da prévia usa, está declarado", () => {
    expect(ler("plugins/apresentacao-no-html.js")).toMatch(/from "esbuild"/);
    expect(declarados.has("esbuild")).toBe(true);
  });
});
