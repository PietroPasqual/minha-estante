// ---------- Os percursos da descoberta, no app de verdade ----------
// Encontrar, conhecer e adicionar uma obra é um caminho que atravessa
// quatro telas, três fontes de dados e a fila do offline. Teste de
// unidade não vê esse caminho inteiro: ele vê cada peça isolada, com as
// outras dubladas. Este arquivo percorre o caminho no Chromium, no app
// construído, clicando nos botões que a pessoa clica.
//
// O que ele NÃO é: um segundo conjunto de testes. Os 4.800 do `vitest`
// continuam sendo a rede de segurança do dia a dia — rápidos, rodados a
// cada mudança. Este aqui é a conferência de integração, para rodar
// antes de entregar um pedaço grande da descoberta.
//
// Como rodar (do `app-react`):
//
//   VITE_SUPABASE_URL=https://estanty-demo.supabase.co \
//     VITE_SUPABASE_ANON_KEY=demo npx vite build
//   npx vite preview --port 4173 --host 127.0.0.1 &
//   node ../docs/web/telas/percursos-descoberta.mjs
//
// Sai 0 com tudo verde e 1 na primeira falha de percurso. As fotos vão
// para /tmp — elas são prova de uma execução, não arquivo do projeto.
//
// A URL do Supabase precisa ser a `estanty-demo` do comando acima: é ela
// que as rotas interceptam, e é dela que sai o nome da chave de sessão
// no `localStorage`.

// ---------- os dublês ----------
// Supabase, AniList e MangaDex respondem daqui. Nada sai para a
// internet: o que não está dublado é respondido vazio, para uma chamada
// esquecida aparecer como lista vazia e não como teste lento.
import { chromium } from "/opt/node22/lib/node_modules/playwright/index.mjs";
import { existsSync } from "node:fs";

const HOST = "https://estanty-demo.supabase.co";
const ALVO = process.env.VARREDURA_URL || "http://127.0.0.1:4173";
const PASTA = process.env.PERCURSOS_FOTOS || "/tmp/percursos-descoberta";

const AGORA = Math.floor(Date.now() / 1000);
const sessaoDe = (id, nome) => ({
  access_token: `t-${id}`, token_type: "bearer", expires_in: 3600, expires_at: AGORA + 3600,
  refresh_token: `r-${id}`,
  user: { id, aud: "authenticated", role: "authenticated", email: `${id}@x.test`,
    created_at: "2024-03-02T10:00:00.000Z", app_metadata: {}, user_metadata: { display_name: nome } },
});

const capa = (n) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1800"><rect width="1200" height="1800" fill="hsl(${n * 47},55%,42%)"/></svg>`)}`;

const obraDe = (id, nome, extra = {}) => ({
  id, user_id: "u1", name: nome, tipo: "manga", status: "lendo", chapter: 10, last_chapter: null,
  cover_url: capa(1), midia_id: null, tags: [], favorite: false, rating: null,
  updated_at: "2026-09-01T10:00:00.000Z", created_at: "2026-01-01T10:00:00.000Z", ...extra,
});

const alMedia = (id, nome, extra = {}) => ({
  id, idMal: null, title: { english: nome, romaji: nome, native: nome }, synonyms: [],
  chapters: 100 + id, episodes: null, duration: null, status: "RELEASING",
  coverImage: { large: capa(id), extraLarge: capa(id) },
  genres: ["Fantasy", "Action"], description: "Uma obra sobre gente que não desiste.",
  season: "SUMMER", seasonYear: 2000 + id, startDate: { year: 2000 + id },
  averageScore: 70 + id, isAdult: false, ...extra,
});
const alPagina = (nomes) => ({
  data: { Page: { media: nomes.map((n, i) => alMedia(i + 1, n)) } },
});

const CHROME = "/opt/pw-browsers/chromium-1194/chrome-linux/chrome";
const abrirNavegador = () => chromium.launch(existsSync(CHROME) ? { executablePath: CHROME } : {});

/**
 * Um contexto autenticado com o Supabase e o AniList dublados.
 * `resposta(url, req)` pode devolver `undefined` para cair no padrão.
 */
async function contexto(nav, {
  w = 390, h = 844, tema = "light", sessao = sessaoDe("u1", "Pietro"),
  obras = [], emAlta = [], populares = [], anilist = () => alPagina([]),
  resposta = () => undefined, chamadas = null, atrasoAniList = () => 0,
} = {}) {
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, colorScheme: tema });

  await ctx.route(`${HOST}/**`, async (r) => {
    const req = r.request();
    const u = req.url();
    if (chamadas) chamadas.push(`${req.method()} ${u.replace(HOST, "")}`);

    const propria = await resposta(u, req);
    if (propria !== undefined) return r.fulfill(propria);

    let d = [];
    if (u.includes("/auth/v1/")) d = sessao;
    else if (u.includes("/functions/v1/")) d = { data: [] };
    else if (u.includes("/rpc/em_alta_agora")) d = emAlta;
    else if (u.includes("/rpc/populares_de_sempre")) d = populares;
    else if (u.includes("/rest/v1/obras") && req.method() === "POST") {
      // `.single()` pede um objeto, e não uma lista.
      d = { ...JSON.parse(req.postData()), id: `nova-${Math.random().toString(36).slice(2, 7)}`,
        created_at: "2026-09-07T00:00:00.000Z", updated_at: "2026-09-07T00:00:00.000Z" };
    } else if (u.includes("/rest/v1/obras")) d = obras;
    else if (u.includes("/rest/v1/perfis")) d = [{ user_id: sessao.user.id, username: "p", share_enabled: true }];
    r.fulfill({ status: 200, contentType: "application/json",
      headers: { "content-range": `0-0/${Array.isArray(d) ? d.length : 1}` }, body: JSON.stringify(d) });
  });

  await ctx.route("https://graphql.anilist.co/**", async (r) => {
    const corpo = JSON.parse(r.request().postData() || "{}");
    const espera = atrasoAniList(corpo);
    if (espera) await new Promise((ok) => setTimeout(ok, espera));
    const resp = anilist(corpo);
    if (resp && resp.status) return r.fulfill(resp);
    r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(resp) });
  });
  // Nada mais sai para a internet.
  await ctx.route("https://**", (r) =>
    r.request().url().includes(HOST) || r.request().url().includes("anilist")
      ? r.fallback()
      : r.fulfill({ status: 200, contentType: "application/json", body: "{}" })
  );

  const p = await ctx.newPage();
  await p.addInitScript(({ s, t }) => {
    // O service worker do preview anuncia "nova versão" num toast que
    // fica por cima dos botões e intercepta os cliques. Ele não é o que
    // está sendo medido aqui.
    try {
      Object.defineProperty(navigator, "serviceWorker", {
        configurable: true,
        value: { register: () => new Promise(() => {}), getRegistrations: async () => [],
          addEventListener() {}, removeEventListener() {}, ready: new Promise(() => {}) },
      });
    } catch (e) { /* navegador que não deixa: segue sem */ }
    localStorage.setItem("sb-estanty-demo-auth-token", JSON.stringify(s));
    localStorage.setItem("estante:guia-v1", "1");
    document.documentElement?.setAttribute("data-theme", t);
  }, { s: sessao, t: tema });
  await p.goto(ALVO, { waitUntil: "networkidle" });
  return { ctx, p };
}

const emAltaTab = async (p) => {
  await p.getByRole("button", { name: /^Em alta$/i }).first().click();
  await p.waitForTimeout(700);
};

let falhas = 0;
const ok = (nome, condicao, extra = "") => {
  if (!condicao) falhas++;
  console.log(`${condicao ? "  ok  " : "FALHA "} ${nome}${extra ? ` — ${extra}` : ""}`);
};
const placar = () => {
  console.log(falhas ? `\n${falhas} FALHA(S)` : "\ntudo verde");
  return falhas;
};

import { mkdirSync } from "node:fs";

mkdirSync(PASTA, { recursive: true });
const nav = await abrirNavegador();

// ===================== percursos 1 a 5 =====================
{
const EM_ALTA = [
  { midia_id: "m1", titulo: "Berserk", capa_url: capa(1), tipo: "manga", n_pessoas: 12 },
  { midia_id: "m2", titulo: "Vinland Saga", capa_url: capa(3), tipo: "anime", n_pessoas: 7 },
  { midia_id: "m3", titulo: "Frieren", capa_url: capa(5), tipo: "anime", n_pessoas: 5 },
];
const POPULARES = [
  { midia_id: "p1", titulo: "One Piece", capa_url: capa(6), tipo: "manga", n_pessoas: 34, total: 1140 },
  { midia_id: "p2", titulo: "Solo Leveling", capa_url: capa(7), tipo: "manga", n_pessoas: 20, total: 179 },
];
// A estante tem One Piece (para a jornada 2) e mais algumas para a
// página rolar de verdade.
const OBRAS = [
  obraDe("o1", "One Piece", { chapter: 900, midia_id: "p1" }),
  obraDe("o2", "Chainsaw Man"),
  obraDe("o3", "Dandadan"),
];

// ---------- 1. Em alta: ficha, adicionar e voltar ao lugar ----------
{
  console.log("\n[1] Em alta: abrir ficha, adicionar e voltar à posição");
  const { ctx, p } = await contexto(nav, { emAlta: EM_ALTA, populares: POPULARES, obras: OBRAS,
    anilist: () => alPagina([]) });
  await emAltaTab(p);

  // ---------- rolar até a LINHA, e não até um número ----------
  // Era `scrollTo(0, 260)`, escolhido quando a seção tinha essa altura.
  // Duas coisas quebram um número fixo aqui: se a página encurtar, o
  // navegador limita a rolagem e a conferência passa sem ter rolado
  // nada; se ela crescer, os 260 podem deixar a linha DEBAixo do
  // cabeçalho preso — e aí quem rola é o Playwright, ao preparar o
  // clique, e não o app. As duas já aconteceram nesta seção.
  //
  // Pedir a posição da própria linha resolve os dois: ela fica no meio
  // da janela, longe do cabeçalho, e o que sobra de diferença depois só
  // pode ser coisa do app.
  await p.evaluate(() => {
    const b = document.querySelector('[aria-label="Ver a ficha de Berserk"]');
    const alvo = b.getBoundingClientRect().top + window.scrollY;
    const teto = document.documentElement.scrollHeight - window.innerHeight;
    // 200px abaixo do topo da janela: fora do alcance do cabeçalho
    // preso, e ainda assim com a página rolada de verdade.
    window.scrollTo(0, Math.min(teto, Math.max(0, alvo - 200)));
  });
  await p.waitForTimeout(200);
  const antes = await p.evaluate(() => window.scrollY);
  ok("a página tem o que rolar para a conferência valer", antes > 40, `scrollY ${antes}`);

  await p.getByRole("button", { name: "Ver a ficha de Berserk" }).click();
  await p.waitForTimeout(500);
  ok("a ficha abre", (await p.locator(".ficha-midia").count()) === 1);
  ok("a ficha traz o título", (await p.locator(".ficha-midia").innerText()).includes("Berserk"));

  await p.locator(".ficha-add").click();
  await p.waitForTimeout(700);
  const aviso = await p.locator(".toast").first().innerText().catch(() => "");
  ok("o aviso confirma a adição", /Adicionado em Começar/i.test(aviso), JSON.stringify(aviso));

  await p.keyboard.press("Escape");
  await p.waitForTimeout(400);
  ok("a ficha fecha", (await p.locator(".ficha-midia").count()) === 0);
  const depois = await p.evaluate(() => window.scrollY);
  ok("a página volta à posição de antes", Math.abs(depois - antes) <= 2, `${antes} → ${depois}`);
  ok("continua em Em alta", (await p.locator(".em-alta").count()) > 0);
  await p.screenshot({ path: `${PASTA}/e2e-1-volta.png` });
  await ctx.close();
}

// ---------- 2. Populares: reconhecer e abrir o registro certo ----------
{
  console.log("\n[2] Populares: reconhecer a obra e abrir o registro certo");
  const { ctx, p } = await contexto(nav, { emAlta: EM_ALTA, populares: POPULARES, obras: OBRAS });
  await emAltaTab(p);

  ok("a que já tem oferece abrir",
    (await p.getByRole("button", { name: "Abrir One Piece na minha estante" }).count()) === 1);
  ok("a que não tem oferece adicionar",
    (await p.getByRole("button", { name: "Adicionar Solo Leveling em Começar" }).count()) === 1);

  await p.getByRole("button", { name: "Abrir One Piece na minha estante" }).click();
  await p.waitForTimeout(700);
  const nome = await p.locator("#f-name").inputValue().catch(() => "");
  ok("abre o registro daquela obra", nome === "One Piece", JSON.stringify(nome));
  const cap = await p.locator("#f-chap").inputValue().catch(() => "");
  ok("com o progresso que a pessoa tinha", cap === "900", JSON.stringify(cap));
  await ctx.close();
}

// ---------- 3. Busca local leva o termo ao catálogo ----------
{
  console.log("\n[3] Busca local → catálogo → filtro → ficha → adicionar");
  const { ctx, p } = await contexto(nav, { emAlta: EM_ALTA, populares: POPULARES, obras: OBRAS,
    anilist: () => alPagina(["Frieren", "Fumetsu no Anata e", "Bocchi the Rock"]) });
  // A busca da estante mora NA estante: é lá que a lupa aparece.
  await p.waitForTimeout(500);
  await p.getByRole("button", { name: "Buscar" }).first().click();
  await p.waitForTimeout(400);
  // Com resultados na estante, o atalho é o caminho SECUNDÁRIO.
  await p.locator(".busca-camada-input").fill("one");
  await p.waitForTimeout(500);
  ok("com resultado na estante, o catálogo é o caminho secundário",
    (await p.locator(".busca-camada-catalogo").count()) === 1);

  // Sem resultado, ele é o principal — e não um "limpar a busca".
  await p.locator(".busca-camada-input").fill("frieren");
  await p.waitForTimeout(500);
  const atalho = p.getByRole("button", { name: /no catálogo/ });
  ok("sem resultado na estante, o catálogo é o próximo passo", (await atalho.count()) === 1,
    await atalho.innerText().catch(() => "sem botão"));
  await atalho.click();
  await p.waitForTimeout(1800);

  ok("o termo chega ao catálogo", (await p.locator(".bcat-input").inputValue()) === "frieren");
  const achados = await p.locator(".bcat-item").count();
  ok("com resultados", achados > 0, `${achados} itens`);

  const chips = await p.locator(".bcat-genero-filtro").count();
  if (chips > 0) {
    await p.locator(".bcat-genero-filtro").first().click();
    await p.waitForTimeout(300);
    ok("o filtro de gênero recorta a lista", (await p.locator(".bcat-item").count()) > 0);
    ok("e diz o alcance do recorte", (await p.locator(".bcat-alcance").count()) === 1);
    await p.locator(".bcat-genero-filtro").first().click();
    await p.waitForTimeout(300);
  } else ok("o filtro de gênero aparece", false, "nenhum chip");

  await p.locator(".bcat-abrir").first().click();
  await p.waitForTimeout(600);
  ok("a ficha do resultado abre", (await p.locator(".ficha-midia").count()) === 1);
  await p.locator(".ficha-add").click();
  await p.waitForTimeout(800);
  const aviso = await p.locator(".toast").first().innerText().catch(() => "");
  ok("adicionar pela ficha do catálogo funciona", /Adicionado em Começar/i.test(aviso), JSON.stringify(aviso));
  await p.screenshot({ path: `${PASTA}/e2e-3-catalogo.png`, fullPage: true });
  await ctx.close();
}

// ---------- 4. Troca rápida de termo e de tipo ----------
{
  console.log("\n[4] Catálogo: trocar termo e tipo rápido, e receber o mais recente");
  const { ctx, p } = await contexto(nav, {
    emAlta: EM_ALTA, populares: POPULARES, obras: OBRAS,
    // A primeira pergunta demora; a segunda responde na hora. Sem
    // descarte da resposta velha, a lista termina com "antiga".
    atrasoAniList: (corpo) => (String(corpo.variables && corpo.variables.q).includes("antiga") ? 1500 : 0),
    anilist: (corpo) => {
      const q = String((corpo.variables && (corpo.variables.q || corpo.variables.g)) || "");
      return alPagina([`Resultado de ${q}`, `Outro de ${q}`]);
    },
  });
  await emAltaTab(p);

  await p.locator(".bcat-input").fill("antiga");
  await p.waitForTimeout(700); // passa do debounce, a consulta lenta sai
  await p.locator(".bcat-input").fill("nova");
  await p.waitForTimeout(2500);

  const titulos = await p.locator(".bcat-nome").allInnerTexts();
  ok("a lista mostra o termo mais recente", titulos.some((t) => t.includes("nova")), titulos.join(" | "));
  ok("e nada do termo antigo", !titulos.some((t) => t.includes("antiga")), titulos.join(" | "));

  // E a troca de tipo repete a pergunta com o tipo novo.
  await p.getByRole("button", { name: /Anime/ }).first().click();
  await p.waitForTimeout(1600);
  const depois = await p.locator(".bcat-nome").allInnerTexts();
  ok("trocar o tipo refaz a busca", depois.length > 0, depois.join(" | "));
  await ctx.close();
}

// ---------- 5. Sem correspondência: cadastro manual com o termo ----------
{
  console.log("\n[5] Catálogo sem resultado: cadastrar à mão com o termo");
  const { ctx, p } = await contexto(nav, { emAlta: EM_ALTA, populares: POPULARES, obras: OBRAS,
    anilist: () => alPagina([]) });
  await emAltaTab(p);

  await p.locator(".bcat-input").fill("obra que nao existe");
  await p.waitForTimeout(2200);
  const vazio = await p.locator("#app-view").innerText();
  ok("diz que não achou", /Nada como/i.test(vazio));

  await p.getByRole("button", { name: /Cadastrar à mão/i }).click();
  await p.waitForTimeout(700);
  const nome = await p.locator("#f-name").inputValue().catch(() => "");
  ok("o formulário abre com o termo digitado", nome === "obra que nao existe", JSON.stringify(nome));
  await p.screenshot({ path: `${PASTA}/e2e-5-cadastro.png` });
  await ctx.close();
}
}

// ===================== percursos 6 a 10 =====================
{
const EM_ALTA = [
  { midia_id: "m1", titulo: "Berserk", capa_url: capa(1), tipo: "manga", n_pessoas: 12 },
];
const POPULARES = [
  { midia_id: "p1", titulo: "One Piece", capa_url: capa(6), tipo: "manga", n_pessoas: 34, total: 1140 },
];
// Estante com três de Fantasia avaliadas: base para o "Para você".
const ESTANTE = [
  obraDe("o1", "Da estante 1", { tags: ["Fantasia"], rating: 9 }),
  obraDe("o2", "Da estante 2", { tags: ["Fantasia"], rating: 8 }),
  obraDe("o3", "Da estante 3", { tags: ["Fantasia"], rating: 10 }),
];
const SUGESTOES = alPagina(["Kagurabachi", "Sakamoto Days", "Dandadan"]);

// ---------- 6. Para você ----------
{
  console.log("\n[6] Para você: justificativa, dispensar, desfazer, adicionar");
  const { ctx, p } = await contexto(nav, { emAlta: EM_ALTA, populares: POPULARES, obras: ESTANTE,
    anilist: () => SUGESTOES });
  await emAltaTab(p);
  await p.waitForTimeout(800);

  ok("a lista aparece", (await p.locator(".pv-item").count()) > 0);
  ok("com a justificativa da regra",
    (await p.locator(".pv-motivo").first().innerText()) === "Porque você avaliou bem obras de Fantasia");

  const primeiro = await p.locator(".pv-nome").first().innerText();
  await p.locator(".pv-dispensar").first().click();
  await p.waitForTimeout(400);
  ok("dispensar tira o card", !(await p.locator(".pv-nome").allInnerTexts()).includes(primeiro));
  const aviso = await p.locator(".toast").first().innerText();
  ok("o aviso oferece desfazer", /DESFAZER/i.test(aviso), JSON.stringify(aviso));
  await p.locator(".toast button").first().click();
  await p.waitForTimeout(500);
  ok("desfazer devolve o card", (await p.locator(".pv-nome").allInnerTexts()).includes(primeiro));

  await p.locator(".pv-add").first().click();
  await p.waitForTimeout(800);
  const aviso2 = await p.locator(".toast").first().innerText();
  ok("adicionar do Para você funciona", /Adicionado em Começar/i.test(aviso2), JSON.stringify(aviso2));
  await ctx.close();
}

// ---------- 7. Falhas: uma seção cai, as outras ficam ----------
{
  console.log("\n[7] Falhas: recuperar uma consulta sem apagar as demais");
  let quebrarSemana = true;
  const { ctx, p } = await contexto(nav, { populares: POPULARES, obras: ESTANTE,
    anilist: () => SUGESTOES,
    resposta: (u) => (quebrarSemana && u.includes("/rpc/em_alta_agora")
      ? { status: 500, contentType: "application/json", body: JSON.stringify({ message: "boom" }) }
      : undefined),
  });
  await emAltaTab(p);
  await p.waitForTimeout(900);

  const tela = await p.locator("#app-view").innerText();
  ok("a seção que caiu diz que caiu", /não foi possível carregar o que está em alta/i.test(tela));
  ok("as populares continuam", tela.includes("One Piece"));
  ok("o Para você continua", (await p.locator(".pv-item").count()) > 0);

  quebrarSemana = false;
  await p.getByRole("button", { name: "Tentar novamente" }).first().click();
  await p.waitForTimeout(1200);
  ok("tentar de novo recupera a seção", (await p.locator("#app-view").innerText()).includes("Berserk") === false,
    "sem dados de em alta neste contexto, basta sair do erro");
  ok("e o erro sai da tela",
    !/não foi possível carregar o que está em alta/i.test(await p.locator("#app-view").innerText()));
  await p.screenshot({ path: `${PASTA}/e2e-7-falha.png`, fullPage: true });
  await ctx.close();
}

// ---------- 8. Offline: salva no aparelho e sincroniza sem duplicar ----------
{
  console.log("\n[8] Offline: salvar no aparelho e sincronizar sem duplicar");
  const chamadas = [];
  let offline = true;
  // Um "banco" de mentira que GUARDA o que foi inserido: sem isso, a
  // releitura depois de sincronizar devolveria a estante vazia e o teste
  // não saberia dizer se a obra chegou ou sumiu.
  const servidor = [];
  const { ctx, p } = await contexto(nav, { emAlta: EM_ALTA, populares: POPULARES, obras: servidor, chamadas,
    anilist: () => alPagina([]),
    resposta: (u, req) => {
      if (!u.includes("/rest/v1/obras")) return undefined;
      if (req.method() === "POST") {
        if (offline)
          return { status: 503, contentType: "application/json", body: JSON.stringify({ message: "offline" }) };
        const corpo = JSON.parse(req.postData());
        const linhas = (Array.isArray(corpo) ? corpo : [corpo]).map((o) => ({
          created_at: "2026-09-07T00:00:00.000Z", updated_at: "2026-09-07T00:00:00.000Z", ...o,
          id: o.id || `nova-${servidor.length}`,
        }));
        // Chave duplicada não cria segunda cópia — como no banco de
        // verdade, que é o que impede a reentrega da fila de duplicar.
        for (const l of linhas) if (!servidor.some((s) => s.id === l.id)) servidor.push(l);
        return { status: 200, contentType: "application/json",
          headers: { "content-range": `0-0/${linhas.length}` },
          body: JSON.stringify(Array.isArray(corpo) ? linhas : linhas[0]) };
      }
      if (req.method() === "GET")
        return { status: 200, contentType: "application/json",
          headers: { "content-range": `0-0/${servidor.length}` }, body: JSON.stringify(servidor) };
      return undefined;
    },
  });
  await emAltaTab(p);

  await p.evaluate(() => {
    Object.defineProperty(navigator, "onLine", { value: false, configurable: true });
    window.dispatchEvent(new Event("offline"));
  });
  await p.getByRole("button", { name: "Adicionar Berserk em Começar" }).click();
  await p.waitForTimeout(900);
  const aviso = await p.locator(".toast").first().innerText();
  ok("o aviso diz que ficou no aparelho", /salvo no aparelho/i.test(aviso), JSON.stringify(aviso));
  ok("a obra já conta como sua",
    (await p.getByRole("button", { name: "Abrir Berserk na minha estante" }).count()) === 1);

  offline = false;
  await p.evaluate(() => {
    Object.defineProperty(navigator, "onLine", { value: true, configurable: true });
    window.dispatchEvent(new Event("online"));
  });
  await p.waitForTimeout(2500);

  const posts = chamadas.filter((c) => c.startsWith("POST /rest/v1/obras"));
  ok("a fila enviou a obra ao voltar a conexão", posts.length >= 1, `${posts.length} POST(s)`);
  await p.getByRole("button", { name: /^Estante$/i }).first().click();
  await p.waitForTimeout(800);
  // `innerText` devolve o texto JÁ transformado pelo CSS, e o item da
  // estante é `text-transform: uppercase`.
  const quantos = (await p.locator(".card-title, .lc-nome").allInnerTexts())
    .filter((t) => /berserk/i.test(t)).length;
  ok("a obra está na estante depois de sincronizar", quantos === 1, `${quantos} na tela`);
  ok("e a estante tem UMA Berserk, não duas", quantos <= 1, `${quantos} na tela`);
  await p.screenshot({ path: `${PASTA}/e2e-8-offline.png`, fullPage: true });
  await ctx.close();
}

// ---------- 9. Sessão: sair e trocar de conta ----------
{
  console.log("\n[9] Sessão: sair e trocar de conta sem levar o que era da outra");
  const { ctx, p } = await contexto(nav, { emAlta: EM_ALTA, populares: POPULARES, obras: ESTANTE,
    anilist: () => SUGESTOES });
  await emAltaTab(p);
  await p.waitForTimeout(800);
  await p.locator(".pv-dispensar").first().click();
  await p.waitForTimeout(400);

  const chaves = await p.evaluate(() => Object.keys(localStorage));
  ok("a preferência é guardada na conta", chaves.includes("descoberta:u1"), chaves.join(","));

  // Sair pela porta do app.
  await p.getByRole("button", { name: /^Perfil$/i }).first().click();
  await p.waitForTimeout(600);
  const config = p.locator(".perfil-tab", { hasText: "Configurações" }).first();
  await config.click();
  await p.waitForTimeout(500);
  await p.getByRole("button", { name: /Sair da conta/i }).click();
  await p.waitForTimeout(1200);

  const depois = await p.evaluate(() => Object.keys(localStorage));
  ok("o cache da conta sai do aparelho", !depois.some((k) => k.startsWith("cache:")), depois.join(","));

  await ctx.close();

  // Outra conta, mesmo aparelho: a gaveta é outra.
  const outra = await contexto(nav, { sessao: sessaoDe("u2", "Outra"), emAlta: EM_ALTA,
    populares: POPULARES, obras: [], anilist: () => SUGESTOES });
  await emAltaTab(outra.p);
  await outra.p.waitForTimeout(700);
  const tela = await outra.p.locator("#app-view").innerText();
  ok("a estante da outra conta não aparece", !tela.includes("Da estante 1"));
  ok("nem as recomendações personalizadas dela", /O que você quer ver por aqui/i.test(tela));
  await outra.ctx.close();
}

// ---------- 10. Teclado, foco, fechamento e rolagem ----------
{
  console.log("\n[10] Teclado, foco, fechamento e rolagem — celular, PC e temas");
  for (const [w, h, tema] of [[320, 568, "light"], [390, 844, "dark"], [1440, 900, "light"]]) {
    const { ctx, p } = await contexto(nav, { w, h, tema, emAlta: EM_ALTA, populares: POPULARES,
      obras: ESTANTE, anilist: () => SUGESTOES });
    await emAltaTab(p);
    await p.waitForTimeout(700);

    const larguras = await p.evaluate(() => ({
      doc: document.documentElement.scrollWidth, janela: innerWidth,
    }));
    ok(`[${tema} ${w}] a página não passa da janela`, larguras.doc <= larguras.janela + 1,
      JSON.stringify(larguras));

    // Abrir a ficha pelo teclado e voltar o foco ao fechar.
    const gatilho = p.getByRole("button", { name: "Ver a ficha de Berserk" });
    await gatilho.focus();
    await p.keyboard.press("Enter");
    await p.waitForTimeout(500);
    ok(`[${tema} ${w}] Enter abre a ficha`, (await p.locator(".ficha-midia").count()) === 1);
    const dentro = await p.evaluate(() => !!document.activeElement.closest(".ficha-midia, .modal, [role='dialog']"));
    ok(`[${tema} ${w}] o foco entra na ficha`, dentro);

    await p.keyboard.press("Escape");
    await p.waitForTimeout(400);
    ok(`[${tema} ${w}] Escape fecha`, (await p.locator(".ficha-midia").count()) === 0);
    const voltou = await p.evaluate(() =>
      (document.activeElement.getAttribute("aria-label") || "").includes("Ver a ficha de Berserk"));
    ok(`[${tema} ${w}] e o foco volta para onde estava`, voltou,
      await p.evaluate(() => document.activeElement.getAttribute("aria-label") || document.activeElement.tagName));

    await p.screenshot({ path: `${PASTA}/e2e-10-${tema}-${w}.png`, fullPage: w < 500 });
    await ctx.close();
  }
}
}

// ============ riscos de integração: consulta repetida, detalhe à toa,
// ============ paginação, unidade por tipo e o número da comunidade
{
// repetida, detalhe carregado à toa, limite de paginação, unidade por
// tipo, e o número da comunidade virando total oficial.


const EM_ALTA = [
  { midia_id: "m1", titulo: "Berserk", capa_url: capa(1), tipo: "manga", n_pessoas: 12 },
  { midia_id: "m2", titulo: "Frieren", capa_url: capa(3), tipo: "anime", n_pessoas: 7 },
];
const POPULARES = [
  { midia_id: "p1", titulo: "One Piece", capa_url: capa(6), tipo: "manga", n_pessoas: 34, total: 1140 },
];

// ---------- consulta repetida ao trocar de aba ----------
{
  console.log("\n[i] Ir e voltar de aba não repete as consultas da descoberta");
  const chamadas = [];
  const { ctx, p } = await contexto(nav, { emAlta: EM_ALTA, populares: POPULARES, obras: [], chamadas,
    anilist: () => alPagina([]) });
  await emAltaTab(p);
  const antes = chamadas.filter((c) => c.includes("/rpc/em_alta_agora")).length;

  await p.getByRole("button", { name: /^Estante$/i }).first().click();
  await p.waitForTimeout(500);
  await emAltaTab(p);
  await p.waitForTimeout(800);
  const depois = chamadas.filter((c) => c.includes("/rpc/em_alta_agora")).length;
  ok("a semana é perguntada uma vez por visita, e não mais", depois <= antes + 1, `${antes} → ${depois}`);
  await ctx.close();
}

// ---------- detalhe só quando se abre a ficha ----------
{
  console.log("\n[ii] O detalhe da obra só é buscado quando a ficha abre");
  const chamadas = [];
  const { ctx, p } = await contexto(nav, { emAlta: EM_ALTA, populares: POPULARES, obras: [], chamadas,
    anilist: () => alPagina([]) });
  await emAltaTab(p);
  const listar = () => chamadas.filter((c) => c.includes("/rest/v1/midias")).length;
  ok("listar não busca detalhe de ninguém", listar() === 0, `${listar()} consultas`);

  await p.getByRole("button", { name: "Ver a ficha de Berserk" }).click();
  await p.waitForTimeout(700);
  const uma = listar();
  ok("abrir a ficha busca o detalhe daquela obra", uma === 1, `${uma} consultas`);

  await p.keyboard.press("Escape");
  await p.waitForTimeout(400);
  await p.getByRole("button", { name: "Ver a ficha de Berserk" }).click();
  await p.waitForTimeout(700);
  ok("reabrir a mesma ficha não pergunta de novo", listar() === uma, `${listar()} consultas`);
  await ctx.close();
}

// ---------- limite de paginação da busca ----------
{
  console.log("\n[iii] A busca no catálogo pede mais em vez de fingir uma página 2");
  const pedidos = [];
  const { ctx, p } = await contexto(nav, { emAlta: EM_ALTA, populares: POPULARES, obras: [],
    anilist: (corpo) => {
      const n = (corpo.variables && corpo.variables.n) || 0;
      pedidos.push(n);
      return { data: { Page: { media: Array.from({ length: n }, (_, i) => alMedia(i + 1, `Achado ${i + 1}`)) } } };
    },
  });
  await emAltaTab(p);
  await p.locator(".bcat-input").fill("qualquer coisa");
  await p.waitForTimeout(2000);
  const primeiro = await p.locator(".bcat-item").count();
  ok("a primeira leva é curta", primeiro > 0 && primeiro <= 12, `${primeiro} itens, pedido n=${pedidos[0]}`);

  const mais = p.locator(".bcat-vermais");
  if (await mais.count()) {
    await mais.first().click();
    await p.waitForTimeout(2000);
    const segundo = await p.locator(".bcat-item").count();
    ok("ver mais aumenta o pedido, sem repetir os de cima", segundo > primeiro,
      `${primeiro} → ${segundo}, pedidos ${pedidos.join(",")}`);
    ok("e o pedido tem teto", Math.max(...pedidos) <= 36, `maior pedido: ${Math.max(...pedidos)}`);
  } else ok("existe o 'ver mais'", false);
  await ctx.close();
}

// ---------- unidade certa por tipo ----------
{
  console.log("\n[iv] Cada tipo com a sua unidade");
  const { ctx, p } = await contexto(nav, { emAlta: EM_ALTA, populares: POPULARES, obras: [],
    anilist: () => alPagina([]),
    resposta: (u) => u.includes("/rest/v1/midias")
      ? { status: 200, contentType: "application/json", headers: { "content-range": "0-0/1" },
          body: JSON.stringify({ id: "m2", titulo: "Frieren", tipo: "anime", capa_url: null,
            total: 28, ano: 2023, sinopse: "Uma maga elfa.", generos: ["Fantasy"], adulto: false }) }
      : undefined,
  });
  await emAltaTab(p);
  await p.getByRole("button", { name: "Ver a ficha de Frieren" }).click();
  await p.waitForTimeout(900);
  const ficha = await p.locator(".ficha-midia").innerText();
  ok("anime conta em episódios", /\b28 ep\./i.test(ficha), ficha.split("\n").slice(0, 4).join(" | "));
  ok("e não em capítulos", !/28 cap\./i.test(ficha));
  await p.keyboard.press("Escape");
  await p.waitForTimeout(400);
  const tira = await p.locator(".populares").innerText();
  ok("o mangá das populares conta em capítulos", /cap\./i.test(tira), tira.replace(/\n/g, " | ").slice(0, 120));
  await ctx.close();
}

// ---------- o número da comunidade não vira total oficial ----------
{
  console.log("\n[v] A mediana da comunidade não entra como total da obra");
  let enviado = null;
  const { ctx, p } = await contexto(nav, { emAlta: [], populares: POPULARES, obras: [],
    anilist: () => alPagina([]),
    resposta: (u, req) => {
      if (u.includes("/rest/v1/obras") && req.method() === "POST") {
        enviado = JSON.parse(req.postData());
        return { status: 200, contentType: "application/json",
          body: JSON.stringify({ ...enviado, id: "nova", created_at: "2026-09-07T00:00:00.000Z", updated_at: "2026-09-07T00:00:00.000Z" }) };
      }
      return undefined;
    },
  });
  await emAltaTab(p);
  await p.getByRole("button", { name: "Adicionar One Piece em Começar" }).click();
  await p.waitForTimeout(900);
  ok("a obra é criada", !!enviado, JSON.stringify(enviado));
  ok("sem total oficial vindo da tira", !enviado || enviado.last_chapter == null,
    JSON.stringify(enviado && enviado.last_chapter));
  ok("e o progresso começa em zero", !enviado || enviado.chapter === 0);
  ok("com o vínculo do catálogo", !enviado || enviado.midia_id === "p1");
  await ctx.close();
}

// ---------- o resto do app continua de pé ----------
{
  console.log("\n[vi] Cadastro, progresso e navegação continuam funcionando");
  const servidor = [obraDe("o1", "Vinland Saga", { chapter: 12 })];
  const { ctx, p } = await contexto(nav, { emAlta: EM_ALTA, populares: POPULARES, obras: servidor,
    anilist: () => alPagina([]),
    resposta: (u, req) => {
      if (u.includes("/rest/v1/obras") && req.method() === "PATCH") {
        const corpo = JSON.parse(req.postData());
        Object.assign(servidor[0], corpo);
        return { status: 200, contentType: "application/json", body: JSON.stringify([servidor[0]]) };
      }
      return undefined;
    },
  });
  await p.waitForTimeout(700);
  ok("a estante lista a obra", /vinland/i.test(await p.locator("#app-view").innerText()));

  // +1 capítulo pelo botão da lista
  const mais = p.getByRole("button", { name: "Aumentar" }).first();
  if (await mais.count()) {
    await mais.click();
    await p.waitForTimeout(900);
    ok("marcar +1 capítulo grava", servidor[0].chapter === 13, `chapter=${servidor[0].chapter}`);
  } else ok("existe o +1 na lista", false);

  for (const aba of ["Social", "Perfil", "Em alta", "Estante"]) {
    await p.getByRole("button", { name: new RegExp(`^${aba}$`, "i") }).first().click();
    await p.waitForTimeout(500);
    ok(`navegar para ${aba} não quebra`, (await p.locator("#app-view").count()) === 1);
  }
  await p.screenshot({ path: `${PASTA}/e2e-vi-navegacao.png` });
  await ctx.close();
}
}

await nav.close();
console.log(`\nfotos em ${PASTA}`);
process.exit(placar() ? 1 : 0);
