import { describe, it, expect } from "vitest";
import { PAPEL, SOBRE_ACENTO, TINTA, acentoDoCartao } from "./cartaoRetrospectiva";
import { TAMANHOS, caberTrecho, desenharCitacao, quebrarLinhas } from "./cartaoCitacao";

// ---------- O cartão de citação ----------
// Mesmo método do `cartaoRetrospectiva.test.js`: um contexto que só
// anota. Vinte pixels por caractere, em qualquer fonte, dá à quebra de
// linha um limite de verdade.
function ctxFalso() {
  const chamadas = [];
  const ctx = {
    fillStyle: "",
    strokeStyle: "",
    font: "",
    beginPath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    quadraticCurveTo: () => {},
    closePath: () => {},
    fill: () => chamadas.push({ o: "fill", cor: ctx.fillStyle }),
    stroke: () => {},
    fillRect: (x, y, w, h) => chamadas.push({ o: "fillRect", cor: ctx.fillStyle, w, h }),
    drawImage: (img) => chamadas.push({ o: "drawImage", img }),
    fillText: (t, x, y) =>
      chamadas.push({ o: "fillText", texto: String(t), cor: ctx.fillStyle, font: ctx.font, y }),
    measureText: (t) => ({ width: String(t).length * 20 }),
  };
  return { ctx, chamadas };
}
const textos = (c) => c.filter((x) => x.o === "fillText");

describe("quebrar o trecho em linhas", () => {
  it("cabe palavra por palavra, sem passar da largura", () => {
    const { ctx } = ctxFalso();
    expect(quebrarLinhas(ctx, "um dois tres quatro", 200)).toEqual(["um dois", "tres", "quatro"]);
  });

  it("respeita a quebra digitada e tira linhas vazias das pontas", () => {
    const { ctx } = ctxFalso();
    expect(quebrarLinhas(ctx, "\nsim\n\nnão\n\n", 400)).toEqual(["sim", "", "não"]);
  });

  it("parte por letra a palavra maior que a linha", () => {
    const { ctx } = ctxFalso();
    const linhas = quebrarLinhas(ctx, "ah AAAAAAAAAAAAAAA", 100);
    expect(linhas.every((l) => l.length * 20 <= 100)).toBe(true);
    expect(linhas.join("")).toBe("ahAAAAAAAAAAAAAAA");
  });
});

describe("o tamanho da letra", () => {
  it("trecho curto sai na maior letra", () => {
    const { ctx } = ctxFalso();
    expect(caberTrecho(ctx, "Curto.", 800, 600).tamanho).toBe(TAMANHOS[0]);
  });

  it("trecho longo desce a letra até caber", () => {
    const { ctx } = ctxFalso();
    const { tamanho, linhas } = caberTrecho(ctx, "palavra ".repeat(60), 800, 600);
    expect(tamanho).toBeLessThan(TAMANHOS[0]);
    expect(linhas.length * tamanho * 1.32).toBeLessThanOrEqual(600);
  });

  it("quando nem a menor cabe, corta com reticências em vez de vazar", () => {
    const { ctx } = ctxFalso();
    const { linhas } = caberTrecho(ctx, "palavra ".repeat(400), 800, 300);
    expect(linhas.length).toBe(Math.floor(300 / (TAMANHOS.at(-1) * 1.32)));
    expect(linhas.at(-1).endsWith("…")).toBe(true);
  });
});

describe("o cartão", () => {
  const base = { trecho: "Eu sou o que sou.", obra: "Berserk", referencia: "Capítulo 112" };

  it("escreve o trecho sobre a cor da pessoa, e a obra e a referência na tinta", () => {
    const { ctx, chamadas } = ctxFalso();
    desenharCitacao(ctx, { ...base, nome: "Ana", corId: null });
    expect(chamadas[0]).toMatchObject({ o: "fillRect", cor: PAPEL });
    expect(chamadas.some((c) => c.o === "fill" && c.cor === acentoDoCartao(null))).toBe(true);
    const t = textos(chamadas);
    expect(t.find((x) => x.texto === "Eu sou o que sou.").cor).toBe(SOBRE_ACENTO);
    expect(t.find((x) => x.texto === "Berserk").cor).toBe(TINTA);
    expect(t.find((x) => x.texto === "Capítulo 112").cor).toBe(TINTA);
    expect(t.some((x) => x.texto === "NA ESTANTE DE ANA · ESTANTY")).toBe(true);
  });

  it("sem capa não desenha imagem; com capa, desenha", () => {
    const sem = ctxFalso();
    desenharCitacao(sem.ctx, base);
    expect(sem.chamadas.some((c) => c.o === "drawImage")).toBe(false);
    const com = ctxFalso();
    const img = { width: 100, height: 150 };
    desenharCitacao(com.ctx, { ...base, capa: img });
    expect(com.chamadas.find((c) => c.o === "drawImage").img).toBe(img);
  });

  it("sem referência e sem nome, assina só Estanty", () => {
    const { ctx, chamadas } = ctxFalso();
    desenharCitacao(ctx, { trecho: "x", obra: "Y" });
    const t = textos(chamadas).map((x) => x.texto);
    expect(t).toContain("ESTANTY");
    expect(t).not.toContain("");
  });
});
