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

// ---------- o respiro que mirava um lugar onde o campo não mora mais ----------
// O botão logo abaixo do Nome ("Buscar … e capa", "Vincular ao catálogo")
// nascia colado no campo, a 2px. A correção foi uma regra de vizinho
// imediato — e ela parou de valer em silêncio quando a capa foi morar ao
// lado do nome: o campo saiu de dentro da `.campo-largo`, o seletor
// continuou no arquivo e o botão voltou a encostar.
//
// Por isso o teste não confere um nome escrito à mão: ele descobre, no
// próprio formulário, em que bloco o campo Nome mora, e exige que a
// regra mire ESSE bloco. Se o campo mudar de casa de novo, quem mudou
// fica sabendo aqui, e não pela foto.
describe("o botão abaixo do Nome não nasce colado nele", () => {
  const jsx = readFileSync(resolve(process.cwd(), "src/features/estante/ObraForm.jsx"), "utf8");
  const antes = jsx.slice(0, jsx.indexOf('id="f-name"'));
  const bloco = [...antes.matchAll(/<div className="([^"]+)"/g)].at(-1)?.[1] ?? "";
  const casa = bloco.split(/\s+/).find((c) => c && c !== "field");

  it("o campo Nome mora num bloco com classe própria", () => {
    expect(casa, "não achei o bloco do campo Nome no ObraForm.jsx").toBeTruthy();
  });

  it.each([".capa-controles", ".btn-more"])("o %s logo abaixo ganha 10px de respiro", (vizinho) => {
    const sel = `.form-obra .${casa} > input + ${vizinho}`;
    const r = regra(sel);
    expect(r, `${sel} não existe: o botão volta a nascer colado no campo`).toBeTruthy();
    expect(r.corpo).toMatch(/margin-top:\s*10px/);
  });
});
