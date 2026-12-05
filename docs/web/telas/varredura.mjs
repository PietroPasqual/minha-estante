// ---------- A varredura que as fotos não fazem ----------
// Duas fotos de telefone e uma de monitor encontraram, nesta ordem: uma
// grade que arrastava a página para o lado, uma folha de busca espremida
// numa tira no alto da tela e uma pasta com um vão preto de 250px. Os
// três eram invisíveis para 4.400 testes, porque nenhum deles mede
// pixel — e os três tinham uma causa que dá para procurar sozinho.
//
// Este arquivo procura. Ele abre o app de verdade em várias larguras,
// entra em cada tela e camada que consegue abrir, e faz duas perguntas
// que nenhum teste de unidade alcança:
//
// 1. ALGUM `position: fixed` ESTÁ PRESO? `fixed` não é sempre relativo à
//    janela: qualquer ancestral com `transform`, `filter`, `perspective`,
//    `contain: paint` ou `will-change` vira o bloco de contenção dele. Foi
//    o que aconteceu com a folha de busca, escrita dentro de um cabeçalho
//    que tem `will-change: transform` para a animação de recolher.
//
// 2. A PÁGINA FICOU MAIS LARGA QUE A JANELA? Um item de grade sem piso
//    explícito (`1fr` em vez de `minmax(0, 1fr)`) vale o min-content do
//    conteúdo — e o min-content de uma capa é a largura INTRÍNSECA da
//    imagem, 1200px numa capa real. Por isso as capas daqui são 1200x1800
//    e não miniaturas: com miniaturas, a primeira varredura passou verde
//    por cima do defeito.
//
// ---------- como rodar ----------
//   cd app-react
//   VITE_SUPABASE_URL=https://estanty-demo.supabase.co \
//     VITE_SUPABASE_ANON_KEY=demo npx vite build
//   npx vite preview --port 4173 --host 127.0.0.1 &
//   node ../docs/web/telas/varredura.mjs
//
// O host de demonstração não existe: toda chamada a ele é interceptada
// aqui, com dados de mentira. É o mesmo arranjo do `capturar.mjs`.
//
// ---------- por que ele não está no `package.json` ----------
// O Playwright são ~200 MB, e ele não é dependência do app: pendurá-lo
// ali faria o `npm ci` de quem só quer rodar o Estanty pagar por uma
// ferramenta de documentação. E a varredura precisa de duas coisas que o
// `ci.yml` não tem: navegador e um servidor de pré-visualização de pé.
//
// Por isso ela tem fluxo PRÓPRIO, em `.github/workflows/varredura.yml`,
// que instala o navegador só dentro do job dele. O cabeçalho de lá
// aponta de volta para cá.
// ---------- de onde vem o Playwright ----------
// Ele não é dependência do projeto: o app não precisa de navegador para
// rodar, e pendurar 200 MB no `package.json` por causa de um harness de
// documentação seria caro para todo mundo que só quer `npm ci`.
//
// Então tenta-se o `import` normal (quem tiver o pacote no projeto ou
// global via `NODE_PATH` cai aqui) e, se não houver, o caminho da
// instalação global desta máquina. Falhando os dois, a mensagem diz o
// que instalar em vez de despejar um `ERR_MODULE_NOT_FOUND`.
// A ordem: o pacote pelo nome (quem o tiver ao lado deste arquivo),
// depois um caminho dado por ambiente — é o que o fluxo do CI usa, que
// instala o Playwright dentro do `app-react` sem gravá-lo no
// `package.json` —, e por último a instalação global desta máquina.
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
  console.error(
    "Playwright não encontrado. Instale-o (`npm i --no-save playwright`) ou aponte " +
      "PLAYWRIGHT_MODULE para o `index.mjs` dele.",
  );
  process.exit(1);
}

const AGORA = Math.floor(Date.now() / 1000);
const SESSAO = {
  access_token: "t",
  token_type: "bearer",
  expires_in: 3600,
  expires_at: AGORA + 3600,
  refresh_token: "r",
  user: {
    id: "u1",
    aud: "authenticated",
    role: "authenticated",
    email: "leitor@x.test",
    created_at: "2024-03-02T10:00:00.000Z",
    app_metadata: {},
    user_metadata: { display_name: "Pietro" },
  },
};
const HOST = "https://estanty-demo.supabase.co";

// Nomes longos e sem espaço de propósito: é o que estoura grade.
const NOMES = [
  "I'M THE MAX-LEVEL NEWBIE",
  "JUJUTSU KAISEN",
  "ELECEED",
  "말년용사",
  "Omniscient Reader's Viewpoint",
  "The Beginning After The End",
  "Nano Machine",
  "SSS-Class Suicide Hunter",
];
// 1200x1800: o tamanho de uma capa DE VERDADE. Ver o cabeçalho.
const capa = (n) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1800"><rect width="1200" height="1800" fill="hsl(${n * 47},55%,42%)"/></svg>`,
  )}`;
const OBRAS = Array.from({ length: 39 }, (_, i) => ({
  id: `o${i}`,
  user_id: "u1",
  name: NOMES[i % NOMES.length],
  tipo: "manga",
  status: ["lendo", "comecar", "em_pausa", "finalizado"][i % 4],
  chapter: 265 + i,
  last_chapter: 271 + i,
  tags: ["acao"],
  rating: 9,
  favorite: i % 4 === 0,
  cover_url: capa(i + 1),
  serie: null,
  updated_at: new Date(Date.now() - i * 8e7).toISOString(),
  created_at: "2025-01-01",
  arquivada_em: null,
  releituras: 0,
}));

// Roda DENTRO da página. Tudo o que ela devolve é texto pronto para o
// relatório: quem lê a saída não deve precisar abrir o navegador.
const AUDITORIA = () => {
  const doc = document.documentElement;
  const J = { w: doc.clientWidth, h: doc.clientHeight };
  const nome = (el) => {
    if (!el) return "?";
    const c = (el.className || "").toString().trim().split(/\s+/)[0];
    return `${el.tagName.toLowerCase()}${c ? "." + c : ""}`;
  };
  const criaBloco = (s) =>
    (s.transform && s.transform !== "none") ||
    (s.filter && s.filter !== "none") ||
    (s.perspective && s.perspective !== "none") ||
    /transform|filter|perspective/.test(s.willChange || "") ||
    /paint|layout|strict|content/.test(s.contain || "");

  const presos = [];
  const foraDaJanela = [];
  for (const el of document.querySelectorAll("body *")) {
    const s = getComputedStyle(el);
    if (s.position !== "fixed") continue;
    let a = el.parentElement;
    while (a && a !== document.body) {
      const sa = getComputedStyle(a);
      if (criaBloco(sa)) {
        presos.push(
          `${nome(el)} preso em ${nome(a)} [transform=${sa.transform} will-change=${sa.willChange} contain=${sa.contain} filter=${sa.filter}]`,
        );
        break;
      }
      a = a.parentElement;
    }
    const b = el.getBoundingClientRect();
    if (
      b.width > 0 &&
      b.height > 0 &&
      (b.right > J.w + 1 || b.left < -1 || b.bottom > J.h + 1 || b.top < -1)
    )
      foraDaJanela.push(
        `${nome(el)} (${Math.round(b.left)},${Math.round(b.top)})-(${Math.round(b.right)},${Math.round(b.bottom)}) em janela ${J.w}x${J.h}`,
      );
  }

  // A raiz do app corta o transbordo horizontal (`html`/`body` com
  // `overflow-x`, ver index.css): é a rede de proteção do celular, e com
  // ela o `scrollWidth` deixaria de acusar o defeito que esta pergunta
  // procura. Solta a trava só durante a medição.
  const trava = [doc.style.overflowX, document.body.style.overflowX];
  doc.style.overflowX = "visible";
  document.body.style.overflowX = "visible";
  const transbordo = doc.scrollWidth - doc.clientWidth;
  const culpados = [];
  if (transbordo > 1)
    for (const el of document.querySelectorAll("body *")) {
      const b = el.getBoundingClientRect();
      if (b.right > J.w + 1 && b.width > 0)
        culpados.push(`${nome(el)} dir=${Math.round(b.right)}`);
    }
  doc.style.overflowX = trava[0];
  document.body.style.overflowX = trava[1];
  return {
    transbordo,
    culpados: [...new Set(culpados)].slice(0, 5),
    presos: [...new Set(presos)],
    foraDaJanela: [...new Set(foraDaJanela)],
  };
};

// ---------- pergunta 4: o cabeçalho preso mede o que ele diz medir ----------
// Esta roda com a página ROLADA, uma vez por largura, e é a única aqui
// que não é sobre transbordo.
//
// O `.masthead` do app é `sticky` com `top` negativo: parte dele sobe e
// sai, e o resto fica. Duas medidas de CSS descrevem esse arranjo — o
// quanto sai (`--mast-acima`) e o quanto fica (`--mast-faixa`) —, e as
// duas descrevem a ALTURA DE OUTRO ELEMENTO. É a receita de envelhecer
// calado, e as duas envelheceram:
//
//   `--mast-faixa` ficou 37px grande quando a linha de contexto saiu do
//   cabeçalho (D21) e ninguém desfez a conta. O vão de cima do rail, que
//   soma as duas, reservava 247px para um cabeçalho de 197.
//
//   `--mast-acima` ficou pequeno quando a marca virou a lombada com o
//   nome dentro: sobravam 8px da caixa do título espiando no alto da
//   janela, e o dono viu isso numa foto do monitor.
//
// Nenhum teste de CSS pegou nenhuma das duas, e não podia: eles conferem
// o que o arquivo DIZ, e o arquivo dizia um número errado com todas as
// letras. Só medindo o elemento desenhado a conta fecha.
const CABECALHO_PRESO = () => {
  const mh = document.querySelector("#app-view > .masthead");
  if (!mh) return [];
  const cs = getComputedStyle(mh);
  // Só onde o arranjo "parte sobe, parte fica" existe, e é o `top`
  // negativo que o define. No telefone em pé o cabeçalho inteiro fica
  // (`top: 0`) e a marca APARECE de propósito — cobrar o contrário ali
  // seria acusar o desenho certo.
  if (cs.position !== "sticky" || parseFloat(cs.top) >= 0) return [];
  const r = mh.getBoundingClientRect();
  const erros = [];

  // 1. nada da marca pode sobrar. Ela é o que SOBE e sai; um pedaço dela
  //    na tela é o corte no lugar errado.
  const h1 = mh.querySelector("h1");
  if (h1) {
    const a = h1.getBoundingClientRect();
    if (a.bottom > 0)
      erros.push(
        `sobra ${Math.round(a.bottom)}px da marca no alto (--mast-acima curto demais)`,
      );
  }

  // 2. e o que fica tem de ser o que a variável promete. Quem lê essa
  //    promessa são as colunas que grudam ao lado do conteúdo e o vão de
  //    cima do rail — elas erram junto, e em silêncio.
  const diz = parseFloat(cs.getPropertyValue("--mast-faixa"));
  const eh = r.bottom;
  if (eh <= 0) {
    // Corte maior que o cabeçalho inteiro: ele não fica, ele SAI. A tela
    // perde a navegação presa no alto sem ninguém ter pedido isso.
    erros.push(
      `a faixa presa some por completo (fundo em ${Math.round(eh)}px)`,
    );
  } else if (Number.isFinite(diz) && Math.abs(eh - diz) > 2) {
    erros.push(
      `--mast-faixa diz ${diz}px e a faixa presa mede ${Math.round(eh)}px`,
    );
  }
  return erros;
};

// O executável só é apontado à mão quando esta máquina o tem no lugar
// que o `PLAYWRIGHT_BROWSERS_PATH` daqui usa; em qualquer outra, o
// Playwright acha o dele sozinho.
const { existsSync } = await import("node:fs");
const CHROME = "/opt/pw-browsers/chromium-1194/chrome-linux/chrome";
const CHROME_LOCAL = existsSync(CHROME) ? { executablePath: CHROME } : {};
// O endereço do servidor de pré-visualização. O valor de hoje é o
// padrão; o fluxo do CI sobe o `vite preview` na mesma porta e não
// precisa dizer nada, mas quem já tiver a 4173 ocupada troca sem editar
// o arquivo.
const ALVO = process.env.VARREDURA_URL || "http://127.0.0.1:4173";

const nav = await chromium.launch(CHROME_LOCAL);

const abrirPagina = async (w, h) => {
  const ctx = await nav.newContext({
    viewport: { width: w, height: h },
    colorScheme: "dark",
  });
  await ctx.route(`${HOST}/**`, (r) => {
    const u = r.request().url();
    // A estante chega em páginas (`lerPaginas` no estanteService), e a
    // segunda pede `id=gt.<última>`. Devolver as mesmas 39 de novo faz o
    // app acusar cursor parado e abortar a carga: estante vazia, o
    // onboarding abre por cima de tudo e todo clique da varredura expira.
    const d = u.includes("/auth/v1/")
      ? SESSAO
      : u.includes("/rest/v1/obras?")
        ? u.includes("id=gt.")
          ? []
          : OBRAS
        : u.includes("/rest/v1/perfis")
          ? [{ user_id: "u1", username: "p", share_enabled: true }]
          : [];
    r.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "content-range": "0-39/39" },
      body: JSON.stringify(d),
    });
  });
  const p = await ctx.newPage();
  await p.addInitScript(
    ({ s }) => {
      localStorage.setItem("sb-estanty-demo-auth-token", JSON.stringify(s));
      localStorage.setItem("estante:guia-v1", "1");
      localStorage.setItem("estante:view", "lista");
      document.documentElement?.setAttribute("data-theme", "dark");
    },
    { s: SESSAO },
  );
  await p.goto(ALVO, { waitUntil: "domcontentloaded" });
  await p.waitForTimeout(900);
  return { ctx, p };
};

// Só o que está VISÍVEL: vários controles existem no DOM em toda largura
// e são escondidos por CSS (o rail no celular, a lupa no PC). Clicar num
// deles não é defeito do app — é o harness pedindo uma porta que aquela
// largura não tem, e por isso "sem porta" é pulado em silêncio.
const visivel = async (loc) => {
  const n = await loc.count();
  for (let i = 0; i < n; i++)
    if (await loc.nth(i).isVisible()) return loc.nth(i);
  return null;
};
const clicar = (sel) => async (p) => {
  const l = await visivel(p.locator(sel));
  if (!l) throw new Error("sem " + sel);
  await l.click({ timeout: 4000 });
};
const porNome = (re) => async (p) => {
  const l = await visivel(p.getByRole("button", { name: re }));
  if (!l) throw new Error("sem botao " + re);
  await l.click({ timeout: 4000 });
};

// ---------- dois destinos moram em lugares diferentes por largura ----------
// "Sortear" e "Estatísticas" são botões do rail acima de 1200px e itens
// do menu "⋯ Mais" abaixo dele. Procurar só pelo nome pulava as três
// faixas de baixo, que são justamente as apertadas.
const viaMenu = (re) => async (p) => {
  const menu = await visivel(
    p.locator(".menu-wrap button, .toolbar-mais, .mais-btn"),
  );
  if (menu) {
    await menu.click({ timeout: 4000 });
    await p.waitForTimeout(300);
  }
  // `menuitem`, e não `button`: o menu é um `role="menu"` de verdade, e
  // um `<button role="menuitem">` deixa de ser um botão para a árvore de
  // acessibilidade — `getByRole("button")` não o acha. Foi o que fez as
  // três faixas de baixo continuarem puladas na primeira tentativa.
  for (const papel of ["menuitem", "button"]) {
    const l = await visivel(p.getByRole(papel, { name: re }));
    if (l) return l.click({ timeout: 4000 });
  }
  throw new Error("sem botao " + re);
};

const CASOS = [
  { nome: "estante", agir: async () => {} },
  {
    nome: "modos-da-estante",
    agir: async (p) => {
      // No celular os rótulos somem do desenho, mas os ícones precisam
      // continuar com nome para leitores de tela e comandos de voz.
      const modos = p.getByRole("tablist", { name: "Modo de visualização" });
      for (const nome of ["Grade", "Compacto", "Lista"]) {
        const botao = modos.getByRole("tab", { name: nome, exact: true });
        await botao.click({ timeout: 4000 });
        if ((await botao.getAttribute("aria-selected")) !== "true")
          throw new Error(`A visualização ${nome} não foi selecionada`);
      }
    },
  },
  // A lupa do celular e a paleta do PC são a MESMA porta em larguras
  // diferentes; as duas entram para nenhuma faixa ficar sem busca.
  { nome: "busca", agir: clicar("header .mast-busca") },
  { nome: "paleta", agir: porNome(/^Buscar/i) },
  { nome: "filtros", agir: porNome(/Filtros/i) },
  { nome: "mais", agir: clicar(".menu-wrap button, .toolbar-mais, .mais-btn") },
  { nome: "nova-obra", agir: porNome(/Nova obra/i) },
  { nome: "guia", agir: porNome(/^Guia$/i) },
  { nome: "sortear", agir: viaMenu(/Sortear/i) },
  { nome: "estatisticas", agir: viaMenu(/Estat/i) },
  // Por NOME, e não por seletor: os três destinos existem em três peças
  // diferentes conforme a largura — barra de baixo no celular, botões do
  // cabeçalho entre 560 e 1200, rail acima disso. Um seletor de classe
  // cobria duas das três, e a do meio é a que menos gente olha.
  { nome: "social", agir: porNome(/^Social$/i) },
  // O rótulo virou "For you" (BottomNav.jsx); só o id ficou "alta".
  { nome: "em-alta", agir: porNome(/^(Em alta|For you)$/i) },
  { nome: "perfil", agir: porNome(/^Perfil$/i) },
  // ---------- dois estados que mudam o layout, não a tela ----------
  // O arquivo troca a lista inteira por outra; a seleção acende uma
  // barra fixa no rodapé e faz as listas reservarem 120px para ela. Os
  // dois são `position: fixed` novo em cima de uma página já montada, que
  // é exatamente o arranjo que a pergunta 1 existe para vigiar.
  { nome: "arquivadas", agir: viaMenu(/arquivad/i) },
  { nome: "selecao", agir: viaMenu(/Selecionar/i) },
];

// ---------- as bordas, e não só o meio ----------
// A lista tinha cinco larguras confortáveis. Os defeitos que as fotos
// acharam moravam nas BORDAS: o transbordo da grade era pior a 320px
// (+369) e a coluna de contexto — que reorganiza a estante inteira em
// duas colunas — só existe a partir de 1600. E o telefone deitado tem
// um cabeçalho próprio, de uma linha só.
//
// 320 é o telefone mais estreito que ainda se vende; 1920 é o monitor em
// que a coluna de contexto aparece; 844x390 é o deitado.
const LARGURAS = [
  [320, 568],
  [390, 844],
  [412, 900],
  [844, 390],
  [768, 1024],
  [1024, 800],
  [1440, 900],
  [1920, 1000],
];

const achados = [];
for (const [w, h] of LARGURAS) {
  for (const c of CASOS) {
    const { ctx, p } = await abrirPagina(w, h);
    let erro = null;
    try {
      await c.agir(p);
      await p.waitForTimeout(650);
    } catch (e) {
      erro = e.message.split("\n")[0];
    }
    // Uma linha por caso, para a saída dizer ONDE parou se parar: sem
    // isto, um clique que trava vira quinze minutos de silêncio.
    process.stderr.write(`${w}x${h} ${c.nome}${erro ? " (pulado)" : ""}\n`);
    if (!erro) {
      const r = await p.evaluate(AUDITORIA);
      const linhas = [];
      if (r.transbordo > 1)
        linhas.push(
          `  TRANSBORDO +${r.transbordo}px: ${r.culpados.join(" | ")}`,
        );
      for (const x of r.presos) linhas.push(`  FIXO PRESO: ${x}`);
      // O `.pular-conteudo` fica fora da janela DE PROPÓSITO até receber
      // foco: é o atalho "pular para o conteúdo", e some da lista.
      for (const x of r.foraDaJanela)
        if (!x.startsWith("a.pular-conteudo"))
          linhas.push(`  FORA DA JANELA: ${x}`);
      // A pergunta 4 só faz sentido na estante parada: as outras treze
      // abrem camada, menu ou barra de seleção, e rolar por baixo de uma
      // camada aberta mede outra coisa.
      if (c.nome === "estante") {
        await p.evaluate(() => window.scrollTo(0, 1500));
        await p.waitForTimeout(350);
        for (const x of await p.evaluate(CABECALHO_PRESO))
          linhas.push(`  CABEÇALHO PRESO: ${x}`);
      }
      if (linhas.length)
        achados.push(`${w}x${h} ${c.nome}\n${linhas.join("\n")}`);
    } else if (!/^sem /.test(erro)) {
      achados.push(`${w}x${h} ${c.nome}\n  ERRO: ${erro}`);
    }
    await ctx.close();
  }
}
await nav.close();
console.log(achados.length ? achados.join("\n") : "nada a relatar");
// Código de saída, e não só texto: sem ele um fluxo de CI que rode este
// arquivo passa verde relatando defeito, que é o pior dos dois mundos —
// a varredura roda, acha, e ninguém fica sabendo.
if (achados.length) process.exitCode = 1;
