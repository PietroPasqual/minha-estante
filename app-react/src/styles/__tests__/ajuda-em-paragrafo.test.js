import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { analisarCss } from "./analisar-css";

// ---------- a ajuda não fica maior que o texto que ajuda ----------
// `.label-hint` nasceu dentro do `<label>`, que já tem 13px. Num `<p>`
// solto ela herdava os 16px do corpo: o convite das sugestões no Social
// eram quatro linhas em letra de título em cima de um botão de 12px, e a
// "linha discreta" da semana vazia no For you saía do mesmo tamanho. As
// Configurações tinham o conserto só para elas; ele subiu para o app.
//
// O `:where(p)` é a metade que importa: sem ele, `p.label-hint` passaria
// a vencer quem dá tamanho próprio ao parágrafo (`.alta-estado` 12px,
// `.ficha-sinopse` 13px) — e o conserto de um defeito viraria outro.

// caminho a partir da raiz do projeto: em jsdom, o import.meta.url do
// vitest não é um endereço de arquivo
const ler = (arquivo) => readFileSync(resolve(process.cwd(), arquivo), "utf8");
const REGRAS = analisarCss(ler("src/styles/index.css"));

describe("a ajuda em parágrafo solto", () => {
  const regra = REGRAS.find((r) => r.sel === ":where(p).label-hint");

  it("tem tamanho de ajuda, e não o do corpo", () => {
    expect(regra, "sumiu a regra: o `<p>` volta a herdar os 16px do corpo").toBeTruthy();
    const px = Number(regra.corpo.match(/font-size:\s*([\d.]+)px/)?.[1]);
    expect(px).toBeGreaterThanOrEqual(11);
    expect(px).toBeLessThanOrEqual(13);
  });

  it("não soma especificidade a quem já tem tamanho próprio", () => {
    const comEspecificidade = REGRAS.filter((r) => /(^|[\s>+~])p\.label-hint\b/.test(r.sel));
    expect(
      comEspecificidade.map((r) => r.sel),
      "`p.label-hint` venceria `.alta-estado` e `.ficha-sinopse`: use `:where(p)`"
    ).toEqual([]);
  });
});
