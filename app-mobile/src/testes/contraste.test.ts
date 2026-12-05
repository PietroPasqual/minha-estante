import { tom } from "@/design/tom";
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

// Uma cor com transparência (o `muted`, a tinta da dica) é a que o olho vê
// depois de misturada ao fundo — e é essa que se mede (Passo 14f, ADR 0053).
function compor(cor: string, fundo: string): [number, number, number] {
  const m = /^rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)$/.exec(cor);
  if (!m) return canais(cor);
  const alfa = Number(m[4]);
  const base = canais(fundo);
  return [m[1], m[2], m[3]].map((v, i) => Math.round(Number(v) * alfa + base[i]! * (1 - alfa))) as [
    number,
    number,
    number,
  ];
}

function luminancia([r, g, b]: [number, number, number]): number {
  return 0.2126 * linearizar(r) + 0.7152 * linearizar(g) + 0.0722 * linearizar(b);
}

export function contraste(frente: string, fundo: string): number {
  const a = luminancia(compor(frente, fundo));
  const b = luminancia(canais(fundo));
  const [alto, baixo] = a > b ? [a, b] : [b, a];
  return (alto + 0.05) / (baixo + 0.05);
}

describe("contraste", () => {
  it("reproduz um par conhecido", () => {
    expect(contraste("#000000", "#FFFFFF")).toBeCloseTo(21, 1);
  });

  it("mistura a transparência ao fundo antes de medir", () => {
    // preto a 50% sobre branco é o cinza #808080 (ou #7F7F7F), 3,9:1
    expect(contraste("rgba(0, 0, 0, 0.5)", "#FFFFFF")).toBeCloseTo(3.95, 1);
    expect(contraste("rgba(0, 0, 0, 1)", "#FFFFFF")).toBeCloseTo(21, 1);
    expect(contraste("rgba(0, 0, 0, 0)", "#FFFFFF")).toBeCloseTo(1, 1);
  });
});

describe.each(NOMES_DE_TEMA)("paleta %s", (tema) => {
  const cor = cores[tema];

  it("o texto principal passa AA sobre o papel e sobre a superfície", () => {
    expect(contraste(cor.ink, cor.paper)).toBeGreaterThanOrEqual(MINIMO_AA);
    expect(contraste(cor.ink, cor.surface)).toBeGreaterThanOrEqual(MINIMO_AA);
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

  // ---------- os pares que faltavam (Passo 14f, ADR 0053) ----------
  // O texto secundário é o segundo mais usado do app, e é transparente: o
  // que o olho vê depende do fundo. Ele é medido em todos os fundos em que
  // aparece — inclusive o do botão desligado, que a WCAG dispensa, mas que
  // o app quer legível.
  it("o texto secundário passa AA em todos os fundos onde aparece", () => {
    const fundos = ["paper", "surface", "surface2", "coverBg", "disabledBg", "tipBg"] as const;
    const reprovados = fundos
      .map((fundo) => ({ fundo, razao: contraste(cor.muted, cor[fundo]) }))
      .filter(({ razao }) => razao < MINIMO_AA)
      .map(({ fundo, razao }) => `${fundo}: ${razao.toFixed(2)}`);
    expect(reprovados).toEqual([]);
  });

  it("a tinta da dica passa AA no fundo da dica", () => {
    expect(contraste(cor.tipInk, cor.tipBg)).toBeGreaterThanOrEqual(MINIMO_AA);
  });

  // No escuro a superfície do cartão é MAIS CLARA que o papel: uma cor que
  // passa sobre o papel pode não passar sobre o cartão.
  it("os status, o erro e o sucesso passam AA como texto sobre o cartão", () => {
    const tintas = ["red", "blue", "green", "purple", "bronze", "social"] as const;
    const reprovados = tintas
      .map((tinta) => ({ tinta, razao: contraste(cor[tinta], cor.surface) }))
      .filter(({ razao }) => razao < MINIMO_AA)
      .map(({ tinta, razao }) => `${tinta}: ${razao.toFixed(2)}`);
    expect(reprovados).toEqual([]);
  });

  it("o texto principal passa AA nos fundos de capa, de botão desligado e de conquista", () => {
    for (const fundo of ["coverBg", "disabledBg", "achvBg", "badgeSharedBg", "tipBg"] as const) {
      expect(contraste(cor.ink, cor[fundo])).toBeGreaterThanOrEqual(MINIMO_AA);
    }
  });

  // O vermelho sobre `surface2` reprova como texto no claro (4,21) e só
  // aparece como preenchimento — a barra da meta e o gráfico —, onde o
  // mínimo é 3:1. Se um dia virar texto, este caso lembra.
  it("o vermelho sobre surface2 só serve de preenchimento no claro", () => {
    if (tema === "claro") expect(contraste(cor.red, cor.surface2)).toBeLessThan(MINIMO_AA);
    expect(contraste(cor.red, cor.surface2)).toBeGreaterThanOrEqual(3);
  });

  // ---------- os tons do Steely (ADR 0062) ----------
  // O Steely pinta o fundo do aviso, do selo, da aba aberta e do quadro do
  // ícone com a própria cor bem rala (o `tom`). O que vai em cima precisa
  // passar sobre a MISTURA, e não sobre o papel.
  const misturado = (tinta: string, alfa: number, fundo: string) =>
    `#${compor(tom(tinta, alfa), fundo)
      .map((v) => v.toString(16).padStart(2, "0"))
      .join("")}`;
  const DE_STATUS = ["red", "blue", "green", "purple", "bronze", "social"] as const;

  // A borda do campo de texto é o único limite que mostra onde digitar:
  // componente de interface, 3:1 (WCAG 1.4.11). A `linha` dos cartões é
  // divisória, e não precisa disso.
  it("a borda do campo passa 3:1 sobre o papel e sobre o cartão", () => {
    expect(contraste(cor.contorno, cor.paper)).toBeGreaterThanOrEqual(3);
    expect(contraste(cor.contorno, cor.surface)).toBeGreaterThanOrEqual(3);
  });

  // O interruptor (`Interruptor`): o trilho é o limite do controle sobre o
  // fundo, e a bolinha é o que diz a posição. Os dois são componente de
  // interface, 3:1, nos dois estados — com o trilho na `surface2` e a
  // bolinha no papel, desligado ficava em 1,1:1 e não aparecia.
  it("o interruptor aparece desligado e ligado, sobre o papel e o cartão", () => {
    const reprovados = [
      { estado: "desligado", trilho: cor.contorno, bolinha: cor.ink },
      { estado: "ligado", trilho: cor.red, bolinha: cor.sobreRed },
    ].flatMap(({ estado, trilho, bolinha }) =>
      [
        ...(["paper", "surface"] as const).map((base) => ({
          par: `trilho ${estado} sobre ${base}`,
          razao: contraste(trilho, cor[base]),
        })),
        { par: `bolinha ${estado} sobre o trilho`, razao: contraste(bolinha, trilho) },
      ]
        .filter(({ razao }) => razao < 3)
        .map(({ par, razao }) => `${par}: ${razao.toFixed(2)}`)
    );
    expect(reprovados).toEqual([]);
  });

  it("a tinta passa AA sobre o tom de cada selo, aviso e escolha", () => {
    const reprovados = [...DE_STATUS, "gold" as const].flatMap((tinta) =>
      (["paper", "surface"] as const)
        .map((base) => ({
          tinta,
          base,
          razao: contraste(cor.ink, misturado(cor[tinta], 0.14, cor[base])),
        }))
        .filter(({ razao }) => razao < MINIMO_AA)
        .map(({ base, razao }) => `${tinta} sobre ${base}: ${razao.toFixed(2)}`)
    );
    expect(reprovados).toEqual([]);
  });

  it("o rótulo apagado passa AA sobre o aviso da sessão aberta", () => {
    expect(contraste(cor.muted, misturado(cor.red, 0.08, cor.surface))).toBeGreaterThanOrEqual(
      MINIMO_AA
    );
  });

  // O ícone é desenho: 3:1 sobre o tom por trás dele — a pílula da aba
  // aberta, o quadro das linhas de menu.
  it("o ícone passa 3:1 sobre o próprio tom", () => {
    const reprovados = [...DE_STATUS, "badgeRatingInk" as const]
      .map((tinta) => ({
        tinta,
        razao: contraste(cor[tinta], misturado(cor[tinta], 0.16, cor.surface)),
      }))
      .filter(({ razao }) => razao < 3)
      .map(({ tinta, razao }) => `${tinta}: ${razao.toFixed(2)}`);
    expect(reprovados).toEqual([]);
    expect(contraste(cor.red, misturado(cor.red, 0.14, cor.paper))).toBeGreaterThanOrEqual(3);
  });

  // Por que o selo é a tinta com um ponto de cor, e o quadro dourado usa a
  // tinta da nota: no claro, a cor cheia sobre o próprio tom não passa.
  it("no claro, o status como texto sobre o próprio tom reprova, e o dourado nem como ícone", () => {
    if (tema !== "claro") return;
    expect(contraste(cor.red, misturado(cor.red, 0.14, cor.paper))).toBeLessThan(MINIMO_AA);
    expect(contraste(cor.green, misturado(cor.green, 0.14, cor.paper))).toBeLessThan(MINIMO_AA);
    expect(contraste(cor.gold, misturado(cor.gold, 0.16, cor.surface))).toBeLessThan(3);
  });

  it("nenhuma cor de status está na lista de somente preenchimento", () => {
    for (const { cor: nome } of Object.values(status)) {
      expect(SOMENTE_PREENCHIMENTO).not.toContain(nome);
    }
  });
});
