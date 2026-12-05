// ---------- Um caminho E2E: a fila offline, no navegador de verdade ----------
//
//     cd app-react && npx vite build && npx vite preview --port 4173 &
//     node ../docs/web/telas/e2e-fila.mjs
//
// Sai 0 se o caminho inteiro funcionou, 1 se qualquer passo falhou.
//
// ---------- por que UM caminho, e não uma suíte ----------
// Já existem nove arquivos de teste da fila (`fila-concorrente`,
// `fila-duas-abas`, `fila-falhas`, `fila-persistiu`, `fila-por-conta` e
// os outros) mais o `sw.test.js`. Eles são bons e cobrem a LÓGICA.
//
// O que nenhum deles cobre é o ambiente: os nove rodam em jsdom, que
// FINGE o `online`/`offline`, finge o service worker e finge o
// `localStorage` compartilhado entre abas. Um teste que finge as três
// coisas que a fila existe para atravessar prova a fila contra a
// imitação dela.
//
// Aqui é Chromium de verdade, `context.setOffline(true)` de verdade, e
// o evento `online` que o navegador emite sozinho ao religar — que é
// exatamente o gatilho do `useSync`. Um caminho verde vale mais que
// cinco instáveis: se este ficar intermitente, ele sai do CI.
//
// ---------- e por que ele não vira @playwright/test ----------
// Pelo mesmo motivo que o `varredura.mjs` explica: o Playwright são
// ~200 MB e NÃO é dependência do app. Um script `.mjs` com asserções à
// mão custa um `import` e roda em qualquer lugar; o runner traria
// configuração, relatório e um segundo jeito de escrever teste neste
// repositório, para um arquivo só.

import { abrirChromium, HOST, PROJETO, USER_ID, scriptDeSessao, paginaDeObras } from "./semear.mjs";

const BASE = process.env.BASE || "http://127.0.0.1:4173";
const PACIENCIA = Number(process.env.PACIENCIA || 15000);

const passos = [];
const ok = (o, detalhe) => passos.push({ o, deu: true, detalhe });
const falha = (o, detalhe) => passos.push({ o, deu: false, detalhe });

// ---------- a obra da isca ----------
// Uma só, e com `chapter` conhecido: o teste confere um número, e um
// número só é conferível quando se sabe qual era antes.
const OBRA = {
  id: "o1",
  user_id: USER_ID,
  name: "Berserk",
  tipo: "manga",
  status: "lendo",
  chapter: 374,
  last_chapter: 700,
  tags: ["seinen"],
  rating: 10,
  favorite: false,
  cover_url: null,
  link: "",
  serie: null,
  notes: "",
  updated_at: new Date().toISOString(),
  created_at: "2025-01-01T10:00:00.000Z",
  releituras: 0,
};

const PERFIL = {
  user_id: USER_ID,
  username: "pietro",
  display_name: "Pietro",
  bio: "",
  avatar_url: null,
  titulo: null,
  created_at: "2024-03-02T10:00:00.000Z",
};

async function main() {
  const navegador = await abrirChromium();
  const ctx = await navegador.newContext({ viewport: { width: 1280, height: 900 } });

  // ---------- o que o servidor de mentira recebeu ----------
  // É a única evidência que importa no fim: não basta a tela mostrar
  // 375, o banco tem de ter sido avisado. Toda escrita é anotada aqui.
  const escritas = [];

  await ctx.route(`${HOST}/**`, async (rota) => {
    const req = rota.request();
    const url = req.url();
    const metodo = req.method();

    if (url.includes("/auth/v1/")) {
      return rota.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ user: { id: USER_ID } }),
      });
    }

    if (metodo !== "GET" && metodo !== "OPTIONS") {
      let corpo = null;
      try {
        corpo = JSON.parse(req.postData() || "null");
      } catch {
        /* corpo não-JSON não interessa: o que se mede é o PATCH da obra */
      }
      escritas.push({ metodo, url, corpo });
    }

    const p = url.split("/rest/v1/")[1] || "";
    const tabela = p.split("?")[0];
    const dados = tabela === "obras" ? paginaDeObras([OBRA], url) : tabela === "perfis" ? [PERFIL] : [];
    rota.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "content-range": `0-${dados.length}/${dados.length}` },
      body: JSON.stringify(dados),
    });
  });

  const pagina = await ctx.newPage();
  const errosDePagina = [];
  pagina.on("pageerror", (e) => errosDePagina.push(e.message));

  await pagina.addInitScript(...scriptDeSessao());

  try {
    // ---------- 1. entrar ----------
    await pagina.goto(BASE, { waitUntil: "domcontentloaded" });
    const berserk = pagina.getByText("Berserk").first();
    await berserk.waitFor({ timeout: PACIENCIA });
    ok("entrou e a estante carregou");

    const mais = pagina.getByLabel("Aumentar").first();
    await mais.waitFor({ timeout: PACIENCIA });

    // A contagem de escritas ANTES de desligar. Sem esta linha, um PATCH
    // que a carga da tela tivesse feito contaria como se fosse o nosso.
    const antes = escritas.length;

    // ---------- 2. desligar a rede ----------
    // `setOffline` do contexto, e não um `navigator.onLine` remendado: é
    // o navegador que passa a recusar a conexão, e é ele que emite
    // `offline` e depois `online`. É a diferença entre este arquivo e os
    // nove que rodam em jsdom.
    await ctx.setOffline(true);
    await pagina.waitForFunction(() => navigator.onLine === false, null, {
      timeout: PACIENCIA,
    });
    ok("a rede caiu, e a página sabe disso");

    // ---------- 3. marcar o capítulo sem rede ----------
    await mais.click();

    // A fila é `sync:fila:<userId>` no localStorage — ver src/lib/fila.js,
    // e a gaveta é POR CONTA de propósito.
    const naFila = await pagina.waitForFunction(
      (dono) => {
        const cru = localStorage.getItem(`sync:fila:${dono}`);
        if (!cru) return null;
        const fila = JSON.parse(cru);
        return Array.isArray(fila) && fila.length ? fila.length : null;
      },
      USER_ID,
      { timeout: PACIENCIA }
    );
    ok("a marcação entrou na fila", `${await naFila.jsonValue()} operação(ões)`);

    // ---------- a metade que costuma passar despercebida ----------
    // Uma fila que enfileira E manda não é uma fila. O que se afirma é
    // sobre `obras`, que é o que a fila carrega.
    //
    // ---------- e por que NÃO é "nenhuma escrita" ----------
    // Duas razões, e as duas foram descobertas rodando isto.
    //
    // 1. O `route()` do Playwright atende ANTES da pilha de rede, então
    //    `setOffline(true)` não barra um pedido interceptado. Aqui,
    //    "offline" é o que o app vê pelo `navigator.onLine` — que é
    //    justamente o que o `estaOffline()` do lib/fila.js consulta —,
    //    e não uma tomada arrancada. Afirmar "nada saiu" mediria o
    //    dublê, não o app.
    //
    // 2. A meta semanal (`metas`) sai mesmo, e é DE PROPÓSITO: o
    //    `empurrarMeta` do estanteSlice.js engole a falha com um
    //    `.catch(() => {})`, e o comentário de lá diz por quê — o valor
    //    é um `upsert` absoluto, então a próxima gravação que der certo
    //    corrige sozinha. Não é a fila, e não é defeito.
    const vazaram = escritas.slice(antes).filter((e) => e.url.includes("/rest/v1/obras"));
    if (vazaram.length) {
      falha("nenhuma escrita em `obras` sai com a rede desligada", JSON.stringify(vazaram).slice(0, 400));
    } else {
      ok("nenhuma escrita em `obras` saiu com a rede desligada");
    }

    // ---------- 4. religar ----------
    await ctx.setOffline(false);
    // O evento `online` é o gatilho do `useSync`. O navegador o emite
    // sozinho ao religar; forçá-lo à mão testaria o nosso `dispatchEvent`
    // em vez do comportamento real, então aqui só se espera.
    await pagina.waitForFunction(() => navigator.onLine === true, null, {
      timeout: PACIENCIA,
    });
    ok("a rede voltou");

    // ---------- 5. conferir que SUBIU ----------
    // A fila esvaziar é necessário e não é suficiente: ela também
    // esvazia quando alguém a descarta. O que prova é a escrita ter
    // chegado ao servidor com o capítulo certo.
    await pagina.waitForFunction(
      (dono) => {
        const cru = localStorage.getItem(`sync:fila:${dono}`);
        if (!cru) return true;
        const fila = JSON.parse(cru);
        return Array.isArray(fila) && fila.length === 0;
      },
      USER_ID,
      { timeout: PACIENCIA }
    );
    ok("a fila esvaziou");

    const novas = escritas.slice(antes);
    const subiu = novas.find(
      (e) =>
        e.url.includes("/rest/v1/obras") &&
        e.corpo &&
        Number(e.corpo.chapter) === OBRA.chapter + 1
    );
    if (subiu) {
      ok("o capítulo subiu para o servidor", `${subiu.metodo} chapter=${subiu.corpo.chapter}`);
    } else {
      falha(
        "o capítulo subiu para o servidor",
        `nenhuma escrita com chapter=${OBRA.chapter + 1}; vieram: ` +
          (novas.map((e) => `${e.metodo} ${JSON.stringify(e.corpo)?.slice(0, 90)}`).join(" | ") ||
            "nenhuma")
      );
    }

    // ---------- 6. e a tela conta a mesma história ----------
    // Sem isto, o teste aprovaria um app que manda o número certo para o
    // servidor e mostra outro para a pessoa.
    const texto = await pagina.locator("body").innerText();
    if (texto.includes(String(OBRA.chapter + 1))) ok("a tela mostra o capítulo novo");
    else falha("a tela mostra o capítulo novo", `não achei "${OBRA.chapter + 1}" na página`);
  } catch (e) {
    falha("o caminho até o fim", String(e.message || e).split("\n")[0].slice(0, 200));
  }

  if (errosDePagina.length) {
    falha("nenhum erro de JavaScript na página", errosDePagina.slice(0, 3).join(" | "));
  }

  await ctx.close();
  await navegador.close();

  console.log(`\n---------- a fila offline, no Chromium (${PROJETO}) ----------`);
  for (const p of passos) {
    console.log(`  [${p.deu ? "  ok  " : " FALHA"}] ${p.o}${p.detalhe ? ` — ${p.detalhe}` : ""}`);
  }
  const ruins = passos.filter((p) => !p.deu);
  console.log(`\n${passos.length} passo(s) · ${ruins.length} falha(s)`);
  process.exit(ruins.length ? 1 : 0);
}

await main();
