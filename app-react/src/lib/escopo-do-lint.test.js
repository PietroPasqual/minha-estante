import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { resolve, join } from "node:path";

const raiz = process.cwd();
const pkg = JSON.parse(readFileSync(resolve(raiz, "package.json"), "utf8"));

// ---------- regra que ninguém roda não é regra ----------
// O `eslint.config.js` tinha blocos escritos para `plugins/**`,
// `functions/**` e `../supabase/functions/**/*.ts` — com globais do Node
// e `Deno: "readonly"` no lugar certo. E o script era `eslint src
// scripts`: nenhum dos três era alcançado. A configuração estava pronta
// para pastas que o lint nunca visitava.
//
// O que este teste guarda não é a lista de hoje: é que uma pasta NOVA de
// código não nasça fora do lint sem alguém dizer por quê.
const PASTAS_COM_CODIGO = (() => {
  const fora = new Set(["node_modules", "dist", "coverage", "public", "src"]);
  const temJs = (dir) => {
    for (const nome of readdirSync(dir)) {
      const caminho = join(dir, nome);
      if (statSync(caminho).isDirectory()) {
        if (temJs(caminho)) return true;
      } else if (/\.(js|jsx)$/.test(nome)) return true;
    }
    return false;
  };
  return readdirSync(raiz)
    .filter((n) => !fora.has(n) && !n.startsWith("."))
    .filter((n) => statSync(join(raiz, n)).isDirectory())
    .filter((n) => temJs(join(raiz, n)));
})();

describe("o lint alcança todo o código do app", () => {
  it("`src` continua no escopo", () => {
    expect(pkg.scripts.lint).toContain("src");
  });

  it("toda pasta de código fora de `src` está no comando", () => {
    const alvos = pkg.scripts.lint.replace("eslint", "").trim().split(/\s+/);
    const faltando = PASTAS_COM_CODIGO.filter((p) => !alvos.includes(p));
    expect(
      faltando,
      `pasta com código fora do lint: ${faltando.join(", ")} — inclua no script ou explique aqui`
    ).toEqual([]);
  });

  // O `format:check` cobre o mesmo terreno pela mesma razão: as duas
  // ferramentas olham os mesmos arquivos, e uma lista divergir da outra
  // é como a pasta de plugins ficou anos sem passar por nenhuma.
  it("o `format:check` cobre as mesmas pastas do lint", () => {
    const alvos = pkg.scripts.lint.replace("eslint", "").trim().split(/\s+/);
    for (const pasta of alvos) {
      expect(
        pkg.scripts["format:check"],
        `${pasta} está no lint e não no format:check`
      ).toContain(pasta);
    }
  });
});
