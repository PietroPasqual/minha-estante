import { describe, it, expect, beforeEach } from "vitest";
import { lerMeta, definirAlvo, registrarLeitura, semanaAtual } from "./meta";

describe("meta semanal", () => {
  beforeEach(() => localStorage.clear());

  it("começa com alvo padrão e zero lidos", () => {
    const m = lerMeta();
    expect(m.alvo).toBe(30);
    expect(m.lidos).toBe(0);
  });

  it("registra leituras acumulando", () => {
    registrarLeitura(2);
    registrarLeitura(3);
    expect(lerMeta().lidos).toBe(5);
  });

  it("guarda o alvo definido", () => {
    definirAlvo(50);
    expect(lerMeta().alvo).toBe(50);
  });

  it("zera o progresso quando a semana muda", () => {
    localStorage.setItem("meta:progresso", JSON.stringify({ semana: "2000-01-03", lidos: 99 }));
    expect(lerMeta().lidos).toBe(0);
  });

  it("a semana sempre começa numa segunda-feira", () => {
    expect(new Date(semanaAtual() + "T12:00:00").getDay()).toBe(1);
  });
});
