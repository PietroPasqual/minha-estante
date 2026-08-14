import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { analisarCss } from "./analisar-css";

const css = readFileSync(resolve(process.cwd(), "src/styles/index.css"), "utf8");
const REGRAS = analisarCss(css);
const regra = (sel) => REGRAS.find((r) => r.sel === sel);

// ---------- grupo de chip é GRADE, não flex ----------
// A classe base `.chips` é `display: flex; flex-wrap: wrap`, e o flex dá
// a cada botão a largura do próprio texto. Num grupo de opções isso
// produz uma escada: caixas de tamanhos diferentes quebrando onde calhar.
//
// Medido a 390px, antes desta regra:
//
//   status da obra   4 chips, quebravam 3 + 1 ("Finalizado" órfão)
//   feed do perfil   8 chips, quebravam 2 + 3 + 2 + 1, de 88 a 177px
//   visibilidade     3 chips, quebravam 1 + 2 (69 / 81 / 154px)
//
// Depois: todos com a mesma largura (179px na coluna de 390px), e a
// maior largura natural (177px) continua cabendo sem quebrar linha.
//
// Isto não vale para `.chips` em geral de propósito: há grupos de UM
// botão só (aparência, estante pública), onde grade não muda nada e
// esticar o botão até a metade da tela seria pior.
describe("os grupos de opção não quebram em escada", () => {
  it("a grade de dois existe e é grade mesmo", () => {
    const r = regra(".chips.grade-2");
    expect(r, "a grade sumiu: os chips voltam a quebrar onde calha").toBeTruthy();
    expect(r.corpo).toContain("display: grid");
    expect(r.corpo).toMatch(/grid-template-columns:\s*repeat\(2, 1fr\)/);
  });

  // ---------- o ímpar não fica órfão ----------
  // Em duas colunas, um grupo com número ímpar deixaria o último sozinho
  // e com metade da largura — trocaria uma escada por uma sobra. A regra
  // faz o último atravessar quando ele é ímpar, e ela é geral: vale hoje
  // para os três de visibilidade e vale sozinha no dia em que um grupo
  // ganhar ou perder um item.
  it("o último de um grupo ímpar atravessa as duas colunas", () => {
    const r = regra(".chips.grade-2 > :last-child:nth-child(odd)");
    expect(r, "o ímpar voltou a ficar órfão pela metade").toBeTruthy();
    expect(r.corpo).toContain("grid-column: 1 / -1");
  });

  it("o texto do chip fica centrado na caixa que a grade deu", () => {
    const centrados = REGRAS.filter(
      (r) => /\.chips\.(grade-2|status-obra) \.chip/.test(r.sel) && r.corpo.includes("center")
    );
    expect(centrados.length, "sem isto o rótulo cola na esquerda da caixa").toBeGreaterThan(0);
  });
});
