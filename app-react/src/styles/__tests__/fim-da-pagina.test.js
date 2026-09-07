import { describe, it, expect } from "vitest";
import { cssBase } from "./folhas.js";
import { analisarCss } from "./analisar-css";

const css = cssBase();
const REGRAS = analisarCss(css);
const semComentario = (c) => c.replace(/\/\*[\s\S]*?\*\//g, " ");

// ---------- "as pastas e esses ficam cortando no final" ----------
// Foto do monitor, com a última fileira da estante encostada na borda de
// baixo da tela. O `body` reserva 80px de respiro para o `.bottom-nav`
// do celular; no PC essa barra não existe, e a regra que tirava os 80px
// tirou TUDO — o fim da página passou a ser exatamente o fim do último
// card.
//
// Medido no Chromium, com a estante rolada até o fim (12 obras):
//
//   tela        scrollHeight   fundo do último   sobra
//   1920×1080       1471            1471           0
//   1440×900        1476            1476           0
//   1280×800        1414            1414           0
//   pasta aberta     898             897           1
//
// Zero é o número errado porque a sombra dura é pintada FORA da altura
// rolável: o `.tile` tem `4px 4px 0` e o `.card` tem `5px 5px 0`, e
// esses pixels caem depois do fim da página. Com o respiro de volta a
// sobra é 24 nas três telas.

const PC = "@media (min-width: 900px)";

describe("no PC a página termina depois do último card, e não nele", () => {
  const noBloco = (sel) => REGRAS.filter((r) => r.sel === sel && r.contexto === PC);

  it("o corpo tem respiro no fim, e ele não é zero", () => {
    const corpo = noBloco("body").find((r) => /padding-bottom/.test(r.corpo));
    expect(corpo, "sumiu o respiro do fim da página no PC").toBeTruthy();
    const valor = semComentario(corpo.corpo)
      .match(/padding-bottom:\s*([^;]+)/)[1]
      .trim();
    expect(valor, "voltou a ser zero — a sombra do último card é cortada").not.toMatch(/^0(px)?$/);
  });

  // O respiro precisa passar a sombra mais funda que é pintada abaixo de
  // um card: 5px do `.card` da lista, 10px do `.tile` no hover (que sobe
  // 4px no `translateY`, então desce 6). E ainda sobrar papel: menos que
  // o vão entre as fileiras e a última lê como borda, não como fileira.
  it("e ele passa a sombra mais funda com folga de uma fileira", () => {
    const corpo = noBloco("body").find((r) => /padding-bottom/.test(r.corpo));
    const px = Number(semComentario(corpo.corpo).match(/--respiro-fim:\s*(\d+)px/)[1]);
    expect(px).toBeGreaterThanOrEqual(10 + 14);
  });

  // Ele não pode virar rolagem fantasma numa página curta. Com
  // `box-sizing: border-box`, o `min-height: 100vh` do `body` já conta o
  // padding — a garantia mora nessas duas linhas, e não aqui.
  it("o corpo continua com min-height em vh, que é o que absorve o respiro", () => {
    const base = REGRAS.find((r) => r.sel === "body" && !r.contexto);
    expect(semComentario(base.corpo)).toMatch(/min-height:\s*100vh/);
    expect(semComentario(REGRAS.find((r) => r.sel === "*" && !r.contexto).corpo)).toMatch(
      /box-sizing:\s*border-box/
    );
  });
});

// ---------- a conversa em tela cheia é o par disto ----------
// Ela mede a janela inteira e desconta o respiro do corpo; se as duas
// medidas se separarem, a conversa ganha uma rolagem de nada no fim.
describe("a tela cheia desconta o MESMO respiro", () => {
  it("a altura dela sai do mesmo botão, e não de um número repetido", () => {
    const r = REGRAS.find((x) => x.sel === "#app-view.tela-cheia" && x.contexto === PC);
    expect(r, "a tela cheia saiu do bloco do PC").toBeTruthy();
    expect(semComentario(r.corpo)).toMatch(/calc\(100dvh - var\(--respiro-fim/);
  });

  // Onde o `:has()` existe, o corpo perde o respiro (a conversa ocupa a
  // janela toda) — e o `calc` acima precisa saber disso, ou desconta um
  // respiro que já não está lá.
  it("onde o corpo perde o respiro, o botão é zerado junto", () => {
    const r = REGRAS.find((x) => x.sel === "body:has(#app-view.tela-cheia)");
    expect(r).toBeTruthy();
    expect(semComentario(r.corpo)).toMatch(/padding-bottom:\s*0/);
    expect(
      semComentario(r.corpo),
      "zerou o padding e esqueceu a variável: a tela cheia fica 24px curta"
    ).toMatch(/--respiro-fim:\s*0/);
  });
});
