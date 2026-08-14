import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { analisarCss } from "./analisar-css";

const css = readFileSync(resolve(process.cwd(), "src/styles/index.css"), "utf8");
const REGRAS = analisarCss(css);
const regra = (sel, filtro = () => true) => REGRAS.filter((r) => r.sel === sel).find(filtro);

// ---------- o formulário de obra ----------
// Dois pedidos do dono, com a tela na frente. As duas correções são de
// coerência: o formulário já tinha as respostas, só não as aplicava
// nestes dois lugares.
describe("os chips de status não deixam órfã", () => {
  // Os chips de TIPO ganharam grade explícita (3 colunas, 2 abaixo de
  // 380px); os de STATUS ficaram no `flex-wrap` da classe base. São
  // quatro, e a 390px quebravam 3 + 1 — "Finalizado" sozinho numa linha
  // e com largura diferente das outras três, porque o flex dá a cada um
  // a largura do próprio texto.
  it("são uma grade, e não um flex que quebra sozinho", () => {
    const r = regra(".chips.status-obra");
    expect(r, "a grade dos status sumiu: eles voltam a quebrar 3 + 1").toBeTruthy();
    expect(r.corpo).toContain("display: grid");
    expect(r.corpo).toMatch(/grid-template-columns:\s*repeat\(2, 1fr\)/);
  });
});

// ---------- a cor que significava outra coisa ----------
// `--social` é o acento da SEÇÃO social: é ela que pinta as abas Amigos,
// Trilha e Grupos. O botão de buscar no catálogo é da estante, e vestia
// essa cor — dizia "social" numa tela que não tem nada de social.
//
// E havia um defeito junto: o fundo era `rgba(10,110,114,…)`, o turquesa
// do tema CLARO, escrito à mão. No tema escuro o `--social` vira
// #21B8BE, mas o fundo continuava o do claro — borda de uma cor, miolo
// de outra.
describe("os botões de buscar falam a língua da estante", () => {
  it("não vestem o acento da seção social", () => {
    for (const sel of [".btn-fetch"]) {
      const r = regra(sel);
      expect(r, `${sel} sumiu`).toBeTruthy();
      expect(r.corpo, `${sel} voltou a usar a cor da seção social`).not.toContain("var(--social)");
    }
  });

  // O que substituiu não pode ser outro valor à mão: cor escrita direto
  // não acompanha a troca de tema, que foi exatamente o defeito de antes.
  it("e usam token, não cor escrita à mão", () => {
    const r = regra(".btn-fetch");
    expect(r.corpo).toContain("var(--ink)");
    expect(r.corpo, "voltou a cor fixa, que não acompanha o tema").not.toMatch(/rgba\(10\s*,/);
  });
});
