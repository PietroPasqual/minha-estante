import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const css = readFileSync(resolve(process.cwd(), "src/styles/index.css"), "utf8");

const corpoDe = (seletor) => {
  const i = css.indexOf(seletor);
  expect(i, `${seletor} sumiu do CSS`).toBeGreaterThan(-1);
  return css.slice(i, css.indexOf("}", i));
};

// ---------- o "ENTENDI" com um bloco vermelho em volta ----------
// Fotografado pelo usuário no guia. Parecia defeito de layout e não era:
// era a SELEÇÃO de texto, pintada pelo `::selection` (que usa o vermelho
// do app). No celular basta o toque escorregar um pouco para o Android
// entender "selecionar palavra" — e aí o rótulo do botão vira texto
// marcado, no meio de um controle que a pessoa só quis apertar.
describe("rótulo de botão não é texto para copiar", () => {
  it("todo button bloqueia a seleção", () => {
    const corpo = corpoDe("\n  button {");
    expect(corpo).toContain("user-select: none");
    // sem o prefixo o iOS ignora, que é justamente onde o gesto de
    // segurar-para-selecionar é mais fácil de disparar sem querer
    expect(corpo).toContain("-webkit-user-select: none");
  });

  // A exceção, e a única: a anotação da obra é um `button` para poder
  // expandir, mas o texto dentro dela é da PESSOA. Bloquear a cópia ali
  // seria tirar acesso ao que ela mesma escreveu.
  //
  // Ela mora DENTRO da regra que já existia para `.card-notes`. A
  // primeira versão criou uma segunda regra com o mesmo seletor, e este
  // teste foi quem acusou: o `indexOf` encontrava a regra ORIGINAL, sem
  // a declaração, e falhava. Duas regras para o mesmo seletor é a
  // duplicação que este arquivo existe para evitar.
  it("a anotação da obra continua selecionável", () => {
    const corpo = corpoDe(".card-notes {");
    expect(corpo).toContain("user-select: text");
    expect(corpo).toContain("-webkit-user-select: text");
  });

  // E há uma só: se aparecer outra, a de cima é a que vale e a de baixo
  // vira código morto de aparência inocente.
  it("existe uma regra .card-notes, não duas", () => {
    expect(css.match(/^\s*\.card-notes \{/gm) || []).toHaveLength(1);
  });

  // A ordem NÃO decide aqui: `.card-notes` é classe e `button` é
  // elemento, então a classe vence por especificidade em qualquer
  // posição. O que este teste guarda é que ninguém troque a exceção por
  // um seletor de elemento, onde a ordem passaria a mandar.
  it("a exceção é por classe, não por ordem", () => {
    expect(css).toMatch(/^\s*\.card-notes \{/m);
  });
});
