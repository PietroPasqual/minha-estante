import { describe, it, expect } from "vitest";
import { resenhaValida, trechoDaResenha, LIMITE_RESENHA, LIMITE_TRECHO_FEED } from "./resenhas";

describe("resenhaValida", () => {
  it("texto normal é válido", () => {
    expect(resenhaValida("Achei ótimo, recomendo muito.")).toBe(true);
  });

  it("vazio não é válido", () => {
    expect(resenhaValida("")).toBe(false);
    expect(resenhaValida(null)).toBe(false);
    expect(resenhaValida(undefined)).toBe(false);
  });

  it("só espaço não é válido", () => {
    expect(resenhaValida("   ")).toBe(false);
  });

  it("no limite é válido, passou do limite não é", () => {
    expect(resenhaValida("a".repeat(LIMITE_RESENHA))).toBe(true);
    expect(resenhaValida("a".repeat(LIMITE_RESENHA + 1))).toBe(false);
  });
});

describe("trechoDaResenha", () => {
  it("texto curto volta igual, sem reticências", () => {
    expect(trechoDaResenha("Curtinha.")).toBe("Curtinha.");
  });

  it("corta no limite e acrescenta reticências", () => {
    const longo = "a".repeat(300);
    const trecho = trechoDaResenha(longo);
    expect(trecho.length).toBe(LIMITE_TRECHO_FEED + 1); // +1 pela reticência
    expect(trecho.endsWith("…")).toBe(true);
  });

  it("tira espaço nas pontas antes de cortar", () => {
    expect(trechoDaResenha("   oi   ")).toBe("oi");
  });

  it("aceita um limite próprio", () => {
    expect(trechoDaResenha("abcdefghij", 5)).toBe("abcde…");
  });
});
