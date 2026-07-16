// ---------- Service Worker ----------
// Faz cache do "esqueleto" do app (HTML/CSS/JS) para funcionar offline.
// Assim, se o usuário recarregar sem internet, a interface ainda abre.

const CACHE = "minha-estante-v1";

// instala e guarda os arquivos base
self.addEventListener("install", (e) => {
  self.skipWaiting();
});

// limpa caches antigos ao ativar
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((chaves) =>
      Promise.all(chaves.filter((c) => c !== CACHE).map((c) => caches.delete(c)))
    )
  );
  self.clients.claim();
});

// estratégia: tenta a rede primeiro, cai no cache se offline
self.addEventListener("fetch", (e) => {
  // só cuida de navegação/GET (não mexe nas chamadas do Supabase)
  if (e.request.method !== "GET") return;
  if (e.request.url.includes("supabase")) return;

  e.respondWith(
    fetch(e.request)
      .then((resp) => {
        const copia = resp.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copia));
        return resp;
      })
      .catch(() => caches.match(e.request))
  );
});
