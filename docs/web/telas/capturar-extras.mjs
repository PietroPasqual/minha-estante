// As telas que faltavam: entrada, apresentação, social, chat, paisagem
// baixa, a sessão de leitura, a coluna de contexto e a pasta no monitor
// grande.
//
// Roda contra o `dist` servido em 127.0.0.1:4173, com o app construído
// com credenciais de demonstração (`VITE_SUPABASE_URL` apontando para um
// host que este arquivo intercepta). Ver o `README.md` ao lado.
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
import { mkdirSync } from "node:fs";

const AGORA = Math.floor(Date.now() / 1000);
const SESSAO = { access_token: "t", token_type: "bearer", expires_in: 3600, expires_at: AGORA + 3600, refresh_token: "r",
  user: { id: "u1", aud: "authenticated", role: "authenticated", email: "leitor@x.test", created_at: "2024-03-02T10:00:00.000Z", app_metadata: {}, user_metadata: { display_name: "Pietro" } } };
const HOST = "https://estanty-demo.supabase.co";
const capa = (n) => `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="200" height="300"><rect width="200" height="300" fill="hsl(${n*47},55%,42%)"/></svg>`)}`;
const NOMES = ["Berserk","Vinland Saga","Frieren","Vagabond","Chainsaw Man","Punpun","Steins;Gate","Mob Psycho"];
const OBRAS = NOMES.map((name, i) => ({
  id: `o${i}`, user_id: "u1", name, tipo: i > 5 ? "anime" : "manga", status: i % 4 === 3 ? "comecar" : "lendo",
  chapter: 10 + i * 7, last_chapter: 100 + i, tags: ["seinen"], rating: 8, favorite: i % 3 === 0,
  cover_url: capa(i + 1), serie: i < 3 ? "Homem Aranha" : null, updated_at: new Date(Date.now() - i * 8e7).toISOString(),
  created_at: "2025-01-01T10:00:00.000Z", arquivada_em: null, releituras: 0,
}));
const AMIZADES = [
  { id: "a1", de: "u1", para: "u2", status: "aceita", created_at: "2025-06-01" },
  { id: "a2", de: "u1", para: "u3", status: "aceita", created_at: "2025-07-01" },
  { id: "a3", de: "u4", para: "u1", status: "pendente", created_at: "2026-09-01" },
];
const PERFIS = [
  { user_id: "u1", username: "pietro", display_name: "Pietro", share_enabled: true, titulo: "Colecionador", bio: "Leio de tudo." },
  { user_id: "u2", username: "ana", display_name: "Ana", share_enabled: true },
  { user_id: "u3", username: "bruno", display_name: "Bruno", share_enabled: true },
  { user_id: "u4", username: "carla", display_name: "Carla", share_enabled: true },
];
const corpo = (url) => {
  const p = url.split("/rest/v1/")[1] || "";
  if (p.startsWith("obras?") || p === "obras") return OBRAS;
  if (p.startsWith("perfis?")) return PERFIS;
  if (p.startsWith("amizades")) return AMIZADES;
  return [];
};

const ALVOS = [
  { id: "entrada", w: 360, h: 800, semSessao: true },
  { id: "entrada", w: 1440, h: 900, semSessao: true },
  { id: "social", w: 360, h: 800, nav: "social" },
  { id: "social", w: 1440, h: 900, nav: "social" },
  { id: "paisagem", w: 844, h: 390 },
  { id: "sessao", w: 360, h: 800, sessao: true },
  { id: "sessao", w: 1440, h: 900, sessao: true },
  { id: "chat", w: 360, h: 800, nav: "social", chat: true },
  { id: "chat", w: 1440, h: 900, nav: "social", chat: true },
  { id: "contexto", w: 1920, h: 1000 },
  { id: "pasta", w: 1920, h: 1000, pasta: true },
];

const erros = [];
const nav = await chromium.launch(CHROME_LOCAL);

for (const tema of ["light", "dark"]) {
  for (const a of ALVOS) {
    const ctx = await nav.newContext({ viewport: { width: a.w, height: a.h }, colorScheme: tema });
    await ctx.route(`${HOST}/**`, (r) => {
      const u = r.request().url();
      if (u.includes("/auth/v1/"))
        return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(a.semSessao ? { error: "no session" } : SESSAO) });
      const d = corpo(u);
      r.fulfill({ status: 200, contentType: "application/json", headers: { "content-range": `0-${d.length}/${d.length}` }, body: JSON.stringify(d) });
    });
    const p = await ctx.newPage();
    p.on("pageerror", (e) => erros.push(`${a.id} ${a.w} ${tema}: ${e.message.slice(0, 140)}`));
    await p.addInitScript(({ s, t, semSessao }) => {
      if (!semSessao) localStorage.setItem("sb-estanty-demo-auth-token", JSON.stringify(s));
      localStorage.setItem("estante:guia-v1", "1");
      // `estante:`, e NÃO `estanty:`. A chave real está em
      // `lib/apresentacao.js` (CHAVE_JA_ENTROU) e sempre foi essa; o
      // harness escrevia a outra, então ela nunca casava e a
      // `PortaDeEntrada` mandava todo mundo para a Apresentação. As
      // fotos gravadas como "entrada" mostram a apresentação, e o
      // formulário de login nunca tinha sido fotografado — descoberto no
      // E11, ao pedir as três telas de entrada nas sete larguras.
      localStorage.setItem("estante:ja-entrou", "1");
      document.documentElement?.setAttribute("data-theme", t);
    }, { s: SESSAO, t: tema, semSessao: !!a.semSessao });

    await p.goto("http://127.0.0.1:4173", { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(1000);
    await p.addStyleTag({ content: ".toast{display:none!important}" });

    if (a.nav) {
      const alvo = p.locator(a.w > 559 ? `.rail-item[data-nav="${a.nav}"]` : `.bnav-item[data-nav="${a.nav}"]`);
      if (await alvo.count()) await alvo.first().click().catch(() => {});
      else await p.locator(".masthead .logout-btn").filter({ hasText: /social/i }).first().click().catch(() => {});
      await p.waitForTimeout(1200);
    }

    if (a.chat) {
      // A porta do chat é o balão ao lado de cada amigo na `AmigosBar`,
      // e ele não tem texto nenhum — só `title`. Foi por isso que a
      // primeira tentativa (procurar um botão com "conversar" escrito)
      // não achou porta nenhuma. Se a barra não estiver na tela, a lista
      // de conversas serve igual.
      const balao = p.locator(".amigosbar .chatbtn, .conversa-item, .conversas button").first();
      if (await balao.count()) { await balao.click().catch(() => {}); await p.waitForTimeout(1200); }
      else erros.push(`chat: sem porta em ${a.w} ${tema}`);
      if (!(await p.locator(".chat, .conversa, .chat-painel").count()))
        erros.push(`chat não abriu em ${a.w} ${tema}`);
    }

    if (a.pasta) {
      const pasta = p.locator(".pasta-card, .pasta").first();
      if (await pasta.count()) { await pasta.click().catch(() => {}); await p.waitForTimeout(800); }
      else erros.push(`pasta: nenhuma pasta em ${a.w} ${tema}`);
    }

    if (a.sessao) {
      // Pela interface, como qualquer pessoa faria: o menu de ações do
      // primeiro card tem "Modo Foco".
      //
      // O `⋯` mora numa `.card-tools` com `pointer-events: none` até o
      // ponteiro entrar no card. Sem o `hover` antes, o clique espera
      // para sempre por um botão que está na tela e não recebe toque —
      // foi o segundo motivo de a primeira rodada não ter saído.
      const card = p.locator(".card").first();
      await card.hover().catch(() => {});
      await p.waitForTimeout(200);
      const menu = p.locator(".card [aria-label^='Mais ações']").first();
      if (await menu.count()) {
        await menu.click({ force: true }).catch(() => {});
        await p.waitForTimeout(300);
        const item = p.locator("button, [role=menuitem]").filter({ hasText: /modo foco|sess[ãa]o/i }).first();
        if (await item.count()) await item.click().catch(() => {});
        await p.waitForTimeout(1200);
      }
      if (!(await p.locator(".sessao-painel, .sessao-foco").count()))
        erros.push(`sessão não abriu em ${a.w} ${tema}`);
      await p.addStyleTag({ content: ".toast{display:none!important}" });
    }

    mkdirSync(`./extras/${tema}`, { recursive: true });
    await p.screenshot({ path: `./extras/${tema}/${a.id}-${a.w}x${a.h}.png` });
    await ctx.close();
  }
}
await nav.close();
console.log(erros.length ? "ERROS:\n" + [...new Set(erros)].join("\n") : "sem erros");
