// ---------- PNG de tela cheia vira JPEG de 720px ----------
// O `docs/web/telas/README.md` guarda a regra: as capturas entram no
// repositório como JPEG de 720px de largura, porque 16 PNG de tela
// cheia somam 3 MB e este projeto conta o próprio peso.
//
// ---------- por que o navegador, e não uma biblioteca ----------
// Porque o navegador já está aqui. Acrescentar `sharp` ao repositório
// para redimensionar foto seria a mesma troca ruim que o cabeçalho do
// `capturar.mjs` recusa para o playwright: dependência de produção por
// causa de documentação. O Chromium que tira a foto também sabe
// reamostrá-la.
//
//   node docs/web/telas/para-jpeg.mjs <pasta-de-png> <pasta-de-saida> [prefixo]
import { abrirChromium } from "./semear.mjs";
import { readdirSync, statSync, writeFileSync, mkdirSync } from "node:fs";
import { join, relative, resolve } from "node:path";

const [entrada, saida, prefixo = ""] = process.argv.slice(2);
if (!entrada || !saida) {
  console.error("uso: node para-jpeg.mjs <pasta-png> <pasta-saida> [prefixo]");
  process.exit(1);
}

const LARGURA = 720;
const QUALIDADE = 0.82;

const pngs = [];
(function varrer(d) {
  for (const nome of readdirSync(d)) {
    const caminho = join(d, nome);
    if (statSync(caminho).isDirectory()) varrer(caminho);
    else if (nome.endsWith(".png")) pngs.push(caminho);
  }
})(resolve(entrada));

const navegador = await abrirChromium();
const pagina = await (await navegador.newContext()).newPage();
mkdirSync(saida, { recursive: true });

for (const png of pngs) {
  const dados = `data:image/png;base64,${(await import("node:fs")).readFileSync(png).toString("base64")}`;
  const jpeg = await pagina.evaluate(
    async ({ src, largura, qualidade }) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const c = document.createElement("canvas");
      // ---------- nunca AUMENTA ----------
      // A captura de celular tem 360px de largura e pode ter 3.400 de
      // altura. Esticá-la para 720 dobra os dois lados e quadruplica o
      // arquivo — 440 kB por foto, medido — sem acrescentar um pixel de
      // informação. O teto é teto, não alvo.
      // Proporção preservada: a régua é a LARGURA, e a altura sai dela.
      const alvo = Math.min(largura, img.naturalWidth);
      c.width = alvo;
      c.height = Math.round((img.naturalHeight * alvo) / img.naturalWidth);
      const ctx = c.getContext("2d");
      // Sem isto o Chromium reamostra com vizinho mais próximo e o texto
      // pequeno das capturas fica serrilhado.
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, 0, 0, c.width, c.height);
      return c.toDataURL("image/jpeg", qualidade).split(",")[1];
    },
    { src: dados, largura: LARGURA, qualidade: QUALIDADE }
  );

  const nome =
    prefixo +
    relative(resolve(entrada), png).replace(/\.png$/, ".jpg").replace(/[\\/]/g, "-");
  writeFileSync(join(saida, nome), Buffer.from(jpeg, "base64"));
  console.log(nome);
}

await navegador.close();
