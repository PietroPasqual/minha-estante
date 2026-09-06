// ---------- Harness de captura de tela ----------
// Ele NÃO é parte do app e NÃO entra no `package.json`. Mora em `docs/`
// de propósito, para não ser confundido com código de produção: o
// Estanty guarda um teto de peso para o bundle, e ganhar uma dependência
// de navegador por causa de foto seria a pior troca possível.
//
// Ele usa o playwright do AMBIENTE (`/opt/node22/lib/node_modules`) e o
// Chromium que já vem instalado. Quem for rodar em outra máquina troca as
// duas linhas de caminho, ou instala o playwright globalmente.
//
// ---------- por que ele existe ----------
// Metade das decisões de layout deste repositório vem com a medição ao
// lado, feita no navegador. O redesenho responsivo foi escrito assim, e
// nas primeiras capturas apareceram TRÊS defeitos que nenhum dos 4.400
// testes pegava, porque nenhum deles mede pixel:
//
//   - o botão de recolher o rail nascia 23px atrás da faixa escura,
//     porque o cabeçalho cresceu 36px e o vão do rail era um número
//     escrito à mão;
//   - o celular ficou com DOIS campos de busca, o do cabeçalho e o da
//     barra, gastando 60px antes da primeira obra;
//   - as alças do Perfil ("LEITOR", "TÍTULO", "NO AR") apareciam
//     decapitadas, cortadas por um `overflow: hidden`.
//
// ---------- como rodar ----------
//   cd app-react
//   VITE_SUPABASE_URL=https://estanty-demo.supabase.co \
//   VITE_SUPABASE_ANON_KEY=chave-de-demonstracao npx vite build
//   npx http-server dist -p 4173 -s &
//   node ../docs/telas/capturar.mjs
//
// Variáveis: BASE (endereço), SAIDA (pasta), SO (um alvo só),
// SO_TELAS (lista de tamanhos separados por vírgula).
//
// ---------- e por que a sessão é semeada, e não digitada ----------
// O app só mostra a estante depois do login. Em vez de automatizar um
// formulário (que quebra quando o formulário muda), a sessão é escrita
// direto no `localStorage` — que é de onde o supabase-js lê, sem ir à
// rede enquanto o token não expira — e TODA chamada REST é interceptada
// pelo Playwright com dados de mentira. Nada sai da máquina, e nenhum
// banco de verdade é tocado.

// ---------- Harness de captura ----------
// Roda FORA do repositório, com o playwright global do ambiente. Ele não
// entra no package.json: o app não ganha dependência por causa de foto.
//
// A sessão é semeada no localStorage (o supabase-js lê de lá e não vai à
// rede quando o token ainda não expirou) e toda chamada REST é
// interceptada pelo Playwright. Nada sai da máquina.
// Playwright não é dependência do projeto (ver `varredura.mjs`, que
// explica): tenta-se o `import` normal e, se não houver, a instalação
// global desta máquina.
const { chromium } = await import("playwright").catch(() =>
  import("/opt/node22/lib/node_modules/playwright/index.mjs").catch(() => {
    console.error("Playwright não encontrado. `npm i -g playwright`.");
    process.exit(1);
  })
);

// O executável só é apontado à mão quando esta máquina o tem no lugar
// que o `PLAYWRIGHT_BROWSERS_PATH` daqui usa; em qualquer outra, o
// Playwright acha o dele sozinho.
const { existsSync } = await import("node:fs");
const CHROME = "/opt/pw-browsers/chromium-1194/chrome-linux/chrome";
const CHROME_LOCAL = existsSync(CHROME) ? { executablePath: CHROME } : {};
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const BASE = process.env.BASE || "http://127.0.0.1:4173";
const SAIDA = process.env.SAIDA || "./tiros";
const PROJETO = "estanty-demo";
const HOST = `https://${PROJETO}.supabase.co`;

const AGORA = Math.floor(Date.now() / 1000);
const SESSAO = {
  access_token: "token-de-mentira",
  token_type: "bearer",
  expires_in: 3600,
  expires_at: AGORA + 3600,
  refresh_token: "refresh-de-mentira",
  user: {
    id: "u1",
    aud: "authenticated",
    role: "authenticated",
    email: "leitor@exemplo.test",
    created_at: "2024-03-02T10:00:00.000Z",
    last_sign_in_at: "2026-09-01T10:00:00.000Z",
    app_metadata: { provider: "email" },
    user_metadata: { display_name: "Pietro" },
  },
};

const capa = (n) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="300"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${n * 47},60%,45%)"/><stop offset="1" stop-color="hsl(${n * 47 + 40},55%,25%)"/></linearGradient></defs><rect width="200" height="300" fill="url(#g)"/><text x="100" y="160" font-family="sans-serif" font-size="72" fill="rgba(255,255,255,.85)" text-anchor="middle">${n}</text></svg>`
  )}`;

const NOMES = [
  ["Berserk", "manga", "lendo", 374, 700, ["seinen", "clássico"], 10],
  ["Vinland Saga", "manga", "lendo", 187, 220, ["seinen", "histórico"], 9],
  ["Frieren", "manga", "lendo", 112, null, ["fantasia"], 9],
  ["Vagabond", "manga", "em_pausa", 300, 327, ["seinen"], 10],
  ["Chainsaw Man", "manga", "lendo", 97, null, ["shounen"], 8],
  ["Oyasumi Punpun", "manga", "finalizado", 147, 147, ["seinen", "drama"], 10],
  ["Steins;Gate", "anime", "finalizado", 24, 24, ["ficção"], 10],
  ["Mob Psycho 100", "anime", "lendo", 8, 12, ["comédia"], 9],
  ["Dark", "serie", "finalizado", 26, 26, ["ficção", "drama"], 10],
  ["Reply 1988", "dorama", "comecar", 0, 20, ["drama"], null],
  ["Parasita", "filme", "finalizado", 132, 132, ["drama"], 10],
  ["Duna", "livro", "lendo", 210, 680, ["ficção"], 8],
  ["O Nome do Vento", "livro", "em_pausa", 320, 660, ["fantasia"], 9],
  ["Solo Leveling", "manga", "finalizado", 179, 179, ["manhwa", "ação"], 8],
  ["Omniscient Reader", "manga", "lendo", 141, null, ["manhwa", "ação"], 9],
  ["Arcane", "serie", "comecar", 0, 9, ["animação"], null],
];

const OBRAS = NOMES.map(([name, tipo, status, chapter, last_chapter, tags, rating], i) => ({
  id: `o${i + 1}`,
  user_id: "u1",
  name,
  tipo,
  status,
  chapter,
  last_chapter,
  tags,
  rating,
  favorite: i % 5 === 0,
  cover_url: i === 3 ? null : capa(i + 1),
  link: "",
  serie: i === 6 || i === 7 ? "Mob & Steins" : null,
  notes: "",
  updated_at: new Date(Date.now() - i * 86400000).toISOString(),
  created_at: "2025-01-01T10:00:00.000Z",
  arquivada_em: null,
  releituras: i === 0 ? 2 : 0,
}));

const PERFIL = {
  user_id: "u1",
  username: "pietro",
  display_name: "Pietro",
  bio: "Leio de tudo, termino quase tudo.",
  share_enabled: true,
  avatar_url: null,
  titulo: "Colecionador",
  created_at: "2024-03-02T10:00:00.000Z",
};

const corpo = (url) => {
  const p = url.split("/rest/v1/")[1] || "";
  if (p.startsWith("obras?") || p === "obras") return OBRAS;
  if (p.startsWith("perfis?")) return [PERFIL];
  if (p.startsWith("obras_notas")) return [];
  return [];
};

const TODAS_TELAS = [
  { nome: "320x568", w: 320, h: 568 },
  { nome: "360x800", w: 360, h: 800 },
  { nome: "412x915", w: 412, h: 915 },
  { nome: "768x1024", w: 768, h: 1024 },
  { nome: "1024x768", w: 1024, h: 768 },
  { nome: "1366x768", w: 1366, h: 768 },
  { nome: "1440x900", w: 1440, h: 900 },
  { nome: "1920x1080", w: 1920, h: 1080 },
];
const SO_TELAS = process.env.SO_TELAS ? process.env.SO_TELAS.split(",") : null;
const TELAS = SO_TELAS ? TODAS_TELAS.filter((t) => SO_TELAS.includes(t.nome)) : TODAS_TELAS;

const TODOS_ALVOS = [
  { id: "estante-lista", estado: { secao: "lib", viewMode: "lista" } },
  { id: "estante-grade", estado: { secao: "lib", viewMode: "grade" } },
  { id: "estante-vazia", estado: { secao: "lib", viewMode: "lista" }, semObras: true },
  { id: "perfil", estado: { secao: "perfil", abaPerfil: "perfil" } },
];
const SO = process.env.SO;
const ALVOS = SO ? TODOS_ALVOS.filter((a) => a.id === SO) : TODOS_ALVOS;

const erros = [];

// ---------- um contexto por TEMA, e não por foto ----------
// A primeira versão criava contexto, rota e página para cada
// combinação — 64 vezes, ~20s cada, e o job morria no meio. O
// `localStorage` e a rota vivem no contexto, então basta um por tema:
// as fotos passam a ser "redimensiona e navega", que custa ~2s.
async function main() {
  const navegador = await chromium.launch(CHROME_LOCAL);

  for (const tema of ["light", "dark"]) {
    for (const alvo of ALVOS) {
      const ctx = await navegador.newContext({
        viewport: { width: 1440, height: 900 },
        deviceScaleFactor: 1,
        colorScheme: tema,
      });

      await ctx.route(`${HOST}/**`, (rota) => {
        const url = rota.request().url();
        if (url.includes("/auth/v1/"))
          return rota.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(SESSAO) });
        const dados = alvo.semObras && url.includes("/rest/v1/obras") ? [] : corpo(url);
        rota.fulfill({
          status: 200,
          contentType: "application/json",
          headers: { "content-range": `0-${dados.length}/${dados.length}` },
          body: JSON.stringify(dados),
        });
      });

      const pagina = await ctx.newPage();
      pagina.on("pageerror", (e) => erros.push(`${alvo.id} ${tema}: ${e.message}`));
      pagina.on("console", (m) => {
        if (m.type() === "error" && !/Failed to load resource|WebSocket|net::/.test(m.text()))
          erros.push(`${alvo.id} ${tema} [console] ${m.text().slice(0, 180)}`);
      });

      await pagina.addInitScript(
        ({ sessao, projeto, tema, estado }) => {
          localStorage.setItem(`sb-${projeto}-auth-token`, JSON.stringify(sessao));
          localStorage.setItem("estante:tema", tema);
          localStorage.setItem("estante:guia-v1", "1");
          // `estante:`, e NÃO `estanty:`. A chave real está em
          // `lib/apresentacao.js` (CHAVE_JA_ENTROU) e sempre foi essa; o
          // harness escrevia a outra, então ela nunca casava e a
          // `PortaDeEntrada` mandava todo mundo para a Apresentação. As
          // fotos gravadas como "entrada" mostram a apresentação, e o
          // formulário de login nunca tinha sido fotografado — descoberto no
          // E11, ao pedir as três telas de entrada nas sete larguras.
          localStorage.setItem("estante:ja-entrou", "1");
          localStorage.setItem("estante:view", estado.viewMode || "lista");
          // `documentElement` pode ainda não existir quando o script de
          // inicialização roda; o `?.` evita o TypeError que aparecia em
          // toda captura sem quebrar nada (o `colorScheme` do contexto já
          // cobre o tema quando o atributo não chega a ser posto).
          document.documentElement?.setAttribute("data-theme", tema);
        },
        { sessao: SESSAO, projeto: PROJETO, tema, estado: alvo.estado }
      );

      for (const tela of TELAS) {
        await pagina.setViewportSize({ width: tela.w, height: tela.h });
        await pagina.goto(BASE, { waitUntil: "domcontentloaded" });
        await pagina.waitForTimeout(700);

        if (alvo.estado.secao === "perfil") {
          // As tres navegacoes do app levam ao mesmo lugar, e qual delas
          // existe depende da largura: BottomNav no celular, os botoes do
          // cabecalho na faixa do meio, o rail no PC. O harness tenta as
          // tres em ordem, e navega em vez de escrever na loja: assim a
          // foto prova que o caminho existe naquela largura.
          // O  é o MESMO nas duas navegações (de propósito: os
          // quatro destinos se chamam igual em todas). Então o seletor
          // precisa dizer QUAL barra, e a ordem tem de ser por
          // visibilidade — a primeira versão pegava sempre o item do
          // rail, que no celular está escondido, e o clique só dava
          // timeout em silêncio.
          const caminhos = [
            pagina.locator('.bnav-item[data-nav="perfil"]'),
            pagina.locator('.rail-item[data-nav="perfil"]'),
            pagina.locator('.masthead .logout-btn').filter({ hasText: /perfil/i }),
          ];
          let foi = false;
          for (const c of caminhos) {
            const alvoVisivel = c.first();
            if ((await c.count()) && (await alvoVisivel.isVisible().catch(() => false))) {
              await alvoVisivel.click({ timeout: 2500 }).catch(() => {});
              await pagina.waitForTimeout(900);
              if (await pagina.locator('.perfil-page').count()) { foi = true; break; }
            }
          }
          if (!foi) erros.push("perfil inalcancavel em " + tela.nome + " " + tema);
          await pagina.waitForTimeout(400);
        }

        // ---------- o aviso de versão nova é ruído do harness ----------
        // Ele cobre conteúdo nas fotos, mas NÃO se tira do DOM: ele é um
        // nó gerenciado pelo React, e arrancá-lo por fora derruba a
        // árvore inteira no próximo desenho — "Failed to execute
        // 'insertBefore'", e a foto sai em branco. Foi o que aconteceu, e
        // por vinte minutos pareceu um defeito do app.
        //
        // Uma folha de estilo injetada resolve sem tocar na árvore: o
        // React não gerencia CSS.
        await pagina.addStyleTag({ content: ".toast{display:none!important}" });

        const dir = join(SAIDA, tema, alvo.id);
        mkdirSync(dir, { recursive: true });
        await pagina.screenshot({ path: join(dir, `${tela.nome}.png`) });
      }

      await ctx.close();
    }
  }

  await navegador.close();
  writeFileSync(join(SAIDA, "erros.txt"), erros.join("\n") || "sem erros de console\n");
  console.log(
    erros.length
      ? `ERROS (${erros.length}):\n` + [...new Set(erros)].slice(0, 25).join("\n")
      : "sem erros de console"
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
