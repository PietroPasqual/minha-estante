import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { analisarCss } from "./analisar-css";
import { MOLDURAS, IDS_DAS_MOLDURAS } from "../../lib/molduras";

const css = readFileSync(resolve(process.cwd(), "src/features/perfil/perfil.css"), "utf8");
const REGRAS = analisarCss(css);

// O corpo de todas as regras que mencionam a classe de uma moldura,
// juntas — uma moldura pode ser desenhada por mais de uma regra (a
// serrilha usa `::after`, e a base delas compartilha o `position`).
const corpoDe = (id) =>
  REGRAS.filter((r) => r.sel.includes(`.moldura-${id}`))
    .map((r) => r.corpo.replace(/\/\*[\s\S]*?\*\//g, " "))
    .join("\n");

describe("toda moldura do catálogo existe no CSS", () => {
  // Uma moldura sem regra nenhuma é uma opção que a pessoa escolhe e não
  // vê acontecer nada. O catálogo, o CSS e o CHECK do banco são três
  // listas; esta compara duas delas (o `listas-e-sql.test.js` compara a
  // terceira).
  it.each(IDS_DAS_MOLDURAS)("%s tem regra", (id) => {
    expect(corpoDe(id), `nenhuma regra desenha a moldura ${id}`).not.toBe("");
  });
});

// ---------- a moldura é assinatura, e assinatura segue o acento ----------
// `--red` aqui faria a moldura ignorar a cor escolhida e, pior, usar a
// cor que significa "Lendo" e "perigo" no resto do app. A fronteira está
// travada em `vermelho-semantico.test.js`; esta é a metade positiva
// dela.
describe("todas pintam com o acento", () => {
  it.each(IDS_DAS_MOLDURAS)("%s usa var(--acento)", (id) => {
    expect(corpoDe(id)).toMatch(/var\(--acento(-rgb)?\)/);
  });

  it.each(IDS_DAS_MOLDURAS)("%s não usa var(--red)", (id) => {
    expect(corpoDe(id)).not.toMatch(/var\(--red/);
  });

  it.each(IDS_DAS_MOLDURAS)("%s não tem cor escrita à mão", (id) => {
    // `#fff` e `#000` passam: eles aparecem no vão do anel duplo e na
    // máscara da serrilha, onde são preto/branco de composição e não cor
    // de marca. Qualquer outro literal é cor escolhida por alguém.
    const literais = (corpoDe(id).match(/#[0-9a-f]{3,8}\b/gi) || []).filter(
      (c) => !/^#(fff|000)$/i.test(c)
    );
    expect(literais, `${id} tem cor cravada`).toEqual([]);
  });
});

// ---------- a moldura não pode mudar o TAMANHO do avatar ----------
// O tamanho vem de classe de superfície (28px no rail, 96px no perfil).
// Uma `border` entraria na conta da caixa e empurraria o layout de toda
// tela que ligasse a moldura — seria uma moldura que ninguém pode usar.
//
// As duas que precisam de traço interrompido (pontilhada e tracejada)
// usam borda num `::after` POSICIONADO, que não participa do fluxo.
describe("nenhuma empurra o layout", () => {
  it.each(IDS_DAS_MOLDURAS)("%s não põe borda no próprio elemento", (id) => {
    const propria = REGRAS.filter((r) => r.sel === `.moldura-${id}`)
      .map((r) => r.corpo.replace(/\/\*[\s\S]*?\*\//g, " "))
      .join("\n");
    expect(propria, `${id} usa border e vai mudar o tamanho do avatar`).not.toMatch(
      /(^|[;{\s])border\s*:/
    );
  });

  it("as que usam borda a põem num ::after posicionado", () => {
    for (const id of ["pontilhada", "tracejada"]) {
      const regra = REGRAS.find((r) => r.sel === `.moldura-${id}::after`);
      expect(regra, `${id} perdeu o ::after`).toBeTruthy();
      expect(corpoDe(id)).toMatch(/position:\s*absolute/);
    }
  });
});

// ---------- nada de imagem externa ----------
// Oito PNG seriam oito arquivos baixados por quem abre um feed com oito
// autores, cada um em versão clara, escura e retina.
describe("desenhadas, e não baixadas", () => {
  it.each(IDS_DAS_MOLDURAS)("%s não pede arquivo", (id) => {
    expect(corpoDe(id)).not.toMatch(/url\(/);
  });
});

// ---------- 320px é a tela mais estreita que o app promete ----------
// Três colunas com `minmax(0, 1fr)`: `1fr` sozinho é `minmax(auto, 1fr)`,
// e o `auto` é a largura INTRÍNSECA do conteúdo — foi o que arrastou a
// página na vitrine de destaques, com capas de 1200px.
describe("a grade de escolha cabe em 320px", () => {
  it("as colunas não podem crescer além da caixa", () => {
    const regra = REGRAS.find((r) => r.sel === ".molduras-grade");
    expect(regra, "sumiu a grade").toBeTruthy();
    expect(regra.corpo).toMatch(/grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)/);
  });
});

describe("o catálogo e o CSS não divergem em número", () => {
  it("são dez", () => {
    expect(MOLDURAS).toHaveLength(10);
  });
});

// ============================================================
//  As insígnias — Etapa 3
// ============================================================
// ---------- por que ficha, e não emoji solto ----------
// A primeira versão era o emoji cru a 13px. Na foto do perfil ele virou
// um ponto colorido ao lado de um selo com contorno de tinta e sombra
// dura, e o dono disse o que a foto mostrava: "parecem pequenas e sem
// graça". O problema não era o tamanho — era não pertencer.
//
// Neste app tudo que é conquista tem moldura. Este teste guarda que a
// insígnia continua tendo a dela.
describe("a insígnia tem a moldura da casa", () => {
  const global = readFileSync(resolve(process.cwd(), "src/styles/index.css"), "utf8");
  const regras = analisarCss(global);
  const ficha = regras
    .filter((r) => r.sel === ".selo-insignia")
    .map((r) => r.corpo.replace(/\/\*[\s\S]*?\*\//g, " "))
    .join("\n");

  it("tem contorno de tinta", () => {
    expect(ficha, "sem contorno ela vira sujeira na tela").toMatch(/border:[^;]*var\(--ink\)/);
  });

  // ---------- a sombra é do ACENTO, e essa é a regra ----------
  // Esta base tem duas convenções, e não uma:
  //
  //   preenchido de acento  ->  sombra de tinta   (.selo-titulo)
  //   preenchido de fundo   ->  sombra de ACENTO  (.perfil-badge-membro)
  //
  // A segunda versão da ficha era fundo de superfície com sombra de
  // tinta — uma terceira espécie, que não existe em lugar nenhum desta
  // base, e que na foto lia como peça de outro app.
  it("a sombra é do acento, porque o fundo é de superfície", () => {
    expect(ficha).toMatch(/background:\s*var\(--surface\)/);
    expect(ficha, "fundo de superfície pede sombra de acento").toMatch(
      /box-shadow:[^;]*var\(--acento\)/
    );
    expect(ficha, "sombra de tinta é para quem é preenchido de acento").not.toMatch(
      /box-shadow:[^;]*var\(--ink\)/
    );
  });

  it("e é grande o bastante para se ver", () => {
    const m = ficha.match(/width:\s*(\d+(?:\.\d+)?)px/);
    expect(m, "a ficha perdeu a largura").toBeTruthy();
    expect(Number(m[1])).toBeGreaterThanOrEqual(22);
  });

  // O raio e a inclinação saem do `.perfil-badge-membro`, que é a
  // caixinha "LEITOR desde" logo abaixo dela no mesmo cartão. Duas peças
  // vizinhas com geometria diferente leem como duas decisões.
  it("a geometria é a do badge vizinho", () => {
    const vizinho = analisarCss(
      readFileSync(resolve(process.cwd(), "src/features/perfil/perfil.css"), "utf8")
    )
      .filter((r) => r.sel === ".perfil-badge-membro")
      .map((r) => r.corpo)
      .join("");
    const raio = (css) => (css.match(/border-radius:\s*(\d+)px/) || [])[1];
    const grau = (css) => (css.match(/rotate\((-?\d+(?:\.\d+)?)deg\)/) || [])[1];
    expect(raio(ficha), "raio diferente do badge vizinho").toBe(raio(vizinho));
    expect(Math.abs(Number(grau(ficha))), "inclinação diferente do badge vizinho").toBe(
      Math.abs(Number(grau(vizinho)))
    );
  });

  // Três fichas na mesma inclinação viram um bloco; alternadas, leem como
  // três coisas. É o mesmo recurso das alças dos módulos.
  it("a fileira alterna a inclinação", () => {
    expect(ficha).toMatch(/transform:\s*rotate\(-?\d/);
    const par = regras.find((r) => r.sel === ".selo-insignia:nth-child(2n)");
    expect(par, "sem a alternância a fileira vira um bloco só").toBeTruthy();
  });
});
