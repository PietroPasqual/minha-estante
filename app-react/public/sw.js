// ---------- Service Worker ----------
// Faz cache do "esqueleto" do app (HTML/CSS/JS) para funcionar offline.
// Assim, se o usuário recarregar sem internet, a interface ainda abre.

// O nome do cache MUDA junto com o nome do app, e não é enfeite: este
// service worker guarda o esqueleto em HTML, que traz o título na tela.
// Sem trocar a chave, quem já usava continuaria vendo "Minha Estante"
// escrito no primeiro instante do carregamento, servido do cache antigo,
// até o React montar por cima. O `activate` apaga toda chave diferente
// desta, então a troca do nome é a própria invalidação.
// A v5 troca a estratégia dos /assets/ (ver abaixo). Trocar a chave junto
// não é obrigatório para a correção, e é para a segurança: uma entrada
// ruim que tivesse sobrado de uma versão anterior à guarda do
// `htmlOndeNaoDevia` passaria a ser servida SEM perguntar à rede, e o
// app nunca mais montaria naquele aparelho. Um download a mais, uma vez,
// em troca de não deixar essa porta aberta.
const CACHE = "estanty-v5";

// ---------- o `skipWaiting()` FICA, e isso foi decidido ----------
// O desenho mais correto é o worker novo esperar na fila e só assumir
// quando a pessoa aceitar (`postMessage` → `skipWaiting`). Não foi feito,
// e o motivo não é preguiça:
//
// Quem espera na fila só assume quando TODA aba do app fecha. Num app
// que vive instalado no celular, com a aba viva por dias, isso adia a
// correção justamente para quem mais precisa dela — inclusive a correção
// de um deploy quebrado, que é o caso em que se quer o worker novo o
// quanto antes.
//
// E o incômodo que a fila evitaria já está tratado por outro caminho: o
// `hooks/useAtualizacao.js` avisa que há versão nova e oferece o botão,
// sem recarregar por baixo de quem está digitando. A pessoa continua
// escolhendo a hora; o que ela não escolhe é qual worker responde ao
// `fetch`, e para isso o novo é sempre a aposta melhor.
//
// O que o `skipWaiting()` NÃO conserta, e nada aqui conserta: a página
// já carregada continua com o `index.html` velho na memória, pedindo
// pedaços com os nomes antigos. Quem cuida disso é o `lib/adiado.js`.
self.addEventListener("install", () => {
  self.skipWaiting();
});

// limpa caches de versões anteriores ao ativar
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((chaves) =>
      Promise.all(chaves.filter((c) => c !== CACHE).map((c) => caches.delete(c)))
    ).then(() => self.clients.claim())
  );
});

// ---------- A armadilha do redirecionamento de página única ----------
// O app é uma SPA: a hospedagem devolve o `index.html` para QUALQUER
// caminho que não exista (é a regra `/* /index.html 200` do
// public/_redirects). Isso é o que faz recarregar /?share=... funcionar.
//
// Mas tem um efeito que só aparece depois de um deploy: os arquivos em
// /assets/ têm o conteúdo no nome (index-B1o_vpmP.js), e o deploy novo
// troca esse nome. Se o navegador ainda tiver um `index.html` velho, ele
// vai pedir um /assets/ que não existe mais — e em vez de 404 recebe o
// index.html com status 200. O navegador tenta ler HTML como módulo
// JavaScript, estoura, e o app NUNCA MONTA: fica no esqueleto para
// sempre. Sem 404 no registro de rede, o que torna a coisa difícil de
// enxergar.
//
// Guardar essa resposta no cache era o que transformava um tropeço numa
// pane permanente. Agora ela passa direto e não fica.
const htmlOndeNaoDevia = (req, resp) =>
  req.mode !== "navigate" && (resp.headers.get("content-type") || "").includes("text/html");

// Busca na rede e guarda a cópia. É o miolo das duas estratégias abaixo.
//
// ---------- a gravação precisa de `waitUntil` ----------
// O navegador pode ENCERRAR o service worker assim que a resposta é
// devolvida — ele não é uma página, é um processo que acorda por evento.
// Um `caches.open(...).then(...)` solto é trabalho que ninguém prometeu
// terminar, e a gravação pode nunca acontecer: o cache fica vazio, e o
// modo offline, que é a razão deste arquivo existir, não funciona.
//
// `e.waitUntil` é a promessa de "não me mate antes disto". Por isso o
// evento é passado até aqui em vez de a função se virar sozinha.
const daRede = (req, e) =>
  fetch(req).then((resp) => {
    // guarda uma cópia só de respostas boas e do mesmo domínio
    if (resp && resp.ok && resp.type === "basic" && !htmlOndeNaoDevia(req, resp)) {
      const copia = resp.clone();
      e.waitUntil(caches.open(CACHE).then((c) => c.put(req, copia)));
    }
    return resp;
  });

// ---------- /assets/ tem o hash do conteúdo no NOME ----------
// `index-B6BE84hi.js` não pode mudar de conteúdo sem mudar de nome — é
// o Vite quem garante isso. Perguntar à rede por ele é uma ida que nunca
// pode trazer resposta diferente da que já está guardada.
//
// São cinco arquivos, ~197 kB gzip, e a estratégia antiga pedia os cinco
// à rede em toda visita — o cache só entrava quando a rede falhava.
//
// Aqui a ordem se inverte: cache primeiro, rede só se não houver. O
// `index.html` (navegação) continua rede-primeiro, e é ele que faz o
// deploy novo ser visto — sem isso o app congelaria numa versão.
//
// ---------- o que NÃO foi medido, e por quê ----------
// Tentei medir isto no navegador, servindo o `dist/` e contando o que
// chega ao servidor. O número não vale: no headless o service worker
// não chegou a assumir o controle (`registros: 0`, nenhum cache criado),
// então as idas contadas eram "não há service worker", e não "o service
// worker perguntou primeiro". A decisão daqui é verificada por teste de
// unidade (src/lib/sw.test.js), que é onde ela realmente mora; o ganho
// de rede fica por conta do argumento, que é o hash no nome.
const ehImutavel = (req) => {
  try {
    return new URL(req.url).pathname.startsWith("/assets/");
  } catch {
    return false;
  }
};

// ---------- "sem rede" e "rede que não responde" não são a mesma coisa ----
// O `.catch` só entra quando o `fetch` REJEITA — offline de verdade, o
// avião ligado. A rede ruim não rejeita: ela pendura. Portal de wi-fi que
// não deixa sair, metrô, 3G no fim do sinal — o pedido fica aberto, o
// `respondWith` fica pendente, e a pessoa olha a tela em branco com uma
// cópia perfeitamente boa guardada a um centímetro dali.
//
// A espera só existe quando há resposta guardada: sem cópia, esperar é a
// única coisa que pode dar certo, e devolver 503 antes da hora seria
// trocar uma demora por uma falha.
//
// A busca NÃO é cancelada quando o tempo estoura. Ela segue e grava a
// versão nova no cache pelo `waitUntil` do `daRede` — quem esperou vê a
// página de antes agora, e a de agora no próximo carregamento. Cancelar
// economizaria bytes que já estavam quase todos na mão.
const LIMITE_DE_ESPERA = 5000;

const semRedeNemCache = async (req) => {
  if (req.mode === "navigate") {
    const raiz = await caches.match("/");
    if (raiz) return raiz;
  }
  // último recurso: resposta explícita em vez de undefined
  return new Response("Sem conexão e sem versão em cache.", {
    status: 503,
    statusText: "Offline",
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
};

const comEsperaLimitada = async (req, e) => {
  // A REDE PRIMEIRO, e a consulta ao cache depois: invertido, a
  // navegação passava a esperar uma leitura de cache antes de tocar na
  // rede — pouco, mas na direção errada num caminho que existe
  // justamente para ser rede-primeiro.
  //
  // `null` em vez de rejeitar: quem chama precisa distinguir "a rede
  // falhou" de "a rede demorou", e as duas terminam no mesmo lugar.
  const rede = daRede(req, e).then(
    (r) => r,
    () => null
  );
  const cacheado = await caches.match(req);

  if (!cacheado) return (await rede) || semRedeNemCache(req);

  const primeira = await Promise.race([
    rede,
    new Promise((r) => setTimeout(() => r(null), LIMITE_DE_ESPERA)),
  ]);
  return primeira || cacheado;
};

self.addEventListener("fetch", (e) => {
  const req = e.request;

  // ---------- o cache pertence ao Estanty, não à internet inteira ----------
  // Capas, fontes e APIs externas já têm as próprias regras de cache e
  // segurança. Interceptá-las aqui faz o pedido ser repetido pelo worker;
  // além de não ajudar no modo offline, essa segunda busca é submetida à
  // política de conexão do próprio sw.js. Foi assim que a Google Fonts
  // carregava na primeira visita e caía para a fonte reserva depois do
  // primeiro reload: só então o worker já controlava a página.
  //
  // Deixar pedidos externos passarem sem respondWith devolve a decisão ao
  // navegador, exatamente como seria sem service worker.
  let url;
  try {
    url = new URL(req.url);
  } catch {
    return;
  }
  if (req.method !== "GET" || url.origin !== self.location.origin) return;
  if (req.url.includes("/rest/") || req.url.includes("/auth/")) return;

  if (ehImutavel(req)) {
    e.respondWith(
      caches
        .match(req)
        .then((cacheado) => cacheado || daRede(req, e))
        // sem rede e sem cache: deixa o erro seguir como seguiria sem
        // service worker nenhum, para o `<script type=module>` disparar o
        // `error` que o index.html escuta
        .catch(() => fetch(req))
    );
    return;
  }

  e.respondWith(comEsperaLimitada(req, e));
});


// ---------- Push de capítulo novo ----------
// Recebe o aviso enviado pela Edge Function (veja /supabase).
self.addEventListener("push", (e) => {
  let dados = { titulo: "Capítulo novo", corpo: "Saiu capítulo novo de uma obra sua." };
  try { if (e.data) dados = { ...dados, ...e.data.json() }; } catch (err) {}

  e.waitUntil(
    self.registration.showNotification(dados.titulo, {
      body: dados.corpo,
      // ---------- este caminho não existia ----------
      // O arquivo chama-se `icone-192.png`, com E, como todo ícone do
      // public/ e como o manifest.json já apontava. Aqui estava
      // `icon-192.png`: toda notificação de capítulo novo pedia um
      // arquivo inexistente e saía com o ícone genérico do sistema, sem
      // erro nenhum em lugar nenhum — o navegador simplesmente desenha o
      // padrão dele quando o `icon` não carrega.
      icon: "/icone-192.png",
      badge: "/icone-192.png",
      tag: "capitulos-novos",
    })
  );
});

// tocar na notificação abre o app
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((lista) => {
      for (const c of lista) {
        if ("focus" in c) return c.focus();
      }
      return clients.openWindow("/");
    })
  );
});
