import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const css = readFileSync(resolve(process.cwd(), "src/styles/index.css"), "utf8");

// ---------- alvo de toque tem DUAS medidas ----------
// O bloco de alvos confortáveis sempre cuidou só da ALTURA. Por isso o
// "⋯ Mais" passava batido: no celular o rótulo é escondido, sobra o
// glifo, e o padding do bloco de telas estreitas é de 3px de cada lado.
//
// Medido no Chromium a 360px, com o DOM real da barra:
//
//   ▦ Grade          62,6 x 44
//   ⋯ Mais           24,0 x 44   <- uma lasca alta e fina
//   Todos os tipos   91,0 x 44
//   Recentes         73,7 x 44
//
// Depois do `min-width`: 44 x 44 no ⋯, os vizinhos se redistribuindo
// (54,6 / 79 / 73,7) e a barra continuando a caber — `barraCabe: true`,
// `menorLargura: 44`.

const bloco = (() => {
  const abre = "@media (max-width: 559px) and (pointer: coarse)";
  const i = css.indexOf(abre);
  if (i === -1) return "";
  let d = 0;
  for (let k = css.indexOf("{", i); k < css.length; k++) {
    if (css[k] === "{") d++;
    else if (css[k] === "}" && --d === 0) return css.slice(i, k);
  }
  return "";
})();

describe("botão que vira só ícone continua alcançável com o dedo", () => {
  it("o bloco de alvos de toque existe", () => {
    expect(bloco, "o @media de alvos de toque sumiu").not.toBe("");
  });

  // O `.stats-btn` é o botão que perde o rótulo no celular — tanto o de
  // visualização quanto o "⋯ Mais". Sem largura mínima ele encolhe até o
  // tamanho do glifo.
  it("o .stats-btn tem largura mínima, não só altura", () => {
    expect(bloco).toMatch(/\.stats-btn\s*\{[^}]*min-width:\s*44px/);
  });

  it("e continua com altura mínima", () => {
    expect(bloco).toMatch(/min-height:\s*44px/);
  });

  // ---------- o que este teste NÃO consegue ver ----------
  // Largura mínima não garante alvo confortável se o padding lateral for
  // negativo ou o botão for empurrado para fora. Isso é geometria, e
  // geometria se mede no navegador — foi o que os números do cabeçalho
  // deste arquivo fizeram. Aqui fica o que dá para travar em texto: que
  // a regra existe e continua no bloco certo.
  it("as duas medidas moram no mesmo bloco, e não soltas", () => {
    const solta = css.replace(bloco, "").match(/^\s*\.stats-btn\s*\{[^}]*min-width:\s*44px/m);
    expect(solta, "a largura mínima escapou do bloco de toque e vale no PC também").toBe(null);
  });
});
