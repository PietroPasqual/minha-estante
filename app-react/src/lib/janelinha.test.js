import { describe, it, expect, vi } from "vitest";
import {
  ALTURA,
  abrirJanelinha,
  corpoQueCabe,
  cortar,
  desenharQuadro,
  fecharJanelinha,
  janelinhaDisponivel,
} from "./janelinha";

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
    canvas: { width: 480, height: ALTURA },
    font: "16px",
    fillStyle: "",
    textBaseline: "",
    textAlign: "",
    clearRect: () => {},
    fillRect: (x, y, l, a) => retangulos.push({ x, y, l, a, cor: ctx.fillStyle }),
    fillText: (t, x, y) => textos.push({ t, x, y }),
    // A marca e os selos são desenhados com caminho arredondado; o falso
    // anota o retângulo do mesmo jeito, para o teste enxergá-los.
    beginPath: () => {},
    fill: () => {},
    roundRect: (x, y, l, a) => retangulos.push({ x, y, l, a, cor: ctx.fillStyle, redondo: true }),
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

  // O rodapé tem sempre o trilho; o preenchimento vermelho só existe
  // quando há total. Contar retângulos não serve mais (a textura de
  // pontinhos desenha centenas), então o teste olha a LINHA de baixo.
  const noRodape = (ctx) => ctx.retangulos.filter((r) => r.y === ALTURA - 7);

  it("sem total conhecido, não desenha a barra de progresso", () => {
    const comBarra = contextoFalso();
    desenharQuadro(comBarra, estado());
    expect(noRodape(comBarra)).toHaveLength(2); // trilho + progresso

    const semBarra = contextoFalso();
    desenharQuadro(semBarra, estado({ total: null, progresso: null }));
    expect(noRodape(semBarra)).toHaveLength(1); // só o trilho
  });

  it("a barra mede o quanto já foi lido", () => {
    const ctx = contextoFalso();
    desenharQuadro(ctx, estado({ progresso: 0.5 }));
    const [, progresso] = noRodape(ctx);
    expect(progresso.l).toBe(480 / 2);
  });

  // ---------- ela precisa parecer coisa do Estanty ----------
  // "Tá meio feio fora do aplicativo", o dono ao ver a janelinha na tela
  // inicial do telefone. Ela é a única parte do app que aparece sozinha,
  // sem nada em volta dizendo de onde veio.
  it("leva a marca e o nome do app", () => {
    const ctx = contextoFalso();
    desenharQuadro(ctx, estado());
    expect(ctx.textos.map((x) => x.t)).toContain("ESTANTY");
    // a pilha de três livros: três barras arredondadas no alto
    const barras = ctx.retangulos.filter((r) => r.redondo && r.y < 100 && r.a < 12);
    expect(barras).toHaveLength(3);
    expect(barras[1].l, "a do meio é a curta, como no ícone").toBeLessThan(barras[0].l);
  });

  // ---------- e a cor do selo é a MESMA do app ----------
  // Apontado pelo review do Codex no PR: "pausado" caía no creme, porque
  // o ternário só tratava "lendo" e "intervalo". O app pinta os três
  // (`.sessao-estado.pausado` é roxo), e a janelinha dizia uma cor
  // enquanto a tela dizia outra para o mesmo estado.
  const seloDe = (ctx) => ctx.retangulos.find((r) => r.redondo && r.a === 26);

  it("o estado aparece como selo, com a cor que o app usa", () => {
    const lendo = contextoFalso();
    desenharQuadro(lendo, estado());
    expect(lendo.textos.map((x) => x.t)).toContain("LENDO");
    expect(seloDe(lendo).cor, "vermelho, como o `.sessao-estado`").toBe("#E23B2E");

    const pausado = contextoFalso();
    desenharQuadro(pausado, estado({ estado: "pausado" }));
    expect(pausado.textos.map((x) => x.t)).toContain("PAUSADO");
    expect(seloDe(pausado).cor, "roxo, como o `.sessao-estado.pausado`").toBe("#A77BEA");

    const intervalo = contextoFalso();
    desenharQuadro(intervalo, estado({ estado: "intervalo" }));
    expect(intervalo.textos.map((x) => x.t)).toContain("PAUSA");
    expect(intervalo.retangulos.find((r) => r.redondo && r.a === 26).cor).toBe("#6C93E8");
  });

  it("nome comprido é cortado, e não invade o resto do quadro", () => {
    const ctx = contextoFalso();
    const nome = "Uma Obra Com Um Nome Absurdamente Longo Que Não Cabe De Jeito Nenhum";
    desenharQuadro(ctx, estado({ nome }));
    const escrito = ctx.textos.find((x) => x.t.startsWith("Uma Obra"));
    expect(escrito, "o nome sumiu do quadro").toBeTruthy();
    expect(escrito.t.endsWith("…")).toBe(true);
    expect(escrito.t.length).toBeLessThan(nome.length);
  });
});

// ---------- o número encolhe, e não é cortado ----------
// Medido no Chromium com a janelinha aberta: "cap. 374 / 700" a 62px
// saía "cap. 374 /…" — o corte escondia o total, que é metade do que a
// linha diz. Num nome de obra o começo já identifica; num número, não.
describe("o corpo do capítulo", () => {
  it("encolhe até caber", () => {
    const ctx = contextoFalso();
    expect(corpoQueCabe(ctx, "cap. 12", 420)).toBe(66);
    expect(corpoQueCabe(ctx, "cap. 374 / 700", 420)).toBeLessThan(66);
  });

  it("tem piso: abaixo dele, a reticência é menos pior", () => {
    const ctx = contextoFalso();
    expect(corpoQueCabe(ctx, "x".repeat(200), 420)).toBe(30);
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

// ---------- o relógio da sessão e a meta, quando não há cronômetro ----------
// A janelinha dizia "sem cronômetro" e mais nada: a sessão parecia parada
// justamente na tela que fica à vista enquanto se lê em outro app.
describe("sem cronômetro, a janelinha mostra a sessão", () => {
  const textos = (extra) => {
    const ctx = contextoFalso();
    desenharQuadro(ctx, estado({ tempo: null, termina: null, ...extra }));
    return ctx.textos.map((x) => x.t);
  };

  it("com obra, a linha do tempo é o relógio da sessão", () => {
    expect(textos({ relogio: "18:42" })).toContain("18:42 de sessão");
  });

  it("sem obra, o relógio é o número grande, e a linha diz o que ele é", () => {
    const t = textos({ capitulo: null, unidade: null, total: null, relogio: "05:00" });
    expect(t).toContain("05:00");
    expect(t).toContain("de sessão");
  });

  it("a contagem do cronômetro, quando há, continua mandando na linha", () => {
    const ctx = contextoFalso();
    desenharQuadro(ctx, estado({ relogio: "18:42" }));
    const tudo = ctx.textos.map((x) => x.t).join(" | ");
    expect(tudo).toContain("24:31");
    expect(tudo).not.toContain("de sessão");
  });

  it("a meta rápida vem no fim da linha", () => {
    expect(textos({ relogio: "18:42", meta: "meta 2/5" }).join(" | ")).toContain("meta 2/5");
  });
});

// ---------- o "+1" pelo botão de "próxima" da janelinha ----------
// A janelinha é vídeo, e vídeo não tem HTML; o que o navegador desenha
// nela são os botões da Media Session. Aqui o PiP inteiro é de mentira:
// o que se confere é o registro e a retirada do "próxima".
describe("o +1 da janelinha", () => {
  it("registra o 'próxima' enquanto ela está aberta, e o tira ao fechar", async () => {
    const handlers = new Map();
    const setActionHandler = vi.fn((acao, fn) => handlers.set(acao, fn));
    const antes = {
      pip: Object.getOwnPropertyDescriptor(document, "pictureInPictureEnabled"),
      midia: Object.getOwnPropertyDescriptor(navigator, "mediaSession"),
      contexto: HTMLCanvasElement.prototype.getContext,
      play: HTMLMediaElement.prototype.play,
    };
    Object.defineProperty(document, "pictureInPictureEnabled", { value: true, configurable: true });
    Object.defineProperty(navigator, "mediaSession", {
      value: { setActionHandler },
      configurable: true,
    });
    HTMLCanvasElement.prototype.captureStream = vi.fn(() => ({ getTracks: () => [] }));
    HTMLCanvasElement.prototype.getContext = () => contextoFalso();
    HTMLMediaElement.prototype.play = vi.fn(async () => {});
    HTMLVideoElement.prototype.requestPictureInPicture = vi.fn(async () => ({}));
    try {
      const maisUm = vi.fn();
      expect(await abrirJanelinha(() => estado(), { maisUm })).toBe(true);
      expect(setActionHandler).toHaveBeenCalledWith("nexttrack", expect.any(Function));
      handlers.get("nexttrack")();
      expect(maisUm).toHaveBeenCalledTimes(1);
      fecharJanelinha();
      expect(setActionHandler).toHaveBeenLastCalledWith("nexttrack", null);
    } finally {
      fecharJanelinha();
      delete HTMLCanvasElement.prototype.captureStream;
      delete HTMLVideoElement.prototype.requestPictureInPicture;
      HTMLCanvasElement.prototype.getContext = antes.contexto;
      HTMLMediaElement.prototype.play = antes.play;
      if (antes.pip) Object.defineProperty(document, "pictureInPictureEnabled", antes.pip);
      else delete document.pictureInPictureEnabled;
      if (antes.midia) Object.defineProperty(navigator, "mediaSession", antes.midia);
      else delete navigator.mediaSession;
    }
  });

  it("navegador sem Media Session abre a janelinha do mesmo jeito", async () => {
    const antes = {
      pip: Object.getOwnPropertyDescriptor(document, "pictureInPictureEnabled"),
      contexto: HTMLCanvasElement.prototype.getContext,
      play: HTMLMediaElement.prototype.play,
    };
    Object.defineProperty(document, "pictureInPictureEnabled", { value: true, configurable: true });
    HTMLCanvasElement.prototype.captureStream = vi.fn(() => ({ getTracks: () => [] }));
    HTMLCanvasElement.prototype.getContext = () => contextoFalso();
    HTMLMediaElement.prototype.play = vi.fn(async () => {});
    HTMLVideoElement.prototype.requestPictureInPicture = vi.fn(async () => ({}));
    try {
      expect(navigator.mediaSession).toBeUndefined();
      expect(await abrirJanelinha(() => estado(), { maisUm: vi.fn() })).toBe(true);
    } finally {
      fecharJanelinha();
      delete HTMLCanvasElement.prototype.captureStream;
      delete HTMLVideoElement.prototype.requestPictureInPicture;
      HTMLCanvasElement.prototype.getContext = antes.contexto;
      HTMLMediaElement.prototype.play = antes.play;
      if (antes.pip) Object.defineProperty(document, "pictureInPictureEnabled", antes.pip);
      else delete document.pictureInPictureEnabled;
    }
  });
});
