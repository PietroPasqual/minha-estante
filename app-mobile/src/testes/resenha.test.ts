import { LIMITE_RESENHA, recusaDaResenha, resenhaValida } from "@/nucleo/resenha";
import vetores from "@/nucleo/vetores/resenha.json";

import { faixaDe, restricoesDoSql } from "./sql-do-repo";

// ---------- a resenha contra a web e contra o banco (ADR 0029) ----------
describe("a resenha", () => {
  it("o teto é o da web e o da constraint obras_resenha_tamanho", () => {
    expect(LIMITE_RESENHA).toBe(vetores.LIMITE_RESENHA);
    const restricao = restricoesDoSql().obras_resenha_tamanho ?? "";
    expect(restricao).toMatch(new RegExp(`length\\(resenha\\) <= ${LIMITE_RESENHA}\\b`));
    // não é faixa de número: o `faixaDe` não acha o mínimo, e isso é o certo
    expect(faixaDe(restricao)).toBeNull();
  });

  it.each(vetores.casos.map((c, i) => [i, c] as const))("caso %i responde como a web", (_i, c) => {
    expect(resenhaValida(c.entrada)).toBe(c.valida);
  });

  it("a recusa diz o motivo — vazio, comprido ou palavrão — e o texto bom passa", () => {
    expect(recusaDaResenha("   ")).toMatch(/Escreva/);
    expect(recusaDaResenha("x".repeat(LIMITE_RESENHA + 1))).toMatch(/2000 caracteres/);
    expect(recusaDaResenha("que merda de final")).toBe('Revise o texto: "m***a" não é permitido.');
    expect(recusaDaResenha("Uma obra linda.")).toBeNull();
  });
});
