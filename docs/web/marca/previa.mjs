// ---------- A prévia do link (`public/previa.png`) ----------
// É a imagem que aparece quando alguém cola estanty.com.br no WhatsApp,
// no Discord ou numa rede social, e a que o buscador mostra ao lado do
// resultado. Ela é a marca vista por quem AINDA NÃO abriu o app.
//
// ---------- por que este arquivo existe ----------
// A prévia era um PNG solto em `public/`, desenhado uma vez e sem
// origem escrita em lugar nenhum. Quando a marca trocou (o "E" de
// retângulos virou a pilha de três livros, ver `public/icone.svg`), o
// ícone, o `apple-touch-icon` e o cabeçalho do app trocaram junto — e a
// prévia ficou. O link do site continuou anunciando a marca antiga por
// meses, num lugar que ninguém que usa o app olha: uma foto do
// resultado de busca é que mostrou o "E" velho ainda lá.
//
// Agora ela é GERADA a partir da mesma assinatura do cabeçalho (o
// `src/components/Marca.jsx` e o `.masthead h1` do `index.css`): as
// medidas abaixo são as de lá, em `em`, então mexer na marca e rodar
// isto de novo devolve a prévia certa. Não é automático — é repetível,
// que é o que faltava.
//
// ---------- como rodar ----------
//   node docs/web/marca/previa.mjs
//
// Precisa de rede (as duas fontes vêm do Google Fonts, como no
// `index.html`) e do Chromium do Playwright, como os harnesses de
// `docs/web/telas/`. Se uma fonte não chegar, ele PARA em vez de gravar uma
// imagem com a fonte de reserva — uma prévia errada é pior que nenhuma,
// porque as redes guardam a que leram primeiro, por URL, e demoram dias
// para reler.
//
// ---------- quem baixa a fonte é o Node, e não a página ----------
// A primeira versão pedia a folha do Google Fonts por um `<link>` dentro
// da página, como o `index.html` faz. Numa máquina sem saída direta para
// a internet (a deste repositório, atrás de um proxy) o pedido do
// navegador falha CALADO: a página desenha na fonte de reserva e a
// captura sai com a marca em Arial. E `document.fonts.check` não pega
// isso — ele responde `true` quando a família nem existe, porque aí não
// há nada a carregar.
//
// Então o arquivo da fonte é baixado aqui e entra na página embutido. O
// download que falha vira exceção, que é o que se quer.
const { chromium } = await import("playwright").catch(() =>
  import("/opt/node22/lib/node_modules/playwright/index.mjs").catch(() => {
    console.error("Playwright não encontrado. `npm i -g playwright`.");
    process.exit(1);
  })
);
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const CHROME = "/opt/pw-browsers/chromium-1194/chrome-linux/chrome";
const AQUI = dirname(fileURLToPath(import.meta.url));
const SAIDA = process.env.SAIDA || resolve(AQUI, "../../../app-react/public/previa.png");

// 1200×630 é o tamanho declarado no `og:image:width`/`height` do
// index.html, e o teste `src/lib/icones-app.test.js` confere que o
// arquivo bate com a declaração.
const LARGURA = 1200;
const ALTURA = 630;

// ---------- as duas fontes, baixadas e embutidas ----------
// A folha do Google Fonts responde com um `@font-face` por alfabeto; o
// `latin` é o que a prévia usa (o texto é português, e "Estanty" e a
// tagline cabem inteiros nele). O agente de usuário de navegador na
// requisição é o que faz o Google devolver woff2 em vez de formatos
// antigos.
const UA =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36";

async function baixarFonte(familia, peso) {
  const folha = await fetch(
    `https://fonts.googleapis.com/css2?family=${familia}:wght@${peso}&display=block`,
    { headers: { "User-Agent": UA } }
  ).then((r) => r.text());
  const bloco = folha.split("/* latin */")[1];
  const url = bloco && bloco.match(/url\((https:[^)]+\.woff2)\)/)?.[1];
  if (!url) throw new Error(`sem woff2 latin para ${familia} ${peso}`);
  const arquivo = await fetch(url).then((r) => r.arrayBuffer());
  return `data:font/woff2;base64,${Buffer.from(arquivo).toString("base64")}`;
}

const FONTES = {
  Anton: await baixarFonte("Anton", 400),
  Archivo: await baixarFonte("Archivo", 600),
};

// As cores são as do tema escuro do app (`--paper`, `--ink`, `--red` do
// `index.css`), escritas literais porque aqui não há CSS do app para
// herdar. A prévia é sempre escura: ela não tem tema, e a faixa do
// cabeçalho do app também é escura nos dois.
const PAGINA = `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8">
<style>
  @font-face { font-family:'Anton'; font-style:normal; font-weight:400; src:url(${FONTES.Anton}) format('woff2'); }
  @font-face { font-family:'Archivo'; font-style:normal; font-weight:600; src:url(${FONTES.Archivo}) format('woff2'); }
  :root { --paper:#FBF7EF; --ink:#181410; --red:#E23B2E; }
  * { box-sizing:border-box; margin:0; padding:0; }
  body { width:${LARGURA}px; height:${ALTURA}px; overflow:hidden; }
  .cena { position:relative; width:${LARGURA}px; height:${ALTURA}px; background:var(--ink);
          display:flex; flex-direction:column; align-items:center; justify-content:center; gap:38px; }
  /* a textura do papel do app, invertida: listras finas a 45 graus */
  .cena::before { content:""; position:absolute; inset:0;
    background-image:repeating-linear-gradient(45deg, rgba(251,247,239,0.045) 0 1px, transparent 1px 22px); }
  /* Daqui para baixo é o \`.masthead h1\` do index.css, em \`em\`. */
  .marca { position:relative; font-family:'Anton','Arial Narrow',Impact,sans-serif; font-size:132px;
           line-height:0.92; text-transform:uppercase; letter-spacing:-0.5px; color:var(--paper); }
  .lombada { display:flex; align-items:center; gap:0.28em; border:0.05em solid var(--paper);
             border-radius:0.13em; padding:0.18em 0.26em 0.22em; white-space:nowrap; }
  .pilha { display:grid; grid-template-rows:repeat(3,1fr); gap:0.06em; width:0.82em; height:0.7em; flex:0 0 auto; }
  .livro { display:block; width:100%; border-radius:0.045em; background:var(--paper); }
  .livro-meio { width:78.125%; background:var(--red); }
  .tarja { flex:0 0 auto; width:0.085em; height:0.52em; background:var(--red); border-radius:999px; }
  /* A TAGLINE do app, a mesma de \`src/lib/apresentacao.js\`. */
  .frase { position:relative; font-family:'Archivo',system-ui,sans-serif; font-weight:600; font-size:30px;
           color:rgba(241,234,220,0.82); text-align:center; max-width:760px; line-height:1.35; text-wrap:balance; }
  .regua { position:absolute; left:0; right:0; bottom:0; height:12px; background:var(--red); }
</style></head>
<body>
  <div class="cena">
    <div class="marca">
      <span class="lombada">
        <span class="pilha"><span class="livro"></span><span class="livro livro-meio"></span><span class="livro"></span></span>
        Estanty
        <i class="tarja"></i>
      </span>
    </div>
    <p class="frase">Acompanhe o capítulo e o episódio de tudo que você lê e assiste.</p>
    <div class="regua"></div>
  </div>
</body></html>`;

const navegador = await chromium.launch(existsSync(CHROME) ? { executablePath: CHROME } : {});
const ctx = await navegador.newContext({
  viewport: { width: LARGURA, height: ALTURA },
  deviceScaleFactor: 1,
});
const pagina = await ctx.newPage();
await pagina.setContent(PAGINA, { waitUntil: "load" });
await pagina.evaluate(() => document.fonts.ready);

await pagina.screenshot({ path: SAIDA });
await navegador.close();
console.log(`gravado: ${SAIDA} (${LARGURA}x${ALTURA})`);
