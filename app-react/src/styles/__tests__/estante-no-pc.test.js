import { describe, it, expect } from "vitest";
import { cssDaEstante } from "./folhas.js";
import { analisarCss } from "./analisar-css";

const css = cssDaEstante();
const REGRAS = analisarCss(css);
const de = (sel) => REGRAS.filter((r) => r.sel === sel);
const semComentario = (c) => c.replace(/\/\*[\s\S]*?\*\//g, " ");

// ---------- a barra de trabalho é uma peça só ----------
// As duas fileiras da estante (busca + "Nova obra" em cima; contagem,
// visualização, filtros e menu embaixo) eram irmãs soltas, com margens
// diferentes. No PC liam como duas barras de coisas diferentes — e não
// são: as duas respondem "o que eu quero ver, e como".
describe("no PC as duas fileiras leem como um instrumento", () => {
  it("existe um invólucro, e ele só ganha forma acima de um piso", () => {
    const comForma = de(".barra-trabalho").filter((r) => /border:/.test(r.corpo));
    expect(comForma.length, "sumiu a faixa da barra de trabalho").toBeGreaterThan(0);
    for (const r of comForma) expect(r.contexto).toMatch(/min-width/);
  });

  it("no celular ele não existe para o layout", () => {
    // Nenhuma regra base: ali as duas fileiras continuam como sempre
    // foram, com as margens próprias delas, porque não cabem na mesma
    // linha de qualquer jeito.
    const base = de(".barra-trabalho").filter((r) => !r.contexto);
    expect(base, "a faixa vazou para o celular").toHaveLength(0);
  });

  // A faixa AGRUPA; ela não é um controle. Dar-lhe a borda de 2px de
  // tinta da gramática do app a poria no mesmo peso dos botões que ela
  // contém — duas caixas de tinta, uma dentro da outra.
  it("a borda dela é a linha fina, e não a borda de tinta dos controles", () => {
    const r = de(".barra-trabalho").find((x) => /border:/.test(x.corpo));
    expect(semComentario(r.corpo)).toMatch(/border:\s*2px solid var\(--linha\)/);
  });

  // Quem espaça passa a ser o invólucro. Sem isto sobram 32px de ar
  // dentro da faixa, e ela lê como duas caixas empilhadas com uma borda
  // em volta — que é o que ela existe para não ser.
  it("as fileiras perdem a margem própria dentro dela", () => {
    for (const sel of [".barra-trabalho .toolbar", ".barra-trabalho .subbar"]) {
      const r = de(sel).find((x) => /margin:/.test(x.corpo));
      expect(r, `${sel} não teve a margem zerada dentro da faixa`).toBeTruthy();
      expect(r.contexto).toMatch(/min-width/);
    }
  });
});

// ---------- a barra de seleção não pode cobrir a última obra ----------
// Ela é `sticky` no PC e `fixed` no celular: nos dois casos fica POR CIMA
// da lista. No modo de seleção isso é pior que em qualquer outro momento
// — a pessoa está escolhendo item a item, e o último da lista é o que ela
// não consegue ver para marcar.
describe("a barra contextual de seleção abre espaço para si", () => {
  it("com seleção ativa, as listas ganham respiro no fim", () => {
    const comRespiro = REGRAS.filter((r) =>
      /^\.selecionando \.(cards|grade|lista-compacta)$/.test(r.sel)
    );
    expect(comRespiro.length, "a barra voltou a cobrir a última obra").toBe(3);
    for (const r of comRespiro) expect(r.corpo).toMatch(/padding-bottom:\s*\d+px/);
  });

  it("o respiro é maior que a barra, mesmo com as ações em duas linhas", () => {
    const r = REGRAS.find((x) => x.sel === ".selecionando .cards");
    const px = Number(semComentario(r.corpo).match(/padding-bottom:\s*(\d+)px/)[1]);
    // 104px é a barra com as ações quebradas em duas linhas, medida a
    // 360px. Abaixo disso a última obra volta a sumir atrás dela.
    expect(px).toBeGreaterThanOrEqual(104);
  });

  it("e o respiro só existe enquanto há seleção", () => {
    // A classe mora no `#app-view` (ver `HomePage.jsx`). Uma regra sem
    // ela deixaria a lista terminando 120px antes do fim, sempre.
    const soltas = REGRAS.filter(
      (r) =>
        /^\.(cards|grade|lista-compacta)$/.test(r.sel) && /padding-bottom:\s*1[2-9]\d/.test(r.corpo)
    );
    expect(soltas, "o respiro do modo de seleção vazou para a lista comum").toEqual([]);
  });
});
