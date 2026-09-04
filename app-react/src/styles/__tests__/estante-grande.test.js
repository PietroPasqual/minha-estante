import { describe, it, expect } from "vitest";
import { cssDaEstante } from "./folhas.js";
import { analisarCss } from "./analisar-css";

// A estante mora em duas folhas; ver `folhas.js`.
const css = cssDaEstante();
const REGRAS = analisarCss(css);
const corpoDe = (sel) => {
  const achadas = REGRAS.filter((x) => x.sel === sel && /content-visibility/.test(x.corpo));
  return achadas.length ? achadas[0].corpo : null;
};

// ---------- os três modos, e nenhum deles esquecido ----------
// Cada modo de ver a estante desenha um item diferente — `.card` na
// lista, `.tile` na grade, `.lc-row` no compacto — e o corte só vale para
// quem o tem. Deixar um de fora é a falha que não aparece: a tela
// continua certa, só volta a custar o layout de 500 itens.
const MODOS = [
  { modo: "lista", sel: ".card" },
  { modo: "grade", sel: ".tile" },
  { modo: "compacto", sel: ".lc-row" },
];

describe("a estante grande não paga o layout do que está fora da tela", () => {
  it.each(MODOS)("$modo ($sel) pula o que não está à vista", ({ sel }) => {
    const corpo = corpoDe(sel);
    expect(corpo, `${sel} perdeu o content-visibility`).toBeTruthy();
    expect(corpo).toMatch(/content-visibility:\s*auto/);
  });

  // ---------- sem o tamanho reservado, a barra de rolagem enlouquece ----------
  // `content-visibility: auto` sozinho faz o item fora da tela valer
  // ZERO de altura: a página encolhe para a altura da janela e a barra
  // de rolagem salta a cada rolagem. É o defeito clássico da técnica, e
  // é uma linha de distância.
  it.each(MODOS)("$modo reserva a altura do item que ainda não desenhou", ({ sel }) => {
    expect(corpoDe(sel)).toMatch(/contain-intrinsic-size:\s*auto\s+\d+px/);
  });

  // O `auto` antes do número é o que manda o navegador LEMBRAR o tamanho
  // real depois da primeira vez. Sem ele, um item mais alto que a
  // estimativa continua mentindo para sempre — e a estimativa é uma só
  // para obras de nome curto e de nome que quebra em três linhas.
  it.each(MODOS)("$modo deixa o navegador corrigir a estimativa", ({ sel }) => {
    expect(corpoDe(sel)).toContain("auto ");
  });

  // A altura é a da caixa de CONTEÚDO: borda e preenchimento entram por
  // cima dela. Medida com a caixa inteira, a barra de rolagem ficou 30%
  // maior que o documento — e o número passa despercebido numa revisão,
  // porque parece igualmente plausível.
  // ---------- por que o número do `.tile` mudou ----------
  // Os 208px eram a altura de um tile de TRÊS colunas num telefone de
  // 390px, medida na tela. A grade do celular passou a ter duas colunas
  // (a capa era de 90px de largura e virou 163), e a mesma altura deixou
  // de descrever o mesmo elemento.
  //
  // O número novo não é medido no navegador — é derivado da caixa do
  // próprio tile, que é conhecida: a capa é `aspect-ratio: 2/3` e o
  // resto é respiro escrito no CSS. A conta está no comentário da regra.
  // Isso é aceitável AQUI e não seria em outro lugar, porque o `auto` do
  // `contain-intrinsic-size` faz o navegador substituir a estimativa
  // pela medida real assim que ele desenha o primeiro tile: o número só
  // vale para a primeira pintura.
  it("as alturas são as medidas na tela, e não números redondos", () => {
    expect(corpoDe(".card")).toContain("200px");
    expect(corpoDe(".tile")).toContain("319px");
    expect(corpoDe(".lc-row")).toContain("32px");
  });
});

// ---------- a medição fica no código ----------
// O item pedia os dois números escritos junto da regra. Sem eles, quem
// abrir isto daqui a um ano não sabe se a técnica pagou — e a primeira
// coisa que alguém faz com uma propriedade que não entende é apagar.
describe("o comentário guarda a medição", () => {
  const trecho = css.slice(
    css.indexOf("a estante grande sem virtualizar"),
    css.indexOf(".card { content-visibility")
  );

  it("diz em que condições foi medido", () => {
    expect(trecho).toMatch(/390×844/);
    expect(trecho).toMatch(/500 obras/);
    expect(trecho).toMatch(/mediana/);
  });

  it("tem o antes e o depois dos três modos", () => {
    for (const { modo } of MODOS) expect(trecho, modo).toContain(modo);
    // três linhas de tabela, cada uma com dois pares "antes → depois"
    expect(trecho.match(/→/g)?.length).toBeGreaterThanOrEqual(6);
  });

  // O plano dava um passo 2 (paginação por `.range()`) que só existia se
  // o passo 1 não bastasse. Ele não entrou, e o motivo tem de estar
  // escrito — senão vira dúvida a cada leitura.
  it("registra por que a paginação não entrou", () => {
    expect(trecho).toMatch(/\.range\(\)/);
  });
});
