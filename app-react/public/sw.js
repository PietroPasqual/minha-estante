// ---------- Service Worker ----------
// Faz cache do "esqueleto" do app (HTML/CSS/JS) para funcionar offline.
// Assim, se o usuário recarregar sem internet, a interface ainda abre.

// O nome do cache MUDA junto com o nome do app, e não é enfeite: este
// service worker guarda o esqueleto em HTML, que traz o título na tela.
// Sem trocar a chave, quem já usava continuaria vendo "Minha Estante"
// escrito no primeiro instante do carregamento, servido do cache antigo,
// até o React montar por cima. O `activate` apaga toda chave diferente
// desta, então a troca do nome é a própria invalidação.
const CACHE = "estanty-v3";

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

// estratégia: rede primeiro, cai no cache se offline
self.addEventListener("fetch", (e) => {
  const req = e.request;

  // só cuida de GET; não intercepta Supabase nem outras APIs
  if (req.method !== "GET") return;
  if (req.url.includes("supabase") || req.url.includes("/rest/") || req.url.includes("/auth/")) return;

  e.respondWith(
    fetch(req)
      .then((resp) => {
        // guarda uma cópia só de respostas boas e do mesmo domínio
        if (resp && resp.ok && resp.type === "basic" && !htmlOndeNaoDevia(req, resp)) {
          const copia = resp.clone();
          caches.open(CACHE).then((c) => c.put(req, copia));
        }
        return resp;
      })
      .catch(async () => {
        // offline: tenta o cache; se for navegação e não houver, cai na raiz
        const cacheado = await caches.match(req);
        if (cacheado) return cacheado;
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
      })
  );
});

// ---------- Push de capítulo novo ----------
// Recebe o aviso enviado pela Edge Function (veja /supabase).
self.addEventListener("push", (e) => {
  let dados = { titulo: "Capítulo novo", corpo: "Saiu capítulo novo de uma obra sua." };
  try { if (e.data) dados = { ...dados, ...e.data.json() }; } catch (err) {}

  e.waitUntil(
    self.registration.showNotification(dados.titulo, {
      body: dados.corpo,
      icon: "/icon-192.png",
      badge: "/icon-192.png",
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
