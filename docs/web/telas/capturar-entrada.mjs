// ---------- As TRÊS telas por onde todo mundo passa ----------
// Apresentação, login e cadastro, nas sete larguras da auditoria do E1–E11
// e nos dois temas. Elas ficaram de fora dos dois harnesses anteriores por
// um motivo que só apareceu no E11: o `capturar-extras.mjs` gravava
// `estanty:ja-entrou` e a chave real é `estante:ja-entrou`, então a
// `PortaDeEntrada` mandava todo mundo para a apresentação e as fotos
// gravadas como "entrada" mostram... a apresentação. O formulário de login
// nunca tinha sido fotografado. A chave está corrigida nos dois arquivos.
//
// ---------- e ele também MEDE ----------
// Foto não pega transbordo de 3px nem `position: fixed` preso, que são os
// dois defeitos que a `varredura.mjs` existe para caçar. Ela varre as telas
// de DENTRO do app (é preciso sessão), então as três daqui ficavam fora do
// alcance dela. As mesmas duas perguntas são feitas aqui, mais a árvore de
// títulos e as paradas de tabulação — que foi o que o E10 encontrou.
//
// ---------- o caso 844x390 com o teclado virtual ----------
// O comentário do `.auth-wrap` diz que o `clamp` do espaço de cima NÃO
// centraliza de verdade, de propósito: centralizar cortaria o cartão no
// celular deitado com o teclado aberto. O teclado virtual não existe no
// navegador de mesa, então ele é simulado do jeito que importa — a janela
// encolhe para a altura que sobra. É a mesma coisa que o telefone faz.
//
// ---------- como rodar ----------
//   cd app-react
//   VITE_SUPABASE_URL=https://estanty-demo.supabase.co \
//     VITE_SUPABASE_ANON_KEY=demo npx vite build
//   npx vite preview --port 4173 --host 127.0.0.1 &
//   node ../docs/web/telas/capturar-entrada.mjs [pasta] [prefixo]
//
// Sem argumentos ele grava o conjunto curado em `docs/web/telas/`. Com pasta e
// prefixo (`node ... /tmp/fotos antes`) ele grava as 44 fotos, que é o que
// a comparação antes/depois usa sem inchar o repositório.
//
// O Playwright não é dependência do projeto — ver o cabeçalho da
// `varredura.mjs`, que explica por quê e de onde ele vem.
const CAMINHOS = [
  "playwright",
  process.env.PLAYWRIGHT_MODULE,
  "/opt/node22/lib/node_modules/playwright/index.mjs",
].filter(Boolean);
let chromium = null;
for (const caminho of CAMINHOS) {
  try {
    ({ chromium } = await import(caminho));
    break;
  } catch {
    /* tenta o próximo */
  }
}
if (!chromium) {
  console.error("Playwright não encontrado. `npm i --no-save playwright`.");
  process.exit(1);
}
import { mkdirSync, existsSync } from "node:fs";

const CHROME = "/opt/pw-browsers/chromium-1194/chrome-linux/chrome";
const LOCAL = existsSync(CHROME) ? { executablePath: CHROME } : {};
const HOST = "https://estanty-demo.supabase.co";
const ALVO = "http://127.0.0.1:4173";

const PASTA = process.argv[2] || new URL(".", import.meta.url).pathname;
const PREFIXO = process.argv[3] || "depois";
const TUDO = process.argv.length > 2;
mkdirSync(PASTA, { recursive: true });

// 320 é o telefone mais estreito que ainda se vende; 1000 é o piso da
// vitrine; 844x390 é o deitado, onde o teclado virtual come metade da tela.
const LARGURAS = [
  [320, 568],
  [390, 844],
  [844, 390],
  [768, 1024],
  [1000, 700],
  [1440, 900],
  [1920, 1000],
];
// O conjunto curado: as larguras que mostram cada decisão do E1–E11 sem
// gravar 44 arquivos no repositório.
const CURADAS = new Set(["390x844", "768x1024", "1440x900"]);

const TELAS = ["apresentacao", "login", "cadastro"];

// ---------- as duas perguntas da varredura ----------
const AUDITORIA = () => {
  const raiz = document.documentElement;
  const transbordo = raiz.scrollWidth - raiz.clientWidth;
  const culpados = [];
  if (transbordo > 1)
    for (const el of document.querySelectorAll("body *")) {
      const r = el.getBoundingClientRect();
      if (r.right > raiz.clientWidth + 1 || r.left < -1)
        culpados.push(
          `${el.tagName.toLowerCase()}.${(el.className || "").toString().split(" ")[0]}`,
        );
    }
  // `fixed` não é sempre relativo à janela: um ancestral com `transform`,
  // `filter`, `perspective`, `contain: paint` ou `will-change` vira o bloco
  // de contenção dele.
  const presos = [];
  for (const el of document.querySelectorAll("*")) {
    if (getComputedStyle(el).position !== "fixed") continue;
    for (let a = el.parentElement; a && a !== raiz; a = a.parentElement) {
      const s = getComputedStyle(a);
      if (
        s.transform !== "none" ||
        s.filter !== "none" ||
        s.perspective !== "none" ||
        /paint|layout/.test(s.contain) ||
        (s.willChange !== "auto" && s.willChange !== "")
      ) {
        presos.push(
          `${el.className || el.tagName} preso em ${a.className || a.tagName}`,
        );
        break;
      }
    }
  }
  // A árvore que a tecnologia assistiva vê: subárvore inerte não conta.
  const titulos = [...document.querySelectorAll("h1,h2,h3,h4,h5,h6")]
    .filter((h) => !h.closest("[inert]"))
    .map((h) => Number(h.tagName[1]));
  const degraus = [];
  for (let i = 1; i < titulos.length; i++)
    if (titulos[i] - titulos[i - 1] > 1)
      degraus.push(`h${titulos[i - 1]} → h${titulos[i]}`);
  // Focável dentro de região escondida: o foco vai para onde o leitor de
  // tela se recusa a descrever. Foi o achado do E10.
  const mortos = [...document.querySelectorAll('[aria-hidden="true"]')]
    .filter((r) => !r.hasAttribute("inert"))
    .flatMap((r) => [
      ...r.querySelectorAll(
        'a[href],button,input,select,textarea,[tabindex]:not([tabindex="-1"])',
      ),
    ]).length;
  return {
    transbordo,
    culpados: [...new Set(culpados)].slice(0, 4),
    presos,
    degraus,
    mortos,
  };
};

const nav = await chromium.launch(LOCAL);
const achados = [];
let fotos = 0;

for (const tema of ["light", "dark"]) {
  for (const [w, h] of LARGURAS) {
    for (const tela of TELAS) {
      const ctx = await nav.newContext({
        viewport: { width: w, height: h },
        colorScheme: tema,
        deviceScaleFactor: 2,
      });
      // O host de demonstração não existe: toda chamada a ele é
      // interceptada, sem sessão — que é o estado das três telas daqui.
      await ctx.route(`${HOST}/**`, (r) =>
        r.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ error: "no session" }),
        }),
      );
      const p = await ctx.newPage();
      await p.addInitScript((ja) => {
        if (ja) localStorage.setItem("estante:ja-entrou", "1");
        else localStorage.removeItem("estante:ja-entrou");
      }, tela !== "apresentacao");
      await p.goto(ALVO, { waitUntil: "domcontentloaded" });
      await p.waitForTimeout(900);
      // O aviso de nova versão cobre o botão de enviar em 390, 768 e
      // 844x390 — é o `.toast` global, e é assunto de outro item.
      await p.addStyleTag({ content: ".toast{display:none!important}" });
      if (tela === "cadastro") {
        await p
          .getByRole("button", { name: /^Criar conta$/ })
          .first()
          .click()
          .catch(() => {});
        await p.waitForTimeout(500);
      }
      // A abertura da apresentação (E9) tem 420ms de ponta a ponta: a foto
      // espera ela terminar, senão sai um quadro do meio da escada.
      await p.waitForTimeout(600);

      const r = await p.evaluate(AUDITORIA);
      const onde = `${tema} ${w}x${h} ${tela}`;
      const linhas = [];
      if (r.transbordo > 1)
        linhas.push(
          `  TRANSBORDO +${r.transbordo}px: ${r.culpados.join(" | ")}`,
        );
      for (const x of r.presos) linhas.push(`  FIXO PRESO: ${x}`);
      for (const x of r.degraus) linhas.push(`  TÍTULO PULADO: ${x}`);
      if (r.mortos)
        linhas.push(`  ${r.mortos} FOCÁVEIS DENTRO DE aria-hidden SEM inert`);
      if (linhas.length) achados.push(`${onde}\n${linhas.join("\n")}`);

      if (TUDO || CURADAS.has(`${w}x${h}`)) {
        await p.screenshot({
          path: `${PASTA}/${PREFIXO}-${tema}-${tela}-${w}x${h}.jpg`,
          quality: 72,
          type: "jpeg",
          fullPage: true,
        });
        fotos++;
      }
      process.stderr.write(`${onde}\n`);
      await ctx.close();
    }
  }
}

// ---------- e o deitado com o teclado virtual aberto ----------
// A situação em que um cartão centralizado costuma ficar cortado. O teclado
// não existe no navegador de mesa: o que ele faz é encolher a janela, então
// é isso que se faz aqui — 844x390 vira 844x190, que é o que sobra num
// telefone deitado com o teclado na tela.
for (const tema of ["light", "dark"]) {
  for (const tela of ["login", "cadastro"]) {
    const ctx = await nav.newContext({
      viewport: { width: 844, height: 190 },
      colorScheme: tema,
      deviceScaleFactor: 2,
    });
    await ctx.route(`${HOST}/**`, (r) =>
      r.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ error: "no session" }),
      }),
    );
    const p = await ctx.newPage();
    await p.addInitScript(() => localStorage.setItem("estante:ja-entrou", "1"));
    await p.goto(ALVO, { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(900);
    await p.addStyleTag({ content: ".toast{display:none!important}" });
    if (tela === "cadastro") {
      await p
        .getByRole("button", { name: /^Criar conta$/ })
        .first()
        .click()
        .catch(() => {});
      await p.waitForTimeout(500);
    }
    // Com o campo FOCADO, que é a única razão de o teclado estar aberto.
    await p.focus("#auth-email");
    await p.waitForTimeout(300);

    // A pergunta desta seção: o topo do cartão continua alcançável? Se o
    // `clamp` centralizasse de verdade, o título ficaria acima do zero e
    // nenhuma rolagem o traria de volta.
    const r = await p.evaluate(() => {
      const cartao = document.querySelector(".auth-card");
      const c = cartao.getBoundingClientRect();
      return {
        topoDoCartao: Math.round(c.top + scrollY),
        alcancavel: c.top + scrollY >= 0,
        rolagem: document.documentElement.scrollHeight - innerHeight,
        transbordo:
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      };
    });
    const onde = `${tema} 844x190 ${tela} (teclado aberto)`;
    if (!r.alcancavel)
      achados.push(
        `${onde}\n  CARTÃO CORTADO: topo em ${r.topoDoCartao}px, fora de alcance`,
      );
    if (r.transbordo > 1)
      achados.push(`${onde}\n  TRANSBORDO +${r.transbordo}px`);
    process.stderr.write(
      `${onde} — topo ${r.topoDoCartao}px, rolagem ${r.rolagem}px\n`,
    );
    await p.screenshot({
      path: `${PASTA}/${PREFIXO}-${tema}-${tela}-teclado-844x190.jpg`,
      quality: 72,
      type: "jpeg",
      fullPage: true,
    });
    fotos++;
    await ctx.close();
  }
}

await nav.close();
console.log(`\n${fotos} fotos em ${PASTA}`);
console.log(achados.length ? achados.join("\n") : "varredura: nada a relatar");
// Código de saída, e não só texto: sem ele um fluxo de CI que rode este
// arquivo passa verde relatando defeito, que é o pior dos dois mundos.
if (achados.length) process.exitCode = 1;
