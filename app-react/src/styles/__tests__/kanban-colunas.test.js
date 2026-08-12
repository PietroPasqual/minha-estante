import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { STATUS } from "../../lib/helpers";

const css = readFileSync(resolve(process.cwd(), "src/styles/index.css"), "utf8");

// ---------- o número do CSS tem de seguir os dados ----------
// O Kanban monta as colunas com `Object.keys(STATUS)`, mas a grade
// declarava `repeat(3, ...)` à mão. Quando o `em_pausa` entrou como
// quarto status, ele ganhou coluna e ganhou cor — e a grade não
// acompanhou: a quarta quebrava sozinha para uma segunda fileira,
// embaixo das três.
//
// Nada acusava. O celular não via (lá a `.kanban` vira `display: flex`,
// e `grid-template-columns` fica inerte num container flex), e no PC era
// só um quadro estranho que ninguém sabia dizer por quê. O comentário do
// próprio Kanban.jsx ainda listava três nomes, na ordem trocada.
//
// Este teste existe para o próximo status. Adicionar um quinto em
// lib/helpers.js sem mexer no CSS passa a quebrar aqui, e não em
// silêncio na tela de quem usa.
describe("a grade do quadro tem uma coluna por status", () => {
  it("o `repeat(N)` da `.kanban` casa com quantos status existem", () => {
    const regra = css.match(/\.kanban\s*\{[^}]*\}/)[0];
    const m = regra.match(/grid-template-columns:\s*repeat\((\d+),/);
    expect(m).toBeTruthy();
    expect(Number(m[1])).toBe(Object.keys(STATUS).length);
  });

  // Se alguém trocar a grade por outra coisa, o teste acima passaria a
  // não achar o `repeat` — e o `toBeTruthy` acima já pega isso. Este
  // segura o outro lado: que os quatro status continuem existindo, para
  // o número não ser satisfeito apagando um deles.
  it("os quatro status continuam lá, com `em_pausa` entre lendo e finalizado", () => {
    expect(Object.keys(STATUS)).toEqual(["lendo", "comecar", "em_pausa", "finalizado"]);
  });

  // A regra que vale no celular é outra, e precisa continuar sendo: lá as
  // quatro colunas ficam numa faixa que rola de lado, não numa grade.
  it("no celular a `.kanban` continua sendo faixa rolável, não grade", () => {
    const noCelular = css.match(/@media \(max-width: 559px\)[\s\S]*?\.kanban\s*\{[^}]*\}/g) || [];
    expect(noCelular.length).toBeGreaterThan(0);
    expect(noCelular.at(-1)).toContain("display: flex");
    expect(noCelular.at(-1)).toContain("overflow-x: auto");
  });
});
