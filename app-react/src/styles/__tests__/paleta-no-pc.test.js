import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { analisarCss } from "./analisar-css";

const css = readFileSync(resolve(process.cwd(), "src/styles/index.css"), "utf8");
const regras = analisarCss(css);
const daPaleta = regras.filter((r) => /^\.paleta/.test(r.sel));

const hook = readFileSync(resolve(process.cwd(), "src/hooks/useAtalhoPaleta.js"), "utf8");

// ---------- os dois pisos precisam ser o MESMO número ----------
// A paleta tem dois portões, e eles não se conhecem: o `useAtalhoPaleta`
// decide se o teclado abre, e o bloco de `@media` decide se ela tem
// estilo. Mexer num sem o outro cria uma faixa de largura em que o ⌘K
// abre uma caixa sem borda, sem papel e sem lista — e ninguém notaria,
// porque nenhuma das duas metades está errada sozinha.
//
// Também é a regra nº 1 da casa sendo cumprida: trabalho de PC entra por
// bloco de `min-width` novo, e nunca na regra base.

describe("a paleta não alcança o celular", () => {
  it("existe estilo de paleta no arquivo", () => {
    expect(daPaleta.length, "sumiu o bloco de CSS da paleta").toBeGreaterThan(0);
  });

  it("nenhuma regra dela mora na base — todas estão sob um piso", () => {
    for (const r of daPaleta) {
      expect(r.contexto, `${r.sel} (linha ${r.linha}) está fora de um @media`).toMatch(/min-width/);
    }
  });

  it("o piso do CSS é o mesmo que o do atalho", () => {
    const piso = Number(/PISO_PALETA\s*=\s*(\d+)/.exec(hook)[1]);
    expect(piso).toBeGreaterThan(0);
    for (const r of daPaleta) {
      const doBloco = Number(/min-width:\s*(\d+)px/.exec(r.contexto)[1]);
      expect(doBloco, `${r.sel} está num piso diferente do PISO_PALETA`).toBe(piso);
    }
  });

  // A caixa da lista tem teto de altura porque a lista de obras não tem
  // teto de itens (ver lib/paleta.js). Sem ele, quem rolaria seria o
  // modal inteiro — e o campo de busca sairia da tela junto.
  it("a lista tem teto de altura e rola por dentro", () => {
    const lista = daPaleta.find((r) => r.sel === ".paleta-lista");
    expect(lista, "sumiu a regra da lista").toBeTruthy();
    expect(lista.corpo).toMatch(/max-height/);
    expect(lista.corpo).toMatch(/overflow-y:\s*auto/);
  });

  // O item marcado ganha borda. Se ela nascesse só no `.marcado`, cada
  // passo da seta empurraria a lista dois pixels para o lado.
  it("a borda do item marcado já existe transparente no item comum", () => {
    const item = daPaleta.find((r) => r.sel === ".paleta-item");
    expect(item.corpo).toMatch(/border:\s*2px solid transparent/);
  });
});
