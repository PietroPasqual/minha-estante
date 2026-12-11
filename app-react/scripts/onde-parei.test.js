import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { DESTINO, OBRAS, linkDoAtalho, paginaOndeParei, slug } from "./onde-parei.js";
import { lerAtalho } from "../src/lib/atalhoCapitulo.js";

// ---------- "Onde parei no mangá?" ----------
// O HTML versionado é o que o script gera: mudar os dados sem rodar o
// script (ou editar o HTML à mão) deixa este teste vermelho.
describe("a página Onde parei", () => {
  it("o HTML versionado é o que o script gera", () => {
    expect(readFileSync(DESTINO, "utf8").replace(/\r\n/g, "\n")).toBe(paginaOndeParei());
  });

  it("cada ponto continua no capítulo seguinte ao último adaptado", () => {
    for (const obra of OBRAS)
      for (const p of obra.pontos) {
        expect(Number.isInteger(p.ultimo) && p.ultimo > 0, obra.nome).toBe(true);
        expect(p.continuar, `${obra.nome} — ${p.anime}`).toBe(p.ultimo + 1);
      }
  });

  it("as âncoras não se repetem", () => {
    const ids = OBRAS.map((o) => slug(o.nome));
    expect(new Set(ids).size).toBe(ids.length);
  });

  // O botão de cada obra é o atalho da extensão: o que o site lê dele
  // precisa ser exatamente a obra e o capítulo da página.
  it("o botão abre o atalho com a obra e o último capítulo adaptado", () => {
    for (const obra of OBRAS)
      for (const p of obra.pontos) {
        const link = linkDoAtalho(obra.nome, p.ultimo);
        expect(lerAtalho(link.slice(1)), link).toEqual({ titulo: obra.nome, cap: p.ultimo });
      }
  });

  it("nome com caractere de HTML sai escapado", () => {
    const html = paginaOndeParei([
      { nome: 'A <b>"x"</b>', pontos: [{ anime: "T1 & T2", ultimo: 1, continuar: 2 }] },
    ]);
    expect(html).not.toContain("<b>");
    expect(html).toContain("T1 &amp; T2");
  });
});
