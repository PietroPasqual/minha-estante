import { NOMES_DE_TEMA, SOMENTE_PREENCHIMENTO, cores, status } from "@/design/tokens";

const MINIMO_AA = 4.5;

function canais(hex: string): [number, number, number] {
  const limpo = hex.replace("#", "");
  const cheio =
    limpo.length === 3
      ? limpo
          .split("")
          .map((c) => c + c)
          .join("")
      : limpo;
  return [0, 2, 4].map((i) => parseInt(cheio.slice(i, i + 2), 16)) as [number, number, number];
}

function linearizar(valor: number): number {
  const c = valor / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function luminancia(hex: string): number {
  const [r, g, b] = canais(hex);
  return 0.2126 * linearizar(r) + 0.7152 * linearizar(g) + 0.0722 * linearizar(b);
}

export function contraste(frente: string, fundo: string): number {
  const a = luminancia(frente);
  const b = luminancia(fundo);
  const [alto, baixo] = a > b ? [a, b] : [b, a];
  return (alto + 0.05) / (baixo + 0.05);
}

describe("contraste", () => {
  it("reproduz um par conhecido", () => {
    expect(contraste("#000000", "#FFFFFF")).toBeCloseTo(21, 1);
  });
});

describe.each(NOMES_DE_TEMA)("paleta %s", (tema) => {
  const cor = cores[tema];

  it("o texto principal passa AA sobre o papel e sobre a superfície", () => {
    expect(contraste(cor.ink, cor.paper)).toBeGreaterThanOrEqual(MINIMO_AA);
    expect(contraste(cor.ink, cor.surface)).toBeGreaterThanOrEqual(MINIMO_AA);
  });

  it("o masthead passa AA", () => {
    expect(contraste(cor.mastInk, cor.mastBg)).toBeGreaterThanOrEqual(MINIMO_AA);
  });

  it("o rótulo sobre vermelho é o paper, e passa AA — a regra do ADR 0001", () => {
    expect(cor.sobreRed).toBe(cor.paper);
    expect(contraste(cor.sobreRed, cor.red)).toBeGreaterThanOrEqual(MINIMO_AA);
  });

  it("cada cor de status passa AA como texto sobre o papel", () => {
    for (const { cor: nome, rotulo } of Object.values(status)) {
      const razao = contraste(cor[nome], cor.paper);
      expect(`${rotulo}: ${razao.toFixed(2)}`).toBe(
        `${rotulo}: ${Math.max(razao, MINIMO_AA).toFixed(2)}`
      );
    }
  });

  it("os selos passam AA no próprio fundo", () => {
    expect(contraste(cor.badgeRatingInk, cor.badgeRatingBg)).toBeGreaterThanOrEqual(MINIMO_AA);
    expect(contraste(cor.badgePausedInk, cor.badgePausedBg)).toBeGreaterThanOrEqual(MINIMO_AA);
  });

  it("o dourado continua reprovando — por isso ele é só preenchimento", () => {
    expect(SOMENTE_PREENCHIMENTO).toContain("gold");
    if (tema === "claro") {
      expect(contraste(cor.gold, cor.paper)).toBeLessThan(MINIMO_AA);
    }
  });

  it("nenhuma cor de status está na lista de somente preenchimento", () => {
    for (const { cor: nome } of Object.values(status)) {
      expect(SOMENTE_PREENCHIMENTO).not.toContain(nome);
    }
  });
});
