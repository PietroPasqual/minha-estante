import { describe, it, expect, vi } from "vitest";
import { DICAS, GUIA, DICAS_AVULSAS } from "./guia";
import { CONTEXTO_DAS_DICAS, contextoDa, dicasQueValem } from "./dicasNoContexto";

describe("dicas no contexto", () => {
  // A chave é o nome do verbete: um verbete renomeado (ou sem dica) não
  // pode levar o contexto da dica embora em silêncio.
  it.each(Object.keys(CONTEXTO_DAS_DICAS))("“%s” é um verbete com dica", (nome) => {
    expect(GUIA.find((g) => g.nome === nome)?.dica).toBeTruthy();
  });

  it("a dica e o botão do Guia levam ao mesmo lugar", () => {
    const irParaSocial = vi.fn();
    contextoDa(DICAS.find((d) => d.includes("Na aba Trilha"))).acao.fazer({ irParaSocial });
    expect(irParaSocial).toHaveBeenCalledWith("trilha");
  });

  it("avulsas não têm verbete nem contexto", () => {
    for (const d of DICAS_AVULSAS) expect(contextoDa(d)).toBe(null);
  });

  // A lista que a faixa sorteia é a do Guia mais as avulsas — nenhuma
  // repetida, nenhuma vazia.
  it("cada dica aparece uma vez", () => {
    expect(new Set(DICAS).size).toBe(DICAS.length);
    expect(DICAS.every((d) => d.trim().length > 0)).toBe(true);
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
