import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { analisarCss } from "./analisar-css";

const css = readFileSync(resolve(process.cwd(), "src/styles/index.css"), "utf8");
const REGRAS = analisarCss(css);
const corpoDe = (sel) => {
  const r = REGRAS.find((x) => x.sel === sel);
  return r ? r.corpo : null;
};

// ---------- o atalho tem de estar escondido E alcançável ----------
// As duas coisas juntas são o item inteiro, e são fáceis de quebrar em
// direções opostas:
//
//   `display: none` (ou `visibility: hidden`) tira da ordem do Tab — o
//   atalho deixa de existir para exatamente quem ele serve, e nada na
//   tela denuncia, porque para quem usa mouse está igual;
//
//   esquecer de trazê-lo de volta no foco deixa um botão invisível
//   recebendo o primeiro Tab da página, o que é pior que não ter atalho.

describe("o atalho de pular para o conteúdo", () => {
  const escondido = corpoDe(".pular-conteudo");
  const comFoco = corpoDe(".pular-conteudo:focus");

  it("existe no CSS", () => {
    expect(escondido, "a regra sumiu").toBeTruthy();
    expect(comFoco, "sem a regra de foco ele nunca aparece").toBeTruthy();
  });

  it("sai da tela sem sair da ordem do Tab", () => {
    expect(escondido).toMatch(/transform:\s*translateY\(-\d+%\)/);
    expect(escondido, "escondido assim ele some do Tab").not.toMatch(/display:\s*none/);
    expect(escondido, "idem").not.toMatch(/visibility:\s*hidden/);
  });

  it("volta para a tela ao receber foco", () => {
    expect(comFoco).toMatch(/transform:\s*translateY\(0\)/);
  });

  // Com `absolute` ele apareceria na altura do topo do DOCUMENTO, que
  // depois de rolar a estante é longe do olho de quem apertou Tab.
  it("fica preso ao canto da janela, e não ao topo do documento", () => {
    expect(escondido).toMatch(/position:\s*fixed/);
  });

  // O cabeçalho é preso e a tira do rail também: parar atrás de um deles
  // é o mesmo que não aparecer.
  it("passa por cima do cabeçalho e do rail", () => {
    expect(escondido).toContain("--z-overlay");
  });
});

// O `<main>` recebe foco por programa ao trocar de seção. Um retângulo em
// volta da página inteira assusta e não informa.
describe("o destino do foco", () => {
  it("não desenha anel de foco em volta da página", () => {
    expect(corpoDe("#conteudo:focus")).toMatch(/outline:\s*none/);
  });
});
