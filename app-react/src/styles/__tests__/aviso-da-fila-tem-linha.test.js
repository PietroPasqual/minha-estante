import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { analisarCss } from "./analisar-css";

const caminho = (p) => resolve(process.cwd(), p);
const indexCss = readFileSync(caminho("src/styles/index.css"), "utf8");
const estanteCss = readFileSync(caminho("src/features/estante/estante.css"), "utf8");
const REGRAS = analisarCss(estanteCss);
const REGRAS_INDEX = analisarCss(indexCss);

// ---------- o aviso da fila não divide a linha dos controles ----------
// Ele é TEXTO de largura natural no meio de uma linha de botões, e o
// primeiro a pagar é o filtro de tipo — o mesmo defeito que já tinha
// tirado a contagem de obras dali. Medido no Chromium a 412px, com o DOM
// real da barra:
//
//   fila vazia                    o select de tipo fica com 121px
//   aviso na fila dos controles   o select de tipo fica com  76px
//   idem, com dois dígitos        o select de tipo fica com  68px
//   aviso em linha própria        o select de tipo fica com 121px
//
// Em 68px sobra "os" dentro da caixa. Com a linha própria o filtro volta
// à largura que teria se não houvesse nada na fila: o aviso deixa de
// custar espaço a quem divide a barra com ele.
const noCelular = (regras, sel) =>
  regras.find((r) => r.sel === sel && /max-width:\s*559px/.test(r.contexto));
const daBarra = (sel) => noCelular(REGRAS, sel);

describe("o aviso da fila ganha a linha dele no celular", () => {
  it("a regra existe, e dentro do bloco de celular", () => {
    const r = daBarra(".subbar > .fila-badge");
    expect(r, "sem ela o aviso espreme o filtro de tipo até sobrar 'os'").toBeTruthy();
    expect(r.corpo).toMatch(/flex:\s*1 0 100%/);
  });

  // Sem o `order`, o `flex-basis: 100%` manda o aviso para DEPOIS de
  // tudo: a notícia de que há dado sem salvar terminaria embaixo do
  // seletor de ordenação.
  it("fica acima dos controles, junto da contagem", () => {
    const r = daBarra(".subbar > .fila-badge");
    expect(r.corpo).toMatch(/order:\s*-1/);
    const mono = noCelular(REGRAS_INDEX, ".subbar > .mono");
    expect(mono.corpo).toMatch(/order:\s*-1/);
  });

  // A regra e a da contagem decidem a mesma coisa sobre a mesma barra,
  // mas não podem morar juntas: `.fila-badge` é classe só da estante, e
  // o css-da-estante.test.js cobra que regra da estante fique na folha
  // da estante. O que amarra as duas é o comentário cruzado — e é isso
  // que este teste guarda, porque um comentário some sem quebrar nada.
  it("as duas decisões continuam apontando uma para a outra", () => {
    expect(estanteCss).toMatch(/\.subbar > \.mono/);
    expect(indexCss).toMatch(/aviso da fila/);
  });
});
