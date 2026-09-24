import { describe, it, expect, afterEach, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  ALTURA,
  LARGURA,
  LIMITE_DE_ESPERA,
  PAPEL,
  SOMBRA_TEXTO,
  SOBRE_ACENTO,
  TINTA,
  VERMELHO,
  acentoDoCartao,
  carregarImagem,
  desenharCartao,
  paraArquivo,
} from "./cartaoRetrospectiva";
import { corDoPerfil } from "./paletaPerfil";

// ---------- O cartão da retrospectiva ----------
// O jsdom não desenha nada, e por isso `desenharCartao` recebe o
// contexto de fora: aqui entra um contexto de mentira que só ANOTA o que
// foi pedido. Não dá para provar que ficou bonito; dá para provar que o
// texto certo foi escrito na cor certa, que uma capa que não carregou
// vira quadrado de recuo em vez de buraco, e que o canvas continua
// limpo o bastante para virar arquivo.

/** Um `CanvasRenderingContext2D` que só anota. */
function ctxFalso() {
  const chamadas = [];
  const ctx = {
    fillStyle: "",
    strokeStyle: "",
    font: "",
    textAlign: "",
    textBaseline: "",
    beginPath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    quadraticCurveTo: () => {},
    closePath: () => {},
    arc: () => {},
    clip: () => {},
    save: () => chamadas.push({ o: "save" }),
    restore: () => chamadas.push({ o: "restore" }),
    fill: () => chamadas.push({ o: "fill", cor: ctx.fillStyle }),
    stroke: () => chamadas.push({ o: "stroke", cor: ctx.strokeStyle, traco: ctx.lineWidth }),
    fillRect: (x, y, w, h) => chamadas.push({ o: "fillRect", cor: ctx.fillStyle, x, y, w, h }),
    drawImage: (img, x, y, w, h) => chamadas.push({ o: "drawImage", img, x, y, w, h }),
    fillText: (t, x, y) =>
      chamadas.push({ o: "fillText", texto: String(t), cor: ctx.fillStyle, font: ctx.font, x, y }),
    // Vinte pixels por caractere: o bastante para o corte com
    // reticências ter um limite de verdade para bater.
    measureText: (t) => ({ width: String(t).length * 20 }),
  };
  return { ctx, chamadas };
}

const textos = (chamadas) => chamadas.filter((c) => c.o === "fillText").map((c) => c.texto);
const retangulos = (chamadas) => chamadas.filter((c) => c.o === "fillRect");
const pintados = (chamadas) => chamadas.filter((c) => c.o === "fill");
const tracos = (chamadas) => chamadas.filter((c) => c.o === "stroke");

const dadosCheios = (extra = {}) => ({
  ano: 2025,
  vazio: false,
  porTipo: [{ tipo: "manga", label: "Mangá/Manhwa", unidade: "cap.", total: 1274 }],
  finalizadas: [
    { id: "a", name: "Vagabond", cover_url: "https://x/a.jpg" },
    { id: "b", name: "Frieren", cover_url: null },
  ],
  iniciadas: [],
  mesMaisAtivo: { mes: 2, nome: "março", total: 300 },
  maratona: { total: 30, dia: "2025-03-10", obras: [] },
  melhorSequencia: 12,
  notaMedia: { media: 9.5, n: 2 },
  maisFrequente: null,
  conquistasDoAno: [],
  nivel: null,
  diaDaMaratona: "10 de março",
  hoje: "2026-01-02",
  ...extra,
});

afterEach(() => vi.unstubAllGlobals());

// ---------- as cores do canvas são as mesmas do app ----------
// O canvas não lê variável de CSS, então os neutros estão copiados no
// arquivo. Copiado é copiado: se alguém mudar o tema e esquecer daqui, o
// cartão sai com o papel de ontem — e é este teste que avisa.
describe("as cores, conferidas contra o index.css", () => {
  const css = fs.readFileSync(path.join(__dirname, "..", "styles", "index.css"), "utf8");
  /** O PRIMEIRO valor da variável, que é o do tema claro. */
  const doTemaClaro = (nome) => {
    const m = css.match(new RegExp(`--${nome}:\\s*(#[0-9a-fA-F]{3,8})`));
    return m ? m[1].toLowerCase() : null;
  };
  /** "#fff" e "#ffffff" são a mesma cor. */
  const normal = (hex) =>
    hex && hex.length === 4
      ? `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`
      : String(hex).toLowerCase();

  it("o papel e a tinta são os do tema claro", () => {
    expect(normal(PAPEL)).toBe(normal(doTemaClaro("paper")));
    expect(normal(TINTA)).toBe(normal(doTemaClaro("ink")));
  });

  it("o vermelho de recuo é o --red do app", () => {
    expect(normal(VERMELHO)).toBe(normal(doTemaClaro("red")));
  });

  it("o que se escreve em cima da cor é o --sobre-acento", () => {
    expect(normal(SOBRE_ACENTO)).toBe(normal(doTemaClaro("sobre-acento")));
  });
});

describe("acentoDoCartao", () => {
  it("sem cor escolhida, é o vermelho de sempre", () => {
    expect(acentoDoCartao(null)).toBe(VERMELHO);
    expect(acentoDoCartao("uma-cor-que-nao-existe")).toBe(VERMELHO);
  });

  // O tom CLARO, sempre: o cartão é uma imagem de papel bege, e não uma
  // tela que segue o tema de quem está olhando.
  it("com cor escolhida, é o tom claro da paleta", () => {
    expect(acentoDoCartao("jade")).toBe(corDoPerfil("jade").claro);
  });
});

describe("o desenho", () => {
  it("põe o ano, o nome e a marca, e pinta o papel inteiro", () => {
    const { ctx, chamadas } = ctxFalso();
    desenharCartao(ctx, { dados: dadosCheios(), nome: "Ana" });
    const t = textos(chamadas);
    expect(t).toContain("2025");
    expect(t).toContain("RETROSPECTIVA");
    expect(t).toContain("Ana");
    expect(t).toContain("estanty.com.br");
    // o papel é o primeiro retângulo, e cobre tudo
    const papel = retangulos(chamadas)[0];
    expect(papel).toMatchObject({ cor: PAPEL, x: 0, y: 0, w: LARGURA, h: ALTURA });
  });

  it("a faixa do topo sai na cor da pessoa, com texto de contraste em cima", () => {
    const { ctx, chamadas } = ctxFalso();
    desenharCartao(ctx, { dados: dadosCheios(), nome: "Ana", corId: "oceano" });
    // A faixa é uma CAIXA: sombra de tinta, preenchimento no acento e o
    // traço por cima — nessa ordem. Os dois primeiros `fill` do cartão
    // são a sombra dela e ela mesma.
    const [sombra, faixa] = pintados(chamadas);
    expect(sombra.cor).toBe(TINTA);
    expect(faixa.cor).toBe(corDoPerfil("oceano").claro);
    expect(chamadas.find((c) => c.o === "fillText" && c.texto === "Ana").cor).toBe(SOBRE_ACENTO);
  });

  // ---------- a moldura de tinta é a do resto do app ----------
  // Todo bloco da tela é borda de tinta com sombra dura; no cartão são
  // 6px de traço. Sem esta asserção, alguém tira o `borda()` de uma peça
  // e o cartão volta a ser um retângulo colorido solto no papel.
  it("cada peça é fechada com traço de tinta", () => {
    const { ctx, chamadas } = ctxFalso();
    desenharCartao(ctx, { dados: dadosCheios(), nome: "Ana", capas: [null, null] });
    const t = tracos(chamadas);
    // a faixa, o avatar e as duas capas
    expect(t.length).toBe(4);
    for (const traco of t) {
      expect(traco.cor).toBe(TINTA);
      expect(traco.traco).toBe(6);
    }
  });

  // O número grande é escrito DUAS vezes: o acento deslocado atrás e a
  // tinta em cima. É a `text-shadow` do `.perfil-section-title`, e é o
  // que faz o cartão ler como sendo deste app.
  it("o número grande leva a sombra de acento atrás", () => {
    const { ctx, chamadas } = ctxFalso();
    desenharCartao(ctx, { dados: dadosCheios(), nome: "Ana", corId: "jade" });
    const jade = corDoPerfil("jade").claro;
    const duas = chamadas.filter((c) => c.o === "fillText" && c.texto === "1.274");
    expect(duas).toHaveLength(2);
    expect(duas[0].cor).toBe(jade);
    expect(duas[1].cor).toBe(TINTA);
    // e a de trás está deslocada, nos dois eixos
    expect(duas[0].x).toBe(duas[1].x + SOMBRA_TEXTO);
    expect(duas[0].y).toBe(duas[1].y + SOMBRA_TEXTO);
  });

  it("escreve os números que a tela escreveu, com o mesmo separador", () => {
    const { ctx, chamadas } = ctxFalso();
    desenharCartao(ctx, { dados: dadosCheios(), nome: "Ana" });
    const t = textos(chamadas);
    expect(t).toContain("1.274");
    expect(t).toContain("cap. de Mangá/Manhwa");
    expect(t).toContain("num dia só — 10 de março");
    // O número e a legenda são duas escritas: o grande em Anton, a
    // linha de baixo em Archivo.
    expect(t).toContain("12");
    expect(t).toContain("dias seguidos lendo");
    expect(t).toContain("março");
  });

  // Uma obra terminada é "obra terminada", e não "1 obras terminadas".
  it("o singular é singular", () => {
    const { ctx, chamadas } = ctxFalso();
    desenharCartao(ctx, {
      dados: dadosCheios({
        finalizadas: [{ id: "a", name: "Vagabond", cover_url: null }],
        melhorSequencia: 1,
      }),
      nome: "Ana",
    });
    const t = textos(chamadas);
    expect(t).toContain("obra terminada");
    expect(t).toContain("dia seguido lendo");
  });

  it("um nome comprido é cortado com reticências, e não invade a borda", () => {
    const { ctx, chamadas } = ctxFalso();
    desenharCartao(ctx, { dados: dadosCheios(), nome: "A".repeat(200) });
    const nome = chamadas.find((c) => c.o === "fillText" && c.texto.startsWith("AAA"));
    expect(nome.texto.endsWith("…")).toBe(true);
    // 520px de espaço (o avatar ocupa a direita da faixa), 20px por
    // caractere: nunca mais de 26 glifos.
    expect(nome.texto.length).toBeLessThanOrEqual(26);
  });

  // Quadrado de canto redondo, como o `.perfil-avatar` — este app não
  // tem avatar redondo em lugar nenhum.
  it("sem foto, o quadrado do avatar vira a inicial do nome", () => {
    const { ctx, chamadas } = ctxFalso();
    desenharCartao(ctx, { dados: dadosCheios(), nome: "ana" });
    expect(chamadas.some((c) => c.o === "drawImage")).toBe(false);
    expect(textos(chamadas)).toContain("A");
  });

  it("com foto, ela é desenhada dentro do quadrado", () => {
    const { ctx, chamadas } = ctxFalso();
    const avatar = { falso: "avatar" };
    desenharCartao(ctx, { dados: dadosCheios(), nome: "Ana", avatar });
    const desenho = chamadas.find((c) => c.o === "drawImage" && c.img === avatar);
    expect(desenho).toBeTruthy();
    expect(desenho.w).toBe(220);
  });
});

// ---------- o ano sem nada ----------
// Não é um cartão quebrado: é um cartão que diz que o ano foi assim.
describe("o ano vazio", () => {
  it("diz que não houve leitura e não tenta desenhar capa nenhuma", () => {
    const { ctx, chamadas } = ctxFalso();
    desenharCartao(ctx, {
      dados: dadosCheios({ vazio: true, porTipo: [], finalizadas: [] }),
      nome: "Ana",
      capas: [],
    });
    const t = textos(chamadas);
    expect(t).toContain("Um ano sem leituras registradas.");
    expect(t).toContain("O próximo começa na primeira página.");
    expect(chamadas.some((c) => c.o === "drawImage")).toBe(false);
    // ele volta antes da marca do pé: a tela vazia é só a frase
    expect(t).not.toContain("estanty.com.br");
  });
});

// ---------- a capa que não veio ----------
// Servidor sem CORS, URL morta, aparelho sem rede: em todos, o
// `carregarImagem` devolve `null`, e o desenho precisa continuar. Um
// buraco no cartão seria ruim; um canvas sujo seria pior, porque o
// `toBlob` recusaria e o botão "Compartilhar" não faria nada.
describe("a capa sem CORS", () => {
  it("vira quadrado na cor da pessoa com a inicial da obra", () => {
    const { ctx, chamadas } = ctxFalso();
    desenharCartao(ctx, {
      dados: dadosCheios(),
      nome: "Ana",
      corId: "jade",
      capas: [null, null],
    });
    expect(chamadas.some((c) => c.o === "drawImage")).toBe(false);
    const jade = corDoPerfil("jade").claro;
    const recuos = retangulos(chamadas).filter((c) => c.cor === jade && c.w === 200 && c.h === 300);
    expect(recuos).toHaveLength(2);
    expect(textos(chamadas)).toContain("V");
    expect(textos(chamadas)).toContain("F");
  });

  it("a capa que carregou é desenhada; a que não, não", () => {
    const { ctx, chamadas } = ctxFalso();
    const capa = { falso: "capa" };
    desenharCartao(ctx, { dados: dadosCheios(), nome: "Ana", capas: [capa, null] });
    expect(chamadas.filter((c) => c.o === "drawImage")).toHaveLength(1);
    expect(textos(chamadas)).toContain("F");
    expect(textos(chamadas)).not.toContain("V");
  });

  it("no máximo quatro capas, mesmo com dez obras terminadas", () => {
    const { ctx, chamadas } = ctxFalso();
    const dez = Array.from({ length: 10 }, (_, i) => ({ id: `o${i}`, name: `Obra ${i}` }));
    desenharCartao(ctx, { dados: dadosCheios({ finalizadas: dez }), nome: "Ana", capas: [] });
    expect(retangulos(chamadas).filter((c) => c.w === 200 && c.h === 300)).toHaveLength(4);
  });
});

describe("carregarImagem", () => {
  /** Uma `Image` de mentira: guarda a última criada para o teste soltar. */
  function imagemFalsa() {
    const feitas = [];
    vi.stubGlobal(
      "Image",
      class {
        constructor() {
          this.crossOrigin = null;
          feitas.push(this);
        }
      }
    );
    return feitas;
  }

  it("sem URL, nem tenta", async () => {
    imagemFalsa();
    await expect(carregarImagem(null)).resolves.toBe(null);
    await expect(carregarImagem("")).resolves.toBe(null);
  });

  // O detalhe que faz o botão funcionar: sem `crossOrigin` a capa de
  // outro domínio DESENHA e suja o canvas, e o `toBlob` recusa depois.
  it("pede a imagem como anônima, para o canvas não sujar", async () => {
    const feitas = imagemFalsa();
    const p = carregarImagem("https://capas/x.jpg");
    expect(feitas[0].crossOrigin).toBe("anonymous");
    expect(feitas[0].src).toBe("https://capas/x.jpg");
    feitas[0].onload();
    await expect(p).resolves.toBe(feitas[0]);
  });

  it("a que falha vira nulo, e não uma promessa pendurada", async () => {
    const feitas = imagemFalsa();
    const p = carregarImagem("https://sem-cors/x.jpg");
    feitas[0].onerror(new Error("cors"));
    await expect(p).resolves.toBe(null);
  });

  // O servidor que aceita a conexão e não responde não dispara `error`
  // nenhum. Sem relógio, o botão "Compartilhar" ficaria em "Gerando…"
  // para sempre — e a pessoa não teria o que fazer além de fechar.
  it("a que não responde nem falha desiste no limite", async () => {
    vi.useFakeTimers();
    try {
      imagemFalsa();
      const p = carregarImagem("https://mudo/x.jpg");
      vi.advanceTimersByTime(LIMITE_DE_ESPERA);
      await expect(p).resolves.toBe(null);
    } finally {
      vi.useRealTimers();
    }
  });

  // E o relógio não segura quem já respondeu.
  it("quem carrega cancela o relógio", async () => {
    vi.useFakeTimers();
    try {
      const feitas = imagemFalsa();
      const p = carregarImagem("https://capas/x.jpg");
      feitas[0].onload();
      await expect(p).resolves.toBe(feitas[0]);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("paraArquivo", () => {
  it("o blob vira um File com o nome pedido", async () => {
    const canvas = { toBlob: (cb) => cb(new Blob(["x"], { type: "image/png" })) };
    const f = await paraArquivo(canvas, "retrospectiva-2025.png");
    expect(f.name).toBe("retrospectiva-2025.png");
    expect(f.type).toBe("image/png");
  });

  it("sem blob, devolve nulo — e quem chama avisa a pessoa", async () => {
    expect(await paraArquivo({ toBlob: (cb) => cb(null) }, "x.png")).toBe(null);
  });

  // Canvas sujo levanta SecurityError no `toBlob`. Não pode subir como
  // exceção solta: a tela trata "não deu" com uma frase.
  it("canvas que recusa não estoura", async () => {
    const canvas = {
      toBlob: () => {
        throw new Error("SecurityError");
      },
    };
    expect(await paraArquivo(canvas, "x.png")).toBe(null);
  });
});
