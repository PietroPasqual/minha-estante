import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

// ---------- a tábua e a entrada, guardadas na folha ----------
// Nenhum teste de CSS daqui enxerga pixel; o que dá para guardar são as
// CONDIÇÕES de que o desenho depende:
//
//   - a tábua só forma uma prateleira contínua se as colunas da grade
//     encostam (sem vão entre elas): o respiro mora no padding do tile;
//   - o `::after` do tile é a tábua; ele fica dentro da caixa do tile
//     (bottom: 0), porque o tile tem `content-visibility: auto`, que
//     implica `contain: paint` e cortaria qualquer coisa fora da caixa;
//   - a entrada precisa ser desligada com `prefers-reduced-motion`.

const css = readFileSync(resolve(process.cwd(), "src/features/estante/estante.css"), "utf8");
const regra = (seletor) => {
  const i = css.indexOf(seletor + " {");
  if (i < 0) return null;
  return css.slice(i, css.indexOf("}", i));
};

describe("a tábua da grade", () => {
  it("a grade não tem vão entre colunas", () => {
    expect(regra(".grade")).toMatch(/column-gap:\s*0/);
  });

  it("nenhuma regra de `.grade` devolve o `gap` curto (que reabriria o vão)", () => {
    const abertas = css.match(/\.grade\s*\{[^}]*(?<![-\w])gap:/g) || [];
    expect(abertas, "use `row-gap`, não `gap`, em `.grade`").toEqual([]);
  });

  it("a tábua fica dentro da caixa do tile", () => {
    const tabua = regra(".grade .tile::after,\n  .grade .pasta::after");
    expect(tabua).not.toBeNull();
    expect(tabua).toMatch(/bottom:\s*0/);
  });
});

describe("a entrada das capas", () => {
  it("é desligada com prefers-reduced-motion", () => {
    const bloco = css.slice(
      css.indexOf("@media (prefers-reduced-motion: reduce) {\n    .grade.entrando")
    );
    expect(bloco).toMatch(/\.grade\.entrando \.tile \{ animation: none; \}/);
  });
});
