// ---------- Capturas da personalização da estante ----------
// As mesmas regras do `capturar.mjs` ao lado: playwright do ambiente,
// Chromium já instalado, sessão semeada e TODA chamada REST
// interceptada. Nada sai da máquina, nenhum banco de verdade é tocado.
// Ele não entra no `package.json` — ver o cabeçalho do `capturar.mjs`.
//
// ---------- por que um harness separado ----------
// Porque o que precisa ser olhado aqui não é UMA tela em várias
// larguras: é a MESMA pessoa vista de três lugares diferentes (o perfil
// dela, o perfil que os amigos abrem, e a estante que o link público
// mostra), com a pergunta "a aparência é a mesma nos três, e o app de
// quem visita continua normal?".
//
// O `capturar.mjs` fotografa o app de UMA conta. Ensiná-lo a ser duas
// pessoas ao mesmo tempo estragaria o que ele faz bem.
//
// ---------- como rodar ----------
//   cd app-react
//   VITE_SUPABASE_URL=https://estanty-demo.supabase.co \
//   VITE_SUPABASE_ANON_KEY=chave-de-demonstracao npx vite build
//   npx http-server dist -p 4173 -s &
//   node ../docs/telas/capturar-aparencia.mjs
import { abrirChromium, HOST, PROJETO, SESSAO, scriptDeSessao, paginaDeObras } from "./semear.mjs";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const BASE = process.env.BASE || "http://127.0.0.1:4173";
const SAIDA = process.env.SAIDA || "./tiros-aparencia";

const capa = (n) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="300"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${n * 47},60%,45%)"/><stop offset="1" stop-color="hsl(${n * 47 + 40},55%,25%)"/></linearGradient></defs><rect width="200" height="300" fill="url(#g)"/><text x="100" y="160" font-family="sans-serif" font-size="72" fill="rgba(255,255,255,.85)" text-anchor="middle">${n}</text></svg>`
  )}`;

const NOMES = [
  ["Berserk", "manga", "lendo", 374, 700],
  ["Vinland Saga", "manga", "lendo", 187, 220],
  ["Frieren", "manga", "lendo", 112, null],
  ["Vagabond", "manga", "em_pausa", 300, 327],
  ["Oyasumi Punpun", "manga", "finalizado", 147, 147],
  ["Steins;Gate", "anime", "finalizado", 24, 24],
  ["Dark", "serie", "finalizado", 26, 26],
  ["Parasita", "filme", "finalizado", 132, 132],
];

// Quem olha é o `visitante`; a estante fotografada é a de `ana`.
const EU = "u1";
const ANA = "amiga-1";

const obrasDe = (dono) =>
  NOMES.map(([name, tipo, status, chapter, last_chapter], i) => ({
    id: `${dono}-o${i + 1}`,
    user_id: dono,
    name,
    tipo,
    status,
    chapter,
    last_chapter,
    tags: [],
    rating: 9,
    // Os quatro primeiros são favoritos: é deles que sai a vitrine.
    favorite: i < 5,
    cover_url: capa(i + 1),
    link: "",
    serie: null,
    notes: "",
    updated_at: new Date(Date.now() - i * 86400000).toISOString(),
    created_at: "2025-01-01T10:00:00.000Z",
    arquivada_em: null,
    releituras: 0,
  }));

// ---------- a aparência que está sendo fotografada ----------
// Ameixa é a cor mais distante do vermelho do app: se algum lugar que
// NÃO deveria mudar de cor mudar, ela denuncia na foto.
const APARENCIA_DE_ANA = {
  titulo: "Rato de biblioteca",
  cor_destaque: "ameixa",
  destaques: [`${ANA}-o3`, `${ANA}-o1`, `${ANA}-o5`, `${ANA}-o2`],
  // ---------- por que "anel-duplo", e não a mais bonita ----------
  // Ela é a que mais depende de acertar o VÃO entre os dois anéis, que
  // usa `--surface`. Sobre um cartão colorido, um vão transparente
  // deixaria a cor do cartão vazar entre os anéis e o par leria como um
  // anel grosso sujo. Se esse defeito voltar, é nesta foto que aparece.
  moldura: "anel-duplo",
  // Três, que é o limite — e a foto de 360px prova o corte: só a
  // primeira aparece, porque três emoji ao lado de "Ana Carolina" num
  // card de feed não cabem sem quebrar o nome em duas linhas.
  insignias: ["rato-de-biblioteca", "coruja", "critico"],
  // Um status válido, com prazo bem à frente para a foto não depender do
  // dia em que ela foi tirada. O texto é longo de propósito: é ele que
  // prova o corte com reticências a 360px, e o `title` que o devolve.
  status_emoji: "📖",
  status_texto: "maratonando Vinland Saga até acabar",
  status_expira_em: "2099-01-01T00:00:00Z",
  // ---------- e a escolha MANUAL do "Lendo agora" ----------
  // A automática já acharia alguma coisa (três obras em `lendo`), e é
  // justamente por isso que a foto usa a manual: ela é o caminho que o
  // automático esconderia. Vinland Saga tem 187 de 220, então a barra
  // sai pela metade — cheia ou vazia não provaria que ela desenha.
  lendo_agora: `${ANA}-o2`,
};

const PERFIL_ANA = {
  user_id: ANA,
  username: "ana",
  display_name: "Ana Carolina",
  bio: "Termino o que começo. Quase sempre.",
  avatar_url: null,
  visibilidade: "publico",
  estante_visivel: "publico",
  created_at: "2024-05-02T10:00:00.000Z",
  ...APARENCIA_DE_ANA,
};

// O visitante NÃO escolheu nada: é o contraste que mostra que o app dele
// continua o de sempre enquanto ele olha a estante de Ana.
const PERFIL_EU = {
  user_id: EU,
  username: "pietro",
  display_name: "Pietro",
  bio: "",
  avatar_url: null,
  share_enabled: true,
  titulo: null,
  cor_destaque: null,
  destaques: null,
  created_at: "2024-03-02T10:00:00.000Z",
};

const AMIZADE = [{ id: "a1", de: EU, para: ANA, status: "aceita" }];

const respostaDe = (url) => {
  const p = url.split("/rest/v1/")[1] || "";
  if (p.startsWith("rpc/estante_do_perfil")) return obrasDe(ANA);
  if (p.startsWith("rpc/estante_publica"))
    return obrasDe(ANA).map((o) => ({ ...o, dono: "Ana Carolina" }));
  if (p.startsWith("rpc/aparencia_publica"))
    return [
      {
        titulo: APARENCIA_DE_ANA.titulo,
        cor_destaque: APARENCIA_DE_ANA.cor_destaque,
        destaques: APARENCIA_DE_ANA.destaques,
      },
    ];
  if (p.startsWith("rpc/")) return [];
  if (p.startsWith("obras")) return paginaDeObras(obrasDe(EU), url);
  if (p.startsWith("amizades")) return AMIZADE;
  // ---------- perfis: o filtro da URL tem de ser respeitado ----------
  // A primeira versão devolvia os dois perfis em toda consulta, e isso
  // QUEBROU a leitura da aparência sem dar erro visível: o `aparenciaDe`
  // usa `.maybeSingle()`, que recusa uma resposta com duas linhas — a
  // vitrine de destaques simplesmente não aparecia na foto, e parecia
  // defeito do app.
  //
  // `user_id=eq.X` é a leitura de uma pessoa; `user_id=in.(a,b)` é o
  // `nomesDe`. Filtrar por eles é o mínimo para o dublê não mentir.
  if (p.startsWith("perfis")) {
    const query = new URL(`https://x/${p}`).searchParams.get("user_id") || "";
    const todos = [PERFIL_ANA, PERFIL_EU];
    if (query.startsWith("eq.")) return todos.filter((x) => x.user_id === query.slice(3));
    if (query.startsWith("in.")) {
      const ids = query.slice(4, -1).split(",").map((x) => x.replace(/"/g, ""));
      return todos.filter((x) => ids.includes(x.user_id));
    }
    return todos;
  }
  return [];
};

const TELAS = [
  { nome: "360x800", w: 360, h: 800 },
  { nome: "1440x900", w: 1440, h: 900 },
];

const erros = [];

// Leva ao Perfil pela navegação da própria interface, como o
// `capturar.mjs` faz — a foto prova que o caminho existe na largura.
async function irAoPerfil(pagina) {
  const caminhos = [
    pagina.locator('.bnav-item[data-nav="perfil"]'),
    pagina.locator('.rail-item[data-nav="perfil"]'),
  ];
  for (const c of caminhos) {
    const alvo = c.first();
    if ((await c.count()) && (await alvo.isVisible().catch(() => false))) {
      await alvo.click({ timeout: 2500 }).catch(() => {});
      await pagina.waitForTimeout(900);
      if (await pagina.locator(".perfil-page").count()) return true;
    }
  }
  return false;
}

const ALVOS = [
  // 1) o perfil do DONO: é onde ele confere como os outros o veem
  {
    id: "dono",
    // A mesma aparência de Ana, mas apontando para as obras DESTA conta:
    // a vitrine resolve os uuid contra a estante de quem é dono dela, e
    // com os ids de outra pessoa ela sumiria — que é o comportamento
    // certo, e não o que esta foto quer mostrar.
    perfilDoVisitante: {
      ...PERFIL_ANA,
      destaques: APARENCIA_DE_ANA.destaques.map((id) => id.replace(`${ANA}-`, `${EU}-`)),
      // Pelo mesmo motivo da vitrine logo acima: o uuid da obra é
      // resolvido contra a estante de quem é dono dela.
      lendo_agora: APARENCIA_DE_ANA.lendo_agora.replace(`${ANA}-`, `${EU}-`),
    },
    async abrir(pagina) {
      if (!(await irAoPerfil(pagina))) erros.push("perfil do dono inalcançável");
    },
  },
  // 2) o perfil de Ana, aberto por quem visita
  //
  // Pela navegação da interface, e não escrevendo na loja: o perfil de
  // amigo não tem endereço próprio (`abrir: null` no useRota.js), então
  // o caminho real é Perfil › Amigos › "Ver perfil" — e é ele que a foto
  // tem de provar que existe nas duas larguras.
  {
    id: "amigo",
    async abrir(pagina) {
      if (!(await irAoPerfil(pagina))) {
        erros.push("perfil inalcançável — não dá para chegar ao amigo");
        return;
      }
      // ---------- esperar o botão EXISTIR, e não só existir a tela ----------
      // A lista de amigos chega pelo `carregarSocial`, que é assíncrono.
      // A primeira versão clicava logo depois de abrir o Perfil, quando
      // o cartão ainda dizia "Nenhum amigo ainda" — o clique não
      // acertava nada e a foto saía do perfil do PRÓPRIO visitante.
      const verPerfil = pagina.locator(".perfil-pill.social").first();
      await verPerfil.waitFor({ state: "visible", timeout: 6000 }).catch(() => {});
      // ---------- e rolar até o MEIO, não até "o mínimo necessário" ----------
      // `scrollIntoViewIfNeeded` para assim que o elemento encosta na
      // área visível — e no celular isso o deixa embaixo da barra de
      // navegação, que intercepta o clique. O Playwright tenta por 3s e
      // desiste, em silêncio.
      await verPerfil.evaluate((el) => el.scrollIntoView({ block: "center" })).catch(() => {});
      await pagina.waitForTimeout(300);
      await verPerfil.click({ timeout: 3000 }).catch(() => {});

      // ---------- e conferir que é o perfil DELA ----------
      // `.perfil-page` não serve de prova: o perfil do visitante tem a
      // mesma classe, e foi assim que a foto errada passou por verde.
      // O "← Voltar" só existe no perfil de outra pessoa.
      const voltar = pagina.locator(".perfil-voltar", { hasText: "Voltar" });
      await voltar.waitFor({ state: "visible", timeout: 6000 }).catch(() => {});
      if (!(await voltar.count())) erros.push("o perfil do amigo não abriu");
    },
  },
  // 3) a VOLTA: sair do perfil dela devolve a cor de quem visita
  //
  // Esta é a foto que prova a regra inteira, e é a única que prova. As
  // outras mostram uma tela pintada; só esta mostra que a pintura SAI.
  //
  // O par é: nesta semente Ana escolheu ameixa e o visitante não
  // escolheu nada (`PERFIL_EU.cor_destaque` é `null`). Então a foto do
  // alvo `amigo` tem o cabeçalho e o rail em roxo — a cor DELA, dentro
  // do app DELE — e esta, tirada depois do "← Voltar", tem os mesmos
  // elementos no vermelho de sempre.
  //
  // Se algum dia a cor "colar", é aqui que se vê: a tela volta e
  // continua roxa.
  {
    id: "voltou",
    async abrir(pagina) {
      if (!(await irAoPerfil(pagina))) {
        erros.push("perfil inalcançável — não dá para chegar ao amigo");
        return;
      }
      const verPerfil = pagina.locator(".perfil-pill.social").first();
      await verPerfil.waitFor({ state: "visible", timeout: 6000 }).catch(() => {});
      await verPerfil.evaluate((el) => el.scrollIntoView({ block: "center" })).catch(() => {});
      await pagina.waitForTimeout(300);
      await verPerfil.click({ timeout: 3000 }).catch(() => {});

      const voltar = pagina.locator(".perfil-voltar", { hasText: "Voltar" });
      await voltar.waitFor({ state: "visible", timeout: 6000 }).catch(() => {});
      if (!(await voltar.count())) {
        erros.push("o perfil do amigo não abriu — a volta não prova nada");
        return;
      }
      await voltar.click({ timeout: 3000 }).catch(() => {});
      // O "← Voltar" sumir é o sinal de que não se está mais no perfil
      // dela. Sem esperar por isso a foto sai no meio da troca.
      await voltar.waitFor({ state: "detached", timeout: 6000 }).catch(() => {});
      await pagina.waitForTimeout(300);

      // ---------- e conferir a cor, não só a tela ----------
      // Uma foto que ninguém mede é uma foto que ninguém confere. O
      // `--acento` resolvido no `#app-view` é o número exato que esta
      // captura existe para vigiar.
      //
      // São DOIS vermelhos aceitos, e não um: o `--red` tem um valor por
      // tema (`#DB392D` no claro, `#FF5A47` no escuro) e esta captura
      // roda nos dois. A primeira versão só aceitava o do tema claro e
      // acusou a passagem do escuro — o defeito era da conferência.
      const acento = await pagina
        .locator("#app-view")
        .evaluate((el) => getComputedStyle(el).getPropertyValue("--acento").trim())
        .catch(() => "");
      const VERMELHOS = /^#(db392d|ff5a47)$/i;
      if (acento && !VERMELHOS.test(acento)) {
        erros.push(`a cor não voltou ao sair do perfil: --acento ficou "${acento}"`);
      }
    },
  },

  // 4) a ESTANTE do dia a dia, com uma cor escolhida
  //
  // É a tela que decide se a fronteira entre `--acento` e `--red` foi
  // desenhada no lugar certo, porque é onde as duas aparecem juntas: a
  // barra de progresso e o número da sequência seguem a cor da pessoa,
  // e o chip "Lendo" ao lado NÃO segue — ele é status, e o par dele é o
  // verde do "Finalizado".
  //
  // Se um dia alguém apagar essa fronteira, é aqui que se vê primeiro:
  // a fileira de chips fica toda da mesma cor e deixa de dizer em que
  // estado cada obra está.
  {
    id: "estante",
    perfilDoVisitante: { ...PERFIL_EU, ...APARENCIA_DE_ANA, destaques: null },
  },

  // 5) a estante pelo link público, sem conta
  { id: "publica", url: `${BASE}/?share=11111111-1111-1111-1111-111111111111` },

  // 6) o painel onde a pessoa ESCOLHE — Perfil › Configurações › Aparência
  //
  // Ele não tem endereço próprio (o `painelConfig` é eixo da loja, não
  // camada — ver useRota.js), então o caminho é o da interface: a aba
  // Configurações e depois a linha Aparência do índice.
  {
    id: "config",
    perfilDoVisitante: {
      ...PERFIL_ANA,
      destaques: APARENCIA_DE_ANA.destaques.map((id) => id.replace(`${ANA}-`, `${EU}-`)),
    },
    async abrir(pagina) {
      if (!(await irAoPerfil(pagina))) {
        erros.push("perfil inalcançável — não dá para chegar às Configurações");
        return;
      }
      const aba = pagina.getByRole("tab", { name: "Configurações" });
      await aba.waitFor({ state: "visible", timeout: 6000 }).catch(() => {});
      await aba.click({ timeout: 3000 }).catch(() => {});
      const linha = pagina.getByRole("button", { name: "Aparência" });
      await linha.waitFor({ state: "visible", timeout: 6000 }).catch(() => {});
      await linha.click({ timeout: 3000 }).catch(() => {});
      const previa = pagina.locator(".aparencia-previa");
      await previa.waitFor({ state: "visible", timeout: 6000 }).catch(() => {});
      if (!(await previa.count())) erros.push("o painel de Aparência não abriu");
      // A prévia fica no fim do painel: sem isto a foto sai do topo, que
      // é justamente a parte que não mudou.
      await previa.evaluate((el) => el.scrollIntoView({ block: "center" })).catch(() => {});
      await pagina.waitForTimeout(400);
    },
  },

  // 7) o módulo "Lendo agora", no perfil do dono
  //
  // Ele fica bem abaixo do Hero, então uma foto do topo não o alcança —
  // daí um alvo próprio, que rola até ele. O que precisa ser olhado aqui
  // é a BARRA: ela usa `--acento`, e é a única peça nova da Etapa 5 que
  // depende da cor de quem é dono do perfil. Vinland Saga está em 187 de
  // 220, então ela sai pela metade — cheia ou vazia não provaria nada.
  {
    id: "lendo",
    perfilDoVisitante: {
      ...PERFIL_ANA,
      destaques: APARENCIA_DE_ANA.destaques.map((id) => id.replace(`${ANA}-`, `${EU}-`)),
      lendo_agora: APARENCIA_DE_ANA.lendo_agora.replace(`${ANA}-`, `${EU}-`),
    },
    async abrir(pagina) {
      if (!(await irAoPerfil(pagina))) {
        erros.push("perfil inalcançável — não dá para chegar ao Lendo agora");
        return;
      }
      const bloco = pagina.locator(".lendo-obra");
      await bloco.waitFor({ state: "visible", timeout: 6000 }).catch(() => {});
      if (!(await bloco.count())) {
        erros.push("o módulo Lendo agora não apareceu no perfil do dono");
        return;
      }
      await bloco.evaluate((el) => el.scrollIntoView({ block: "center" })).catch(() => {});
      await pagina.waitForTimeout(400);
    },
  },
];

const SO = process.env.SO;
const escolhidos = SO ? ALVOS.filter((a) => a.id === SO) : ALVOS;

async function main() {
  const navegador = await abrirChromium();

  for (const tema of ["light", "dark"]) {
    for (const alvo of escolhidos) {
      const ctx = await navegador.newContext({
        viewport: { width: 1440, height: 900 },
        deviceScaleFactor: 1,
        colorScheme: tema,
      });

      await ctx.route(`${HOST}/**`, (rota) => {
        const url = rota.request().url();
        if (url.includes("/auth/v1/"))
          return rota.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify(SESSAO),
          });
        let dados = respostaDe(url);
        if (alvo.perfilDoVisitante && url.includes("/rest/v1/perfis"))
          dados = [{ ...alvo.perfilDoVisitante, user_id: EU }];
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
      await pagina.addInitScript(...scriptDeSessao({ tema }));

      for (const tela of TELAS) {
        await pagina.setViewportSize({ width: tela.w, height: tela.h });
        await pagina.goto(alvo.url || BASE, { waitUntil: "domcontentloaded" });
        await pagina.waitForTimeout(900);

        // ---------- o toast sai ANTES de navegar, e não antes da foto ----------
        // O `capturar.mjs` o esconde no fim, porque lá ele só atrapalha a
        // imagem. Aqui ele atrapalhava o CLIQUE: o aviso fica preso
        // acima da barra de baixo, exatamente em cima do "Ver perfil" do
        // cartão de Amigos, e o Playwright tentava por 3s e desistia em
        // silêncio — a foto saía do perfil do próprio visitante.
        //
        // A folha injetada é o jeito certo de tirá-lo: arrancar o nó do
        // DOM derruba a árvore do React no desenho seguinte (ver o
        // capturar.mjs, que pagou esse preço).
        await pagina.addStyleTag({ content: ".toast{display:none!important}" });
        if (alvo.abrir) await alvo.abrir(pagina);
        await pagina.waitForTimeout(500);

        const dir = join(SAIDA, tema, alvo.id);
        mkdirSync(dir, { recursive: true });
        // ---------- a foto é da JANELA, e não da página inteira ----------
        // Mesma escolha do `capturar.mjs`, e agora com um motivo a mais:
        // a página do perfil tem 3.400px de altura no celular, e a foto
        // dela pesa 440 kB depois de convertida — nove vezes o que as
        // capturas deste diretório pesam. Tudo o que esta entrega precisa
        // mostrar (o cabeçalho da pessoa, o selo, o anel e a vitrine)
        // está nos primeiros 800px, porque a vitrine vem logo depois do
        // Hero.
        await pagina.screenshot({ path: join(dir, `${tela.nome}.png`) });
      }

      await ctx.close();
    }
  }

  await navegador.close();
  mkdirSync(SAIDA, { recursive: true });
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
