import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const css = readFileSync(resolve(process.cwd(), "src/styles/index.css"), "utf8");

// ---------- proporção não sabe ler ----------
// `.msg-group { max-width: 82% }` parece razoável e é o que quase todo
// chat escreve. Só que 82% de um painel que cresce com o monitor é uma
// linha que cresce com o monitor: medido no Chromium, o balão tinha
// 660px a 1440px e 857px a 2000px — mais de 130 caracteres por linha,
// contra os 45-75 que se lê sem cansar. É o mesmo defeito que o post
// largo do feed tinha.
//
// O conserto é um teto ABSOLUTO junto da porcentagem, e só a partir de
// 1200px: até 1024px o painel tem 549px e o balão para em 450px sozinho.
//
// ---------- por que isto é um teste de texto ----------
// Em jsdom não existe layout: `getBoundingClientRect` devolve zero e
// `@media` não é avaliado. Nenhum teste desta suíte consegue ver a
// largura de um balão. O que dá para prender aqui é a FORMA da regra —
// e é o suficiente, porque as duas maneiras de estragar isto de novo
// são textuais: tirar o teto, ou "consertar" mexendo na regra base.
describe("o balão de mensagem tem teto no monitor", () => {
  const bloco = (consulta) => {
    const i = css.indexOf(`@media (min-width: ${consulta})`);
    if (i === -1) return "";
    let nivel = 0;
    for (let j = css.indexOf("{", i); j < css.length; j++) {
      if (css[j] === "{") nivel++;
      else if (css[j] === "}" && --nivel === 0) return css.slice(i, j + 1);
    }
    return "";
  };

  // Cada `@media (min-width: 1200px)` do arquivo; o teto pode morar em
  // qualquer um deles (hoje mora no segundo, que é o que vem depois das
  // declarações base do chat — antes delas a regra perderia por ordem).
  const blocos1200 = [...css.matchAll(/@media \(min-width: 1200px\)/g)].map((m) => {
    let nivel = 0;
    for (let j = css.indexOf("{", m.index); j < css.length; j++) {
      if (css[j] === "{") nivel++;
      else if (css[j] === "}" && --nivel === 0) return css.slice(m.index, j + 1);
    }
    return "";
  });

  it("acima de 1200px o balão para num número, não numa porcentagem", () => {
    const comTeto = blocos1200.filter((b) => /\.msg-group\s*\{[^}]*max-width:\s*min\(/.test(b));
    expect(comTeto.length).toBe(1);
    expect(comTeto[0]).toMatch(/\.msg-group\s*\{\s*max-width:\s*min\(82%,\s*560px\)/);
  });

  // ---------- e o celular continua exatamente como estava ----------
  // A tentação é trocar o `82%` da regra base por `min(82%, 560px)`: uma
  // linha a menos, e no celular "dá no mesmo" porque 82% de 366px são
  // 300px, bem abaixo do teto. Dá no mesmo HOJE. A regra base é a que
  // vale para todo telefone que existe, inclusive os que ainda não
  // existem — e um tablet estreito em paisagem já passa dos 683px de
  // painel que fazem o teto morder.
  it("a regra base segue sendo só a porcentagem", () => {
    const base = css.match(/\n\s*\.msg-group\s*\{[^}]*\}/);
    expect(base).toBeTruthy();
    expect(base[0]).toMatch(/max-width:\s*82%\s*;/);
    expect(base[0]).not.toMatch(/min\(/);
  });

  // A lista de conversas cresce junto, no degrau em que sobra espaço.
  // Medido: 225px dão 164px de texto, e o corte só pega nome de 26
  // letras (179px) e título longo com capítulo (185px).
  it("a lista de conversas alarga a 1600px", () => {
    expect(bloco("1600px")).toBeTruthy();
    const b1600 = [...css.matchAll(/@media \(min-width: 1600px\)/g)]
      .map((m) => {
        let nivel = 0;
        for (let j = css.indexOf("{", m.index); j < css.length; j++) {
          if (css[j] === "{") nivel++;
          else if (css[j] === "}" && --nivel === 0) return css.slice(m.index, j + 1);
        }
        return "";
      })
      .filter((b) => /\.conversas \.social-side/.test(b));
    expect(b1600).toHaveLength(1);
    expect(b1600[0]).toMatch(/\.conversas \.social-side\s*\{\s*width:\s*280px/);
  });
});
