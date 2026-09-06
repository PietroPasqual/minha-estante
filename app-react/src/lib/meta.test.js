import { describe, it, expect, beforeEach } from "vitest";
import { lerMeta, definirAlvo, registrarLeitura, semanaAtual, ajustarLeitura } from "./meta";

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

// ---------- a devolução, por obra ----------
// "Quando eu coloco e tiro, o contador semanal contabiliza." A regra e o
// porquê de ela não olhar para o tempo estão no cabeçalho do
// `ajustarLeitura`, no meta.js.
describe("a meta devolve o que cada obra colocou", () => {
  beforeEach(() => localStorage.clear());

  it("colocar e tirar fecha em zero", () => {
    ajustarLeitura("o1", +1);
    expect(lerMeta().lidos).toBe(1);
    expect(ajustarLeitura("o1", -1).lidos).toBe(0);
  });

  it("devolve no máximo o que aquela obra pôs", () => {
    ajustarLeitura("o1", +3);
    ajustarLeitura("o1", -10);
    expect(lerMeta().lidos).toBe(0);
    // e o crédito dela não fica negativo: subir de novo conta do zero
    ajustarLeitura("o1", +2);
    expect(lerMeta().lidos).toBe(2);
  });

  it("uma obra não desconta o que a outra contou", () => {
    ajustarLeitura("o1", +5);
    ajustarLeitura("o2", -5);
    expect(lerMeta().lidos, "a o2 nunca contou nesta semana").toBe(5);
  });

  it("o registro por obra zera junto com a semana", () => {
    // A semana virou com 4 lidos e 4 creditados à o1. O progresso zera
    // pelo `lerMeta`; o crédito tem de zerar junto — senão um − de hoje
    // desceria de um avanço que já nem está mais na barra.
    localStorage.setItem("meta:progresso", JSON.stringify({ semana: "2000-01-03", lidos: 4 }));
    localStorage.setItem(
      "meta:credito",
      JSON.stringify({ semana: "2000-01-03", porObra: { o1: 4 } })
    );
    expect(lerMeta().lidos).toBe(0);
    expect(ajustarLeitura("o1", -4).lidos, "o crédito da semana passada devolveu").toBe(0);
    expect(ajustarLeitura("o1", +1).lidos).toBe(1);
  });

  it("delta zero não escreve nada", () => {
    ajustarLeitura("o1", +2);
    expect(ajustarLeitura("o1", 0).lidos).toBe(2);
  });
});
