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
//   node ../docs/web/telas/capturar-aparencia.mjs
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
// O `share_id` da pasta que Ana pôs em destaque. É o mesmo token que
// entra no `?lista=` do link público — a vitrine lê pela porta pública.
const LISTA = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";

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
    // Só a quinta tem resenha, e é ela a "Obra da vez": é o que faz a
    // citação aparecer na foto sem encher os outros cartões de texto.
    // O `resenha_spoiler` ligado prova o aviso — que é o que o DONO vê,
    // já que a resenha não desce para quem visita.
    resenha:
      i === 4
        ? "Terminei e fiquei uma semana sem conseguir começar outra coisa. Não é um mangá que se recomenda de leve."
        : null,
    resenha_spoiler: i === 4,
  }));

// ---------- as leituras do dono ----------
// Elas existem para UMA coisa na foto: a lista de obras do dia na "Maior
// maratona", que é a parte do módulo que só o dono vê (o histórico com
// hora é privado, e a RPC devolve só o dia e o total). Os dias batem com
// o `maior_maratona_dia` que o dublê da RPC responde.
const LEITURAS = [
  { obra_id: `${EU}-o1`, delta: 180, created_at: "2026-01-04T21:00:00.000Z" },
  { obra_id: `${EU}-o2`, delta: 92, created_at: "2026-01-04T15:00:00.000Z" },
  { obra_id: `${EU}-o3`, delta: 40, created_at: "2026-01-04T12:00:00.000Z" },
  { obra_id: `${EU}-o1`, delta: 12, created_at: "2026-02-02T12:00:00.000Z" },
];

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
  // ---------- as três vitrines da Etapa 6 ----------
  // A obra da vez é a de NOTA, e não a mesma do "Lendo agora": duas
  // vitrines mostrando a mesma capa não provariam que são duas.
  obra_da_vez: `${ANA}-o5`,
  lista_destaque: LISTA,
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

// ---------- as leituras do ANO PASSADO (Etapa 11) ----------
// A retrospectiva pede as leituras desde 1º de janeiro do ano dela, e a
// semente acima só tem janeiro e fevereiro de 2026: sem estas linhas a
// foto seria a do "ano sem leituras", que é o caso de recuo e não o que
// se quer olhar. Elas ficam SEPARADAS porque a loja pede só os últimos
// seis meses e não as receberia — ver o dublê de `leituras` abaixo.
const LEITURAS_DE_2025 = [
  { obra_id: `${EU}-o1`, delta: 48, created_at: "2025-03-10T18:00:00.000Z" },
  { obra_id: `${EU}-o1`, delta: 31, created_at: "2025-03-11T18:00:00.000Z" },
  { obra_id: `${EU}-o2`, delta: 24, created_at: "2025-03-12T18:00:00.000Z" },
  { obra_id: `${EU}-o3`, delta: 12, created_at: "2025-07-02T18:00:00.000Z" },
  { obra_id: `${EU}-o6`, delta: 120, created_at: "2025-11-19T18:00:00.000Z" },
];

const AMIZADE = [{ id: "a1", de: EU, para: ANA, status: "aceita" }];

// Uma terceira pessoa só para assinar um depoimento: ela não tem perfil
// na semente de propósito, e o cartão tem de cair em "Leitor" sem
// quebrar — é o que acontece de verdade quando a RLS de `perfis` não
// deixa o visitante ver quem escreveu.
const DEPOIMENTOS = [
  {
    id: "d1",
    autor_id: "amigo-2",
    dono_id: ANA,
    texto: "Ana é a pessoa que me fez terminar Berserk. Não sei se agradeço.",
    status: "aprovado",
    created_at: "2026-08-20T10:00:00.000Z",
    updated_at: "2026-08-20T10:00:00.000Z",
  },
  {
    id: "d2",
    autor_id: EU,
    dono_id: ANA,
    texto: "Leitora incansável e a melhor indicação de mangá que eu já recebi.",
    status: "pendente",
    created_at: "2026-09-10T10:00:00.000Z",
    updated_at: "2026-09-10T10:00:00.000Z",
  },
  {
    id: "d3",
    autor_id: ANA,
    dono_id: EU,
    texto: "Pietro lê devagar e lembra de tudo. Dá para conversar sobre qualquer capítulo.",
    status: "pendente",
    created_at: "2026-09-12T10:00:00.000Z",
    updated_at: "2026-09-12T10:00:00.000Z",
  },
];

// ---------- a linha do tempo, com um de cada tipo que o feed carrega ----------
// Três eventos, e nenhum a mais: `iniciou`, `finalizou` e `releu` são o
// `TIPOS_DO_FEED` inteiro (app-react/src/lib/feed.js). Uma semente com
// dois provaria menos, e uma com cinco provaria uma coisa que o app já
// não faz.
//
// O quarto item é de propósito um `postou`: ele é o que a regra desta
// entrega EXCLUI, e a captura só vale se ele estiver na resposta do
// dublê. Uma semente que já não mandasse o post não distinguiria "o feed
// filtra" de "não havia post nenhum".
//
// O dublê não filtra por `tipo` como o banco filtra: a consulta pede
// `tipo=in.(…)` e esta função devolve os quatro de qualquer jeito. É a
// mesma escolha do `paginaDeObras` — o dublê responde CRU, e quem tem de
// aguentar é a tela.
const ATIVIDADES = [
  {
    id: "at-1",
    user_id: ANA,
    tipo: "finalizou",
    obra_id: `${ANA}-o5`,
    dados: {},
    created_at: "2026-09-16T21:40:00.000Z",
    obras: {
      id: `${ANA}-o5`,
      name: "Oyasumi Punpun",
      tipo: "manga",
      cover_url: null,
    },
  },
  {
    id: "at-2",
    user_id: ANA,
    tipo: "postou",
    obra_id: null,
    dados: { legenda: "Este texto NÃO pode aparecer na captura." },
    created_at: "2026-09-16T18:00:00.000Z",
    obras: null,
  },
  {
    id: "at-3",
    user_id: EU,
    tipo: "iniciou",
    obra_id: `${EU}-o3`,
    dados: { legenda: "Finalmente comecei." },
    created_at: "2026-09-15T09:10:00.000Z",
    obras: { id: `${EU}-o3`, name: "Frieren", tipo: "manga", cover_url: null },
  },
  {
    id: "at-4",
    user_id: ANA,
    tipo: "releu",
    obra_id: `${ANA}-o1`,
    dados: { n: 3 },
    created_at: "2026-09-14T11:00:00.000Z",
    obras: { id: `${ANA}-o1`, name: "Berserk", tipo: "manga", cover_url: null },
  },
];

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
  // A maratona de quem se visita (e a do dono): números, e nunca uma
  // linha de `leituras`.
  if (p.startsWith("rpc/estatisticas_publicas"))
    return [
      {
        // ---------- os QUATRO totais, e não os dois de antes ----------
        // É deles que sai o nível (Etapa 7). Os quatro estão preenchidos
        // de propósito: com páginas e minutos em zero, a foto não
        // provaria que as quatro unidades entram na conta — que é
        // justamente o que a migração do nível existe para consertar.
        //
        // 1274 + 208×2 + 900/20 + 1200/12 = 1274 + 416 + 45 + 100 = 1835
        // XP, que cai no nível 18 e deixa a barra pela metade. Cheia ou
        // vazia não provaria que ela desenha.
        total_capitulos: 1274,
        total_episodios: 208,
        total_paginas: 900,
        total_minutos: 1200,
        maior_maratona: 312,
        maior_maratona_dia: "2026-01-04",
      },
    ];
  // A lista em destaque, pela MESMA função que serve o link público.
  if (p.startsWith("rpc/colecao_publica"))
    return obrasDe(ANA)
      .slice(0, 7)
      .map((o) => ({
        ...o,
        colecao: "Clássicos que eu recomendo",
        dono: "Ana Carolina",
      }));
  // ---------- a sugestão de gente, que também abre o mini-perfil ----------
  // Ela foi a única superfície alcançável do cartão da Etapa 9 enquanto
  // o Feed esteve desligado. O Feed voltou (ver o alvo `feed` lá
  // embaixo), e as duas portas continuam valendo a pena fotografar.
  if (p.startsWith("rpc/sugestoes_de_perfil"))
    return [
      {
        user_id: ANA,
        display_name: "Ana Carolina",
        avatar_url: null,
        em_comum: 7,
        exemplos: ["Berserk", "Monster", "Vagabond"],
      },
    ];
  if (p.startsWith("rpc/")) return [];
  // ---------- os depoimentos (Etapa 10) ----------
  // O filtro `dono_id=eq.X` decide de quem é a lista, como o `perfis`
  // logo abaixo. No perfil de Ana (visitado pelo `EU`, que é amigo
  // dela) há um aprovado de outra pessoa e o do próprio visitante ainda
  // pendente — é a foto que mostra as duas caras de quem visita. No
  // perfil do `EU` como dono há um pendente esperando moderação, que é
  // a aba que pede ação.
  if (p.startsWith("depoimentos")) {
    const dono = (new URL(`https://x/${p}`).searchParams.get("dono_id") || "").slice(3);
    return DEPOIMENTOS.filter((d) => d.dono_id === dono);
  }
  // ---------- leituras: o `gte` vale, mas só para trás ----------
  // A loja pede os últimos seis meses e a retrospectiva pede desde 1º de
  // janeiro do ano dela. Devolver tudo para as duas mudaria as fotos que
  // já existem (o mapa de calor e a sequência passariam a contar 2025);
  // respeitar o `gte` ao pé da letra apagaria as linhas de 2026, porque
  // a semente está parada em janeiro e o relógio da máquina não. Então:
  // as de 2026 vão sempre, e as de 2025 só para quem pediu de 2025.
  if (p.startsWith("leituras")) {
    const desde = (new URL(`https://x/${p}`).searchParams.get("created_at") || "").slice(4);
    return desde && desde < "2026" ? [...LEITURAS_DE_2025, ...LEITURAS] : LEITURAS;
  }
  if (p.startsWith("atividades")) return ATIVIDADES;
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

// ---------- 320 entra pela MEDIDA, e não pela foto ----------
// É o celular mais estreito que ainda se usa, e a largura em que um
// pixel a mais de conteúdo vira barra de rolagem horizontal. As fotos
// que se olham continuam sendo a de 360 e a de 1440; esta existe para a
// conferência de rolagem lá embaixo ter onde falhar.
const TELAS = [
  { nome: "320x568", w: 320, h: 568 },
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

// A aparência de Ana apontando para as obras DESTA conta. A vitrine, o
// "Lendo agora" e a "Obra da vez" resolvem uuid contra a estante de quem
// é dono dela, e com os ids de outra pessoa sumiriam — que é o
// comportamento certo, e não o que estas fotos querem mostrar.
const COMO_DONO = {
  ...PERFIL_ANA,
  destaques: APARENCIA_DE_ANA.destaques.map((id) => id.replace(`${ANA}-`, `${EU}-`)),
  lendo_agora: APARENCIA_DE_ANA.lendo_agora.replace(`${ANA}-`, `${EU}-`),
  obra_da_vez: APARENCIA_DE_ANA.obra_da_vez.replace(`${ANA}-`, `${EU}-`),
};

// Abre o Perfil e clica no atalho da retrospectiva. O ano do botão vem
// da janela (`anosDisponiveis`), que depende do relógio da máquina — por
// isso o seletor é por prefixo, e não pelo número.
async function abrirRetrospectiva(pagina) {
  if (!(await irAoPerfil(pagina))) {
    erros.push("perfil inalcançável — não dá para chegar à retrospectiva");
    return false;
  }
  const botao = pagina.getByRole("button", { name: /^Retrospectiva de / }).first();
  await botao.waitFor({ state: "visible", timeout: 6000 }).catch(() => {});
  if (!(await botao.count())) {
    erros.push("o atalho da retrospectiva não apareceu no perfil");
    return false;
  }
  await botao.evaluate((el) => el.scrollIntoView({ block: "center" })).catch(() => {});
  await botao.click({ timeout: 3000 }).catch(() => {});
  const tela = pagina.locator(".retro-tela");
  await tela.waitFor({ state: "visible", timeout: 8000 }).catch(() => {});
  if (!(await tela.count())) {
    erros.push("o modal da retrospectiva não abriu");
    return false;
  }
  await pagina.waitForTimeout(400);
  return true;
}

// Abre o Perfil e rola até um bloco que fica longe do topo. Três alvos
// fazem exatamente isto, e a diferença entre eles é o seletor.
async function rolarAte(pagina, seletor, nome) {
  if (!(await irAoPerfil(pagina))) {
    erros.push(`perfil inalcançável — não dá para chegar a ${nome}`);
    return;
  }
  const bloco = pagina.locator(seletor).first();
  await bloco.waitFor({ state: "visible", timeout: 8000 }).catch(() => {});
  if (!(await bloco.count())) {
    erros.push(`${nome} não apareceu no perfil do dono`);
    return;
  }
  await bloco.evaluate((el) => el.scrollIntoView({ block: "center" })).catch(() => {});
  await pagina.waitForTimeout(400);
}

const ALVOS = [
  // 1) o perfil do DONO: é onde ele confere como os outros o veem
  {
    id: "dono",
    // A mesma aparência de Ana, mas apontando para as obras DESTA conta:
    // a vitrine resolve os uuid contra a estante de quem é dono dela, e
    // com os ids de outra pessoa ela sumiria — que é o comportamento
    // certo, e não o que esta foto quer mostrar.
    perfilDoVisitante: COMO_DONO,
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
    perfilDoVisitante: COMO_DONO,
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
    perfilDoVisitante: COMO_DONO,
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

  // 8) e 9) as vitrines da Etapa 6
  //
  // Duas fotos porque elas moram em famílias diferentes: a "Obra da vez"
  // fecha a identidade (alto da página) e as outras duas são do acervo
  // (bem embaixo). Uma foto só não alcança as duas pontas.
  {
    id: "davez",
    perfilDoVisitante: COMO_DONO,
    abrir: (pagina) => rolarAte(pagina, ".davez", "Obra da vez"),
  },
  {
    id: "vitrines",
    perfilDoVisitante: COMO_DONO,
    abrir: (pagina) => rolarAte(pagina, ".maratona-numero", "Maior maratona"),
  },

  // 10) "Arrumar o perfil" — o modal da Etapa 8
  //
  // Ele é desenhado a partir do `App.jsx`, fora da árvore do Perfil, e a
  // folha dele mora no `perfil.css`. Hoje só dá para abri-lo DE dentro do
  // Perfil, então a folha já estaria lá — mas essa é a aposta que a
  // moldura da Etapa 2 perdeu, e esta foto é o que mostra se ela voltar a
  // ser perdida.
  {
    id: "ordem",
    perfilDoVisitante: COMO_DONO,
    async abrir(pagina) {
      if (!(await irAoPerfil(pagina))) {
        erros.push("perfil inalcançável — não dá para chegar ao Arrumar");
        return;
      }
      const link = pagina.getByRole("button", { name: "Arrumar o perfil" });
      await link.waitFor({ state: "visible", timeout: 6000 }).catch(() => {});
      if (!(await link.count())) {
        erros.push("o link Arrumar o perfil não apareceu");
        return;
      }
      await link.evaluate((el) => el.scrollIntoView({ block: "center" })).catch(() => {});
      await link.click({ timeout: 3000 }).catch(() => {});
      const lista = pagina.locator(".ordem-lista").first();
      await lista.waitFor({ state: "visible", timeout: 6000 }).catch(() => {});
      if (!(await lista.count())) erros.push("o modal de ordem não abriu");
    },
  },

  // 10.1) os depoimentos, nas duas caras (Etapa 10)
  //
  // `depoimentos`: o perfil de Ana visto por quem é amigo dela — um
  // aprovado de outra pessoa (com "Denunciar") e o do próprio visitante
  // ainda pendente, com o estado escrito e os botões de reescrever e
  // apagar. `moderar`: o perfil do dono com a aba Pendentes aberta, que
  // é a única coisa do bloco que pede ação dele.
  {
    id: "depoimentos",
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
      const bloco = pagina.locator('[data-modulo="depoimentos"]');
      await bloco.waitFor({ state: "visible", timeout: 8000 }).catch(() => {});
      if (!(await bloco.count())) {
        erros.push("o bloco de depoimentos não apareceu no perfil da amiga");
        return;
      }
      await bloco.evaluate((el) => el.scrollIntoView({ block: "start" })).catch(() => {});
      await pagina.waitForTimeout(400);
    },
  },
  {
    id: "moderar",
    perfilDoVisitante: COMO_DONO,
    async abrir(pagina) {
      if (!(await irAoPerfil(pagina))) {
        erros.push("perfil inalcançável — não dá para chegar aos depoimentos");
        return;
      }
      const bloco = pagina.locator('[data-modulo="depoimentos"]');
      await bloco.waitFor({ state: "visible", timeout: 8000 }).catch(() => {});
      if (!(await bloco.count())) {
        erros.push("o bloco de depoimentos não apareceu no perfil do dono");
        return;
      }
      const aba = bloco.getByRole("tab", { name: /Pendentes/ });
      await aba.click({ timeout: 3000 }).catch(() => erros.push("a aba Pendentes não abriu"));
      await bloco.evaluate((el) => el.scrollIntoView({ block: "start" })).catch(() => {});
      await pagina.waitForTimeout(400);
    },
  },

  // 10.2) a retrospectiva do ano (Etapa 11)
  //
  // Duas fotos: a abertura, que é onde o banner, o avatar com moldura e
  // o acento da pessoa aparecem juntos, e a segunda tela, que é o
  // desenho que se repete em todas as outras — número grande no acento,
  // legenda embaixo e os dois botões. A 320 as duas existem para provar
  // que o número grande encolhe em vez de empurrar a página.
  {
    id: "retrospectiva",
    perfilDoVisitante: COMO_DONO,
    async abrir(pagina) {
      if (!(await abrirRetrospectiva(pagina))) return;
    },
  },
  {
    id: "retrospectiva-numeros",
    perfilDoVisitante: COMO_DONO,
    async abrir(pagina) {
      if (!(await abrirRetrospectiva(pagina))) return;
      const proximo = pagina.getByRole("button", { name: "Próximo" });
      await proximo.click({ timeout: 3000 }).catch(() => erros.push("o Próximo não andou"));
      await pagina.waitForTimeout(300);
    },
  },

  // 11) o mini-perfil, aberto do feed (Etapa 9)
  //
  // Duas coisas para olhar aqui, e nenhuma delas cabe num teste de
  // unidade: a faixa do topo pintada com a cor de QUEM É DONO do cartão,
  // e o fato de a tela em volta continuar com a cor de quem visita — a
  // prova de que a personalização alheia não escorreu para fora do
  // retângulo.
  {
    id: "mini",
    async abrir(pagina) {
      await pagina
        .evaluate(() => {
          const el = document.querySelector('[data-nav="social"]');
          if (el) /** @type {HTMLElement} */ (el).click();
        })
        .catch(() => {});
      await pagina.waitForTimeout(1400);

      // ---------- pelo cartão de sugestões, e não pelo feed ----------
      // O feed seria a porta natural, e a especificação pede por ela —
      // mas ele está DESLIGADO por segurança desde antes desta fase (ver
      // uiSlice.js), e com ele saíram o FeedCard e a tela de comentários.
      // Fotografar uma porta fechada não prova nada; a sugestão é a que
      // alguém realmente consegue abrir hoje.
      const abriu = await pagina
        .evaluate(() => {
          const el = document.querySelector(".sugestao-quem");
          if (!el) return false;
          /** @type {HTMLElement} */ (el).click();
          return true;
        })
        .catch(() => false);
      if (!abriu) {
        erros.push("mini: nenhuma sugestão na tela para abrir o cartão");
        return;
      }
      await pagina.waitForTimeout(900);
      if (!(await pagina.locator(".mini-corpo").count()))
        erros.push("mini: o cartão não abriu");
    },
  },

  // 12) o Social — a seção que NÃO carrega o perfil.css
  //
  // ---------- por que uma seção inteira só por causa da folha ----------
  // A moldura é desenhada em todo avatar do app, e não só no do Perfil:
  // o feed, as sugestões e a lista de conversas pedem a mesma arte.
  // Enquanto a regra do `.moldura-arte` morou no `perfil.css`, ela
  // chegava a DUAS telas — e nas outras o `<svg>` ficava sem posição
  // nenhuma, entrando no fluxo POR CIMA da foto em vez de ficar em volta
  // dela. Nenhuma captura pegou isso porque nenhuma captura abria o
  // Social.
  //
  // O clique é por DOM de propósito: a barra de baixo divide o canto com
  // o botão "+" flutuante, e o Playwright desiste em silêncio quando
  // algo cobre o alvo — foi assim que a primeira versão desta captura
  // fotografou a Estante achando que fotografava o Social.
  // ---------- o Feed, que voltou e voltou menor ----------
  // Duas coisas para olhar, e nenhuma delas um teste unitário consegue
  // ver:
  //
  //   1. a barra de baixo com CINCO destinos, e o rótulo de cada um
  //      inteiro a 320px — o `.bnav-txt` é `white-space: nowrap`, então
  //      o que não cabe transborda em vez de quebrar;
  //   2. o feed só com leitura. A semente manda um `postou` de
  //      propósito, e a conferência abaixo cobra que ele não esteja na
  //      tela.
  {
    id: "feed",
    perfilDoVisitante: COMO_DONO,
    async abrir(pagina) {
      await pagina
        .evaluate(() => {
          const el = /** @type {HTMLElement|null} */ (document.querySelector('[data-nav="feed"]'));
          if (el) el.click();
        })
        .catch(() => {});
      await pagina.waitForTimeout(1200);
      if (!(await pagina.locator('[data-nav="feed"].ativo').count())) {
        erros.push("a seção Feed não abriu");
        return;
      }

      // O post livre estava na resposta e não pode estar na tela. É a
      // conferência que dá sentido a mandar um `postou` na semente.
      const corpo = (await pagina.textContent(".feed-card")) || "";
      if (corpo.includes("NÃO pode aparecer"))
        erros.push("feed: um post de texto livre apareceu — o filtro de tipos não valeu");
      if (corpo.includes("No que você está pensando"))
        erros.push("feed: o compositor voltou, e ele publica para lugar nenhum");

      // Três eventos de leitura na semente, três cartões na tela.
      const quantos = await pagina.locator(".feed-post").count();
      if (quantos !== 3) erros.push(`feed: ${quantos} cartões na tela, e a semente tem 3 leituras`);
    },
  },
  {
    id: "social",
    perfilDoVisitante: COMO_DONO,
    async abrir(pagina) {
      const irA = (seletor) =>
        pagina
          .evaluate((s) => {
            const el = /** @type {HTMLElement|null} */ (document.querySelector(s));
            if (el) el.click();
          }, seletor)
          .catch(() => {});

      await irA('[data-nav="social"]');
      await pagina.waitForTimeout(1000);
      if (!(await pagina.locator('[data-nav="social"].ativo').count())) {
        erros.push("a aba Social não abriu");
        return;
      }
      // A aba que abre por padrão é Amigos, que é a lista de conversas.
      // A Trilha é a que mostra cartão de gente, e é dela que sai a foto
      // que vale a pena olhar nesta seção.
      await irA('[data-tab="trilha"]');
      await pagina.waitForTimeout(1400);

      // ---------- e a folha é conferida com um avatar POSTIÇO ----------
      // Um avatar de verdade dependeria de a semente resolver o perfil
      // do amigo, e conferência que depende de dado de semente cala
      // quando a semente muda — que é como esta regra escapou por duas
      // entregas. Então a pergunta é feita direto: um `<span>` com as
      // mesmas classes que o `Avatar.jsx` produz, e a arte tem de sair
      // `absolute`. Saindo `static`, a regra voltou a morar numa folha
      // que esta seção não carrega.
      const posicaoDaArte = await pagina.evaluate(() => {
        const av = document.createElement("span");
        av.className = "feed-avatar moldura-anel com-moldura";
        const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        svg.setAttribute("class", "moldura-arte");
        av.appendChild(svg);
        document.body.appendChild(av);
        const posicao = getComputedStyle(svg).position;
        av.remove();
        return posicao;
      });
      if (posicaoDaArte !== "absolute")
        erros.push(
          `social: a arte da moldura saiu "${posicaoDaArte}", e não "absolute" — a regra não chegou nesta seção`
        );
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
        // ---------- e a largura é MEDIDA, e não olhada ----------
        // Uma sobra de 30px numa tela de 320 é um dedo de fundo vazio
        // quando se arrasta de lado: o tipo de defeito que se sente
        // usando e não se vê na captura, porque a foto sai com a página
        // no começo da rolagem.
        //
        // `scrollWidth - clientWidth` é a pergunta inteira — quanto a
        // página é mais larga que a janela. Quando sobra alguma coisa, o
        // aviso nomeia quem passa da borda: sem isso ele diria que
        // existe um problema sem dizer onde.
        const sobra = await pagina.evaluate(() => {
          const d = document.documentElement;
          const quanto = d.scrollWidth - d.clientWidth;
          if (quanto <= 0) return null;
          const limite = d.clientWidth;
          const culpados = [...document.querySelectorAll("*")]
            .map((el) => ({ el, r: el.getBoundingClientRect() }))
            .filter(({ r }) => r.right > limite + 1)
            .map(
              ({ el, r }) =>
                `${el.tagName}.${String(el.className.baseVal ?? el.className)} (até ${Math.round(r.right)}px)`
            )
            .slice(0, 5);
          return `${quanto}px — ${culpados.join(" ; ")}`;
        });
        if (sobra) erros.push(`ROLAGEM ${alvo.id} ${tema} ${tela.nome}: ${sobra}`);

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
