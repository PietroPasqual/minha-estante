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

  // ---------- o selo cheio não pode usar branco ----------
  // No tema claro as cores de status são escuras e o branco passa; no
  // escuro elas são claras e o mesmo branco despenca para perto de 3:1.
  // Um valor fixo no meio da tela não tem como saber disso. O `sobreStatus`
  // acompanha o tema e é medido aqui contra todas as cores de status.
  it("o rótulo do selo cheio passa AA sobre todas as cores de status", () => {
    const reprovados = Object.values(status)
      .map(({ cor: nome, rotulo }) => ({ rotulo, razao: contraste(cor.sobreStatus, cor[nome]) }))
      .filter(({ razao }) => razao < MINIMO_AA)
      .map(({ rotulo, razao }) => `${rotulo}: ${razao.toFixed(2)}`);
    expect(reprovados).toEqual([]);
  });

  it("o branco fixo reprovaria no escuro — a razão de o token existir", () => {
    const brancos = Object.values(status).map(({ cor: nome }) => contraste("#FFFFFF", cor[nome]));
    if (tema === "escuro") {
      expect(brancos.every((r) => r < MINIMO_AA)).toBe(true);
    }
  });

  // ---------- os pares que a Pilha desenha ----------
  // O selo da sequência acesa é texto SOBRE o dourado, que é o uso que o
  // ADR 0002 permite: o dourado reprova como tinta e passa como fundo.
  it("o selo da sequência passa AA nos dois estados", () => {
    expect(contraste(cor.sobreGold, cor.gold)).toBeGreaterThanOrEqual(MINIMO_AA);
    expect(contraste(cor.ink, cor.surface2)).toBeGreaterThanOrEqual(MINIMO_AA);
  });

  it("o número da meta batida passa AA sobre a superfície do cartão", () => {
    expect(contraste(cor.green, cor.surface)).toBeGreaterThanOrEqual(MINIMO_AA);
  });

  // A barra é elemento gráfico, e não texto: o mínimo é 3:1. Ela ainda leva
  // uma borda de 2 pt em `ink`, que desenha o limite de novo.
  it("o preenchimento da barra se distingue do trilho", () => {
    const MINIMO_GRAFICO = 3;
    expect(contraste(cor.red, cor.surface2)).toBeGreaterThanOrEqual(MINIMO_GRAFICO);
    expect(contraste(cor.green, cor.surface2)).toBeGreaterThanOrEqual(MINIMO_GRAFICO);
  });

  it("nenhuma cor de status está na lista de somente preenchimento", () => {
    for (const { cor: nome } of Object.values(status)) {
      expect(SOMENTE_PREENCHIMENTO).not.toContain(nome);
    }
  });
});
