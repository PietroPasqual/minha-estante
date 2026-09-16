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
  it("são oito", () => {
    expect(MOLDURAS).toHaveLength(8);
  });
});
