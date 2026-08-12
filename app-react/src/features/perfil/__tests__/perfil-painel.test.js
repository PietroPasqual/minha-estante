import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const css = readFileSync(resolve(process.cwd(), "src/features/perfil/perfil.css"), "utf8");

// ---------- a regra nº 1 do documento: o celular não muda ----------
// O Perfil virou painel de duas colunas no PC. O mecanismo que garante
// que isso não alcança o celular é um só: TUDO que o painel adiciona
// mora dentro de um `@media (min-width: ...)`. Uma regra dessas não
// existe abaixo do piso.
//
// Este teste é grosseiro de propósito, como o coluna-unica: lê o arquivo
// como texto. Qualquer coisa mais esperta deixaria passar exatamente o
// caso que interessa — alguém mover uma linha do painel para fora do
// bloco, e ela passar a valer no celular sem ninguém notar.
describe("o painel do Perfil não alcança o celular", () => {
  // Recorta cada bloco @media com seu conteúdo, contando as chaves.
  const blocos = [];
  for (const m of css.matchAll(/@media ([^{]+)\{/g)) {
    let i = m.index + m[0].length;
    let nivel = 1;
    while (i < css.length && nivel > 0) {
      if (css[i] === "{") nivel++;
      else if (css[i] === "}") nivel--;
      i++;
    }
    blocos.push({ condicao: m[1].trim(), corpo: css.slice(m.index + m[0].length, i - 1) });
  }

  const foraDeMedia = (() => {
    let s = css;
    for (const b of blocos) s = s.replace(b.corpo, "");
    return s;
  })();

  it("a grade só existe dentro de um `@media (min-width: ...)`", () => {
    const comGrade = blocos.filter((b) => /\.perfil-page\s*\{[^}]*display:\s*grid/.test(b.corpo));
    expect(comGrade.length).toBeGreaterThan(0);
    for (const b of comGrade) expect(b.condicao).toMatch(/min-width/);
  });

  it("o `.perfil-page` solto não vira grade", () => {
    expect(foraDeMedia).not.toMatch(/\.perfil-page\s*\{[^}]*display:\s*grid/);
  });

  // O cabeçalho da pessoa e o formulário de Configurações atravessam as
  // duas colunas: um é quem a pessoa é, o outro é formulário e não
  // painel. Se algum sair da lista, ele passa a ocupar meia largura.
  it("o cabeçalho e as Configurações atravessam as duas colunas", () => {
    const span = css.match(/([^}]*)\{\s*grid-column:\s*1\s*\/\s*-1/);
    expect(span).toBeTruthy();
    expect(span[1]).toContain(".perfil-card-hero");
    expect(span[1]).toContain(".config-tab");
  });
});
