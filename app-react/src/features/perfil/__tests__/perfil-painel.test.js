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

// ---------- as três famílias não podem ler como uma ----------
// O Perfil era uma pilha de cartões com EXATAMENTE o mesmo peso: mesma
// borda, mesma sombra, mesmo fundo, para nove blocos de naturezas
// completamente diferentes — quem você é, o que você tem, e o que você
// configura. Num painel assim o olho não tem por onde começar.
//
// A separação é por PESO, e não por cor (cor por família seria a sétima
// cor da tela). Este arquivo guarda que os três degraus continuam
// distintos — porque a maneira mais fácil de perdê-los é alguém ajustar
// uma família e deixar as outras onde estavam.
describe("identidade, acervo e manutenção têm pesos diferentes", () => {
  const bloco = (sel) => {
    const i = css.indexOf(sel + " {");
    expect(i, `${sel} sumiu do CSS`).toBeGreaterThan(-1);
    return css.slice(i, css.indexOf("}", i)).replace(/\/\*[\s\S]*?\*\//g, " ");
  };
  const px = (corpo, prop) => {
    const m = corpo.match(new RegExp(`${prop}:\\s*(\\d+(?:\\.\\d+)?)px`));
    return m ? Number(m[1]) : null;
  };

  const IDENT = ".perfil-card.perfil-identidade";
  const ACERVO = ".perfil-card.perfil-acervo";
  const MANUT = ".perfil-card.perfil-manutencao";

  it("as três famílias existem", () => {
    for (const sel of [IDENT, ACERVO, MANUT]) expect(bloco(sel).length).toBeGreaterThan(0);
  });

  it("a identidade é mais pesada que o acervo", () => {
    const i = bloco(IDENT);
    const a = bloco(ACERVO);
    expect(px(i, "border-width")).toBeGreaterThan(px(a, "border-width"));
    expect(px(i, "box-shadow")).toBeGreaterThan(px(a, "box-shadow"));
  });

  it("a manutenção não tem a sombra que diz `olhe para mim`", () => {
    const m = bloco(MANUT);
    expect(m).toMatch(/box-shadow:\s*none/);
    expect(m, "a borda de tinta a devolveria ao peso dos outros").toMatch(/var\(--linha\)/);
  });

  // Só a família de cima ganha a régua. Se duas ganharem, elas voltam a
  // disputar o olho — e o item que puxa a atenção nesta tela é um só.
  it("a régua de acento é exclusiva da identidade", () => {
    const comRegua = [
      ...css.matchAll(/([^{}]*)::before\s*\{[^}]*background:\s*var\(--acento\)/g),
    ].map((m) => m[1].trim());
    expect(comRegua.length, "sumiu a régua da família de identidade").toBeGreaterThan(0);
    for (const sel of comRegua) expect(sel).toContain("perfil-identidade");
  });

  // `border-top` de 5px entraria na conta da caixa e empurraria o
  // conteúdo para baixo só nesta família, desalinhando-a da de acervo ao
  // lado. É a mesma escolha, pelo mesmo motivo, do `.rail-item.ativo`.
  it("a régua não ocupa espaço na caixa", () => {
    expect(bloco(IDENT)).not.toMatch(/border-top:\s*[1-9]/);
  });
});

// ---------- a alvenaria e a zona desfeita também só existem no painel ----------
// O painel do PC deixou de ter fileiras compartilhadas (ver
// `alvenaria.js`): a zona do Acervo se desfaz na grade da página
// (`display: contents`) e, com o script ligado, as fileiras passam a ter
// 2px. As duas coisas só fazem sentido com a grade de duas colunas.
// Escapando do `@media`, no celular a zona perderia a margem que a
// separa da identidade (caixa `contents` não tem margem) — e o
// `[data-alvenaria]` empilharia a página inteira no mesmo lugar.
describe("a alvenaria só vale no painel", () => {
  const recortes = [];
  for (const m of css.matchAll(/@media ([^{]+)\{/g)) {
    let i = m.index + m[0].length;
    let nivel = 1;
    while (i < css.length && nivel > 0) {
      if (css[i] === "{") nivel++;
      else if (css[i] === "}") nivel--;
      i++;
    }
    recortes.push({ condicao: m[1].trim(), corpo: css.slice(m.index + m[0].length, i - 1) });
  }
  const semComentario = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "");
  const onde = (padrao) => recortes.filter((b) => padrao.test(semComentario(b.corpo)));
  const fora = recortes.reduce((s, b) => s.replace(b.corpo, ""), css);

  it("a zona do Acervo só se desfaz no painel", () => {
    const padrao = /\.perfil-zona-corpo\s*\{[^}]*display:\s*contents/;
    expect(onde(padrao).length, "sumiu o `display: contents` da zona").toBeGreaterThan(0);
    for (const b of onde(padrao)) expect(b.condicao).toMatch(/min-width:\s*1200px/);
    expect(semComentario(fora)).not.toMatch(/display:\s*contents/);
  });

  it("as fileiras miúdas só existem no painel, e lá o vão sai da grade", () => {
    const padrao = /\[data-alvenaria\]\s*\{[^}]*\}/;
    const achados = onde(padrao);
    expect(achados.length, "sumiu a regra da alvenaria").toBeGreaterThan(0);
    for (const b of achados) {
      expect(b.condicao).toMatch(/min-width:\s*1200px/);
      const regra = semComentario(b.corpo).match(padrao)[0];
      expect(regra, "com fileiras de 2px, o vão é do item").toMatch(/row-gap:\s*0/);
      expect(regra).toMatch(/grid-auto-rows:\s*var\(--passo-alvenaria/);
    }
    expect(semComentario(fora)).not.toContain("data-alvenaria");
  });

  // O script soma o vão na altura de cada item lendo `--vao-alvenaria`.
  // Se a grade sem script usasse outro número, o painel mudaria de ritmo
  // conforme o navegador tem ou não `ResizeObserver`.
  it("o vão que o script lê é o mesmo da grade sem ele", () => {
    const comVao = onde(/\.perfil-page\s*\{[^}]*--vao-alvenaria:\s*\d+px/);
    expect(comVao.length).toBeGreaterThan(0);
    for (const b of comVao) {
      expect(semComentario(b.corpo)).toMatch(
        /\.perfil-page\s*\{[^}]*row-gap:\s*var\(--vao-alvenaria\)/
      );
    }
  });
});
