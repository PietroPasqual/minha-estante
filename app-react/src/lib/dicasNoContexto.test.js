import { describe, it, expect, vi } from "vitest";
import { DICAS } from "./guia";
import { CONTEXTO_DAS_DICAS, contextoDa, dicasQueValem } from "./dicasNoContexto";

describe("dicas no contexto", () => {
  // A chave é um trecho do texto: se uma dica for reescrita, o contexto
  // dela não pode sumir em silêncio.
  it.each(CONTEXTO_DAS_DICAS.map((c) => c.trecho))("“%s” ainda casa com uma dica", (trecho) => {
    expect(DICAS.filter((d) => d.includes(trecho))).toHaveLength(1);
  });

  it("não sugere a Grade para quem já está nela, nem o Sortear com a Fila vazia", () => {
    const valem = dicasQueValem(DICAS, { viewMode: "grade", ordem: "recent", obras: [] });
    expect(valem.some((d) => d.includes("prateleira"))).toBe(false);
    expect(valem.some((d) => d.includes("Sortear"))).toBe(false);
    expect(valem.length).toBe(DICAS.length - 2);
  });

  it("a ação da dica faz o que ela promete", () => {
    const setOrdem = vi.fn();
    contextoDa(DICAS.find((d) => d.includes("Atrasados"))).acao.fazer({ setOrdem });
    expect(setOrdem).toHaveBeenCalledWith("behind");
  });
});
