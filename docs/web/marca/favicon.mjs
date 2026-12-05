// ---------- O `favicon.ico` da raiz (`public/favicon.ico`) ----------
// O ícone do app é declarado no `index.html` (SVG e PNG de 192), e é
// isso que o navegador e o Google leem. Mas `/favicon.ico` é o endereço
// que muitos leitores de ícone pedem POR PADRÃO, sem ler o HTML — e,
// sem o arquivo, o curinga do `_redirects` respondia com a própria
// página do app (status 200, tipo text/html). Um ícone que é uma página
// HTML é pior que ícone nenhum: quem o guarda, guarda o erro.
//
// Em 25/09/2026 o resultado de busca do Estanty aparecia com o globo
// genérico no lugar do ícone. O HTML rastreado já tinha as duas linhas
// `rel="icon"` certas (conferido no Search Console); o que faltava era
// a raiz responder uma imagem.
//
// ---------- o que ele gera ----------
// Um ICO com três PNGs dentro (16, 32 e 48 px), desenhados a partir do
// `public/icone.svg`, que continua sendo a arte de origem. 48 é o
// tamanho mínimo que o Google recomenda para o ícone do resultado; 16 e
// 32 são os da aba e dos favoritos.
//
// ---------- como rodar ----------
//   node docs/web/marca/favicon.mjs
//
// Precisa só do Chromium do Playwright, como o `previa.mjs`.
const { chromium } = await import("playwright").catch(() =>
  import("/opt/node22/lib/node_modules/playwright/index.mjs").catch(() => {
    console.error("Playwright não encontrado. `npm i -g playwright`.");
    process.exit(1);
  })
);
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const CHROME = "/opt/pw-browsers/chromium-1194/chrome-linux/chrome";
const AQUI = dirname(fileURLToPath(import.meta.url));
const SVG = resolve(AQUI, "../../../app-react/public/icone.svg");
const SAIDA = process.env.SAIDA || resolve(AQUI, "../../../app-react/public/favicon.ico");
export const TAMANHOS = [16, 32, 48];

const nav = await chromium.launch(existsSync(CHROME) ? { executablePath: CHROME } : {});
const svg = readFileSync(SVG, "utf8");
const pngs = [];
for (const lado of TAMANHOS) {
  const pagina = await nav.newPage({
    viewport: { width: lado, height: lado },
    deviceScaleFactor: 1,
  });
  await pagina.setContent(
    `<html><body style="margin:0;background:transparent">
       <img id="i" width="${lado}" height="${lado}" style="display:block"
            src="data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}">
     </body></html>`
  );
  await pagina.waitForFunction(() => document.getElementById("i").complete);
  pngs.push(await pagina.locator("#i").screenshot({ omitBackground: true }));
  await pagina.close();
}
await nav.close();

// ---------- o ICO, montado à mão ----------
// Cabeçalho de 6 bytes (reservado, tipo 1 = ícone, quantidade), uma
// entrada de 16 bytes por imagem, e as imagens em seguida. PNG dentro
// de ICO é aceito por todo navegador atual e pelo Google; poupa escrever
// o bitmap antigo (BMP sem cabeçalho, com máscara).
const cabecalho = Buffer.alloc(6);
cabecalho.writeUInt16LE(0, 0);
cabecalho.writeUInt16LE(1, 2);
cabecalho.writeUInt16LE(pngs.length, 4);
let deslocamento = 6 + 16 * pngs.length;
const entradas = pngs.map((png, i) => {
  const e = Buffer.alloc(16);
  const lado = TAMANHOS[i];
  e.writeUInt8(lado % 256, 0); // largura (0 quer dizer 256)
  e.writeUInt8(lado % 256, 1); // altura
  e.writeUInt8(0, 2); // paleta: nenhuma
  e.writeUInt8(0, 3); // reservado
  e.writeUInt16LE(1, 4); // planos
  e.writeUInt16LE(32, 6); // bits por pixel
  e.writeUInt32LE(png.length, 8);
  e.writeUInt32LE(deslocamento, 12);
  deslocamento += png.length;
  return e;
});
writeFileSync(SAIDA, Buffer.concat([cabecalho, ...entradas, ...pngs]));
console.log(`${SAIDA}: ${TAMANHOS.join(", ")} px, ${deslocamento} bytes`);
