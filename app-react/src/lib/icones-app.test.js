import { describe, it, expect } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

const caminho = (p) => resolve(process.cwd(), p);
const existe = (p) => existsSync(caminho(p));
const texto = (p) => (existe(p) ? readFileSync(caminho(p), "utf8") : "");

const html = texto("index.html");
const manifest = JSON.parse(texto("public/manifest.json") || "{}");

// ---------- o ícone é a única parte do app que se vê sem abrir ----------
// Ele mora na tela inicial do telefone, ao lado dos outros aplicativos.
// E é a parte mais fácil de quebrar em silêncio, porque nada no app
// depende dele: renomear um arquivo em `public/` não derruba teste
// nenhum, não quebra build nenhum, e só aparece para quem instalar
// depois — que dificilmente vai reclamar.
//
// Dois defeitos reais, que estavam aqui e este arquivo passa a segurar:
//
//   1. NÃO HAVIA `apple-touch-icon`. O iOS não lê o `manifest.json` para
//      escolher ícone e não aceita SVG nesse papel. Quem instalava pelo
//      iPhone recebia uma miniatura recortada da própria página. Todo o
//      resto do caminho do iOS já estava feito — as duas metas de tela
//      cheia, inclusive com o comentário explicando por que a obsoleta
//      continua ao lado da nova.
//
//   2. NÃO HAVIA ícone `maskable`. O launcher do Android corta o ícone
//      na forma que ele escolhe; sem um ícone preparado para isso, ele
//      encolhe o desenho dentro de um círculo branco com moldura. Ao
//      lado de apps que preenchem a forma inteira, o Estanty parecia um
//      site salvo — que é exatamente o que ele tenta não parecer.

describe("o iPhone tem ícone de verdade", () => {
  it("o index.html declara um `apple-touch-icon`", () => {
    expect(html).toMatch(/rel=["']apple-touch-icon["']/);
  });

  it("e o arquivo apontado existe", () => {
    const m = html.match(/rel=["']apple-touch-icon["']\s+href=["']([^"']+)["']/);
    expect(m, "o apple-touch-icon precisa de um href").toBeTruthy();
    expect(existe(`public${m[1]}`), `${m[1]} não está em public/`).toBe(true);
  });

  // O Safari não aceita SVG como ícone de tela inicial. Apontar para o
  // `icone.svg` passaria nos dois testes acima e continuaria quebrado.
  it("e é PNG, porque o Safari não aceita SVG nesse papel", () => {
    const m = html.match(/rel=["']apple-touch-icon["']\s+href=["']([^"']+)["']/);
    expect(m[1]).toMatch(/\.png$/);
  });
});

describe("o Android tem ícone que preenche a máscara", () => {
  const icones = manifest.icons || [];

  it("o manifest tem um ícone `maskable`", () => {
    const mask = icones.filter((i) => (i.purpose || "").split(/\s+/).includes("maskable"));
    expect(mask.length, "sem `purpose: maskable`, o launcher encolhe o ícone").toBeGreaterThan(0);
  });

  // 512px é o tamanho que o Android usa para o ícone grande (gaveta de
  // apps, tela de "instalar"). Um maskable pequeno é escalado e borra.
  it("o maskable tem pelo menos 512px", () => {
    const mask = icones.filter((i) => (i.purpose || "").split(/\s+/).includes("maskable"));
    const grande = mask.some((i) =>
      (i.sizes || "").split(/\s+/).some((s) => parseInt(s, 10) >= 512)
    );
    expect(grande).toBe(true);
  });

  it("continua havendo ícone sem máscara, para quem não corta", () => {
    const any = icones.filter((i) => !i.purpose || i.purpose.split(/\s+/).includes("any"));
    expect(any.length).toBeGreaterThan(0);
  });
});

// ---------- e todo arquivo citado precisa existir ----------
// É o defeito mais bobo e o mais provável: renomear ou mover um arquivo
// em `public/` e esquecer do manifest. Nada acusa — o navegador
// simplesmente não desenha o ícone.
describe("todo ícone do manifest existe em public/", () => {
  for (const icone of manifest.icons || []) {
    it(`${icone.src} está lá`, () => {
      expect(icone.src.startsWith("/"), "o caminho é absoluto a partir da raiz do site").toBe(true);
      expect(existe(`public${icone.src}`)).toBe(true);
    });
  }

  it("o manifest declara algum ícone", () => {
    expect((manifest.icons || []).length).toBeGreaterThan(0);
  });
});

// ---------- a prévia do link é a marca vista por quem não abriu o app ----
// Ela vive em `public/previa.png`, é anunciada no `og:image` com largura
// e altura escritas à mão, e ninguém que usa o app olha para ela — o que
// a torna o lugar perfeito para uma marca velha sobreviver. Foi o que
// aconteceu: o ícone virou a pilha de três livros e a prévia continuou
// com o "E" de retângulos, aparecendo no resultado de busca.
//
// Nenhum teste sabe se o DESENHO está velho (para isso existe o
// `docs/marca/previa.mjs`, que gera a imagem a partir da assinatura do
// cabeçalho). O que dá para segurar é o resto: o arquivo existe, e as
// medidas anunciadas são as do arquivo — uma prévia com tamanho
// declarado errado é recortada pelo WhatsApp e pelas redes.
describe("a prévia do link existe e mede o que o HTML diz", () => {
  const meta = (prop) => html.match(new RegExp(`property="${prop}" content="([^"]+)"`))?.[1];

  // O cabeçalho de um PNG é fixo: assinatura de 8 bytes, e o IHDR traz
  // largura e altura como dois inteiros de 32 bits a partir do byte 16.
  const medirPng = (p) => {
    const b = readFileSync(caminho(p));
    return { largura: b.readUInt32BE(16), altura: b.readUInt32BE(20) };
  };

  it("o og:image aponta para um arquivo que está em public/", () => {
    const url = meta("og:image");
    expect(url, "sem og:image o link vira uma linha de texto cinza").toBeTruthy();
    const arquivo = new URL(url).pathname;
    expect(existe(`public${arquivo}`), `${arquivo} não está em public/`).toBe(true);
  });

  it("a largura e a altura anunciadas são as da imagem", () => {
    const { largura, altura } = medirPng(`public${new URL(meta("og:image")).pathname}`);
    expect(largura).toBe(Number(meta("og:image:width")));
    expect(altura).toBe(Number(meta("og:image:height")));
  });
});
