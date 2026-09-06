import { describe, it, expect, vi } from "vitest";
import { corpoQueCabe, cortar, desenharQuadro, janelinhaDisponivel } from "./janelinha";

// A janelinha é PiP de verdade, e PiP não existe no jsdom — abrir uma
// aqui só provaria que o jsdom não tem a API. O que dá para guardar sem
// navegador é o que o teste de navegador não veria de graça: o desenho
// (o que ela mostra quando ninguém pode tocar nela) e a guarda de
// suporte. A abertura em si foi medida no Chromium.

// ---------- um canvas de mentira que MEDE ----------
// Ele anota o que foi desenhado e, principalmente, responde ao
// `measureText` levando o corpo da fonte em conta: metade da largura por
// caractere, que é a média de uma fonte de sistema. Sem isso o medidor
// devolveria o mesmo número para 62px e para 30px, e o encolhimento
// passaria no teste sem nunca ter encolhido.
const contextoFalso = () => {
  const textos = [];
  const retangulos = [];
  const ctx = {
    textos,
    retangulos,
    canvas: { width: 480, height: 270 },
    font: "16px",
    fillStyle: "",
    textBaseline: "",
    clearRect: () => {},
    fillRect: (x, y, l, a) => retangulos.push({ x, y, l, a, cor: ctx.fillStyle }),
    fillText: (t, x, y) => textos.push({ t, x, y }),
    measureText: (t) => ({
      width:
        String(t).length *
        ((Number.parseInt(String(ctx.font).match(/(\d+)px/)?.[1], 10) || 16) / 2),
    }),
  };
  return ctx;
};

const estado = (extra = {}) => ({
  nome: "Eleceed",
  unidade: "cap.",
  capitulo: "12",
  total: "416",
  estado: "lendo",
  tempo: "24:31",
  termina: "16:05",
  progresso: 12 / 416,
  ...extra,
});

describe("o desenho da janelinha", () => {
  it("mostra a obra, o capítulo e o total", () => {
    const ctx = contextoFalso();
    desenharQuadro(ctx, estado());
    const tudo = ctx.textos.map((x) => x.t).join(" | ");
    expect(tudo).toContain("Eleceed");
    expect(tudo).toContain("cap. 12 / 416");
  });

  // O motivo está no cabeçalho do módulo: a aba escondida pode ter os
  // temporizadores freados e a contagem congelar. O horário do fim
  // continua verdade num quadro parado.
  it("mostra a contagem E o horário em que o timer acaba", () => {
    const ctx = contextoFalso();
    desenharQuadro(ctx, estado());
    const tudo = ctx.textos.map((x) => x.t).join(" | ");
    expect(tudo).toContain("24:31");
    expect(tudo).toContain("termina 16:05");
  });

  it("sem cronômetro, diz que não há", () => {
    const ctx = contextoFalso();
    desenharQuadro(ctx, estado({ tempo: null, termina: null }));
    expect(ctx.textos.map((x) => x.t).join(" | ")).toContain("sem cronômetro");
  });

  // A janelinha não tem botão — é vídeo. Então ela precisa DIZER qual é
  // o gesto que existe.
  it("diz que tocar volta para o app", () => {
    const ctx = contextoFalso();
    desenharQuadro(ctx, estado());
    expect(ctx.textos.map((x) => x.t).join(" | ")).toContain("toque para voltar");
  });

  it("sem total conhecido, não desenha a barra de progresso", () => {
    const comBarra = contextoFalso();
    desenharQuadro(comBarra, estado());
    const semBarra = contextoFalso();
    desenharQuadro(semBarra, estado({ total: null, progresso: null }));
    expect(semBarra.retangulos.length).toBe(comBarra.retangulos.length - 1);
  });

  it("nome comprido é cortado, e não invade o resto do quadro", () => {
    const ctx = contextoFalso();
    const nome = "Uma Obra Com Um Nome Absurdamente Longo Que Não Cabe De Jeito Nenhum";
    desenharQuadro(ctx, estado({ nome }));
    const escrito = ctx.textos[0].t;
    expect(escrito.endsWith("…")).toBe(true);
    expect(escrito.length).toBeLessThan(nome.length);
  });
});

// ---------- o número encolhe, e não é cortado ----------
// Medido no Chromium com a janelinha aberta: "cap. 374 / 700" a 62px
// saía "cap. 374 /…" — o corte escondia o total, que é metade do que a
// linha diz. Num nome de obra o começo já identifica; num número, não.
describe("o corpo do capítulo", () => {
  it("encolhe até caber", () => {
    const ctx = contextoFalso();
    expect(corpoQueCabe(ctx, "cap. 12", 416)).toBe(62);
    expect(corpoQueCabe(ctx, "cap. 374 / 700", 416)).toBeLessThan(62);
  });

  it("tem piso: abaixo dele, a reticência é menos pior", () => {
    const ctx = contextoFalso();
    expect(corpoQueCabe(ctx, "x".repeat(200), 416)).toBe(30);
  });

  it("o capítulo inteiro é desenhado, com total e tudo", () => {
    const ctx = contextoFalso();
    desenharQuadro(ctx, estado({ capitulo: "374", total: "700" }));
    expect(ctx.textos.map((x) => x.t)).toContain("cap. 374 / 700");
  });
});

describe("cortar", () => {
  it("devolve o texto inteiro quando ele cabe", () => {
    const ctx = contextoFalso();
    expect(cortar(ctx, "curto", 1000)).toBe("curto");
  });

  it("nunca devolve vazio, nem no limite mais apertado", () => {
    const ctx = contextoFalso();
    expect(cortar(ctx, "Eleceed", 1).length).toBeGreaterThan(0);
  });
});

// A guarda que faz o botão não existir onde a janelinha não existe: sem
// ela, o toque terminaria num erro do navegador.
describe("suporte", () => {
  it("é falso onde o navegador não tem PiP", () => {
    // jsdom não tem `pictureInPictureEnabled` nem `captureStream`
    expect(janelinhaDisponivel()).toBe(false);
  });

  it("é verdadeiro quando as duas peças existem", () => {
    const antes = Object.getOwnPropertyDescriptor(document, "pictureInPictureEnabled");
    Object.defineProperty(document, "pictureInPictureEnabled", {
      value: true,
      configurable: true,
    });
    HTMLCanvasElement.prototype.captureStream = vi.fn();
    expect(janelinhaDisponivel()).toBe(true);
    delete HTMLCanvasElement.prototype.captureStream;
    if (antes) Object.defineProperty(document, "pictureInPictureEnabled", antes);
    else delete document.pictureInPictureEnabled;
  });
});
