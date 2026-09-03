import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

// ---------- por que o service worker tem teste de unidade ----------
// Ele decide o que vem da rede e o que vem do cache, e errar ali tem
// dois desfechos ruins e silenciosos: o app congelado numa versão
// antiga, ou o modo offline que não funciona.
//
// Medir isso num navegador de verdade não deu certo: no headless o
// service worker não chegou a assumir o controle da página (`registros:
// 0`, nenhum cache criado), então o que se contava era a ausência dele.
// Aqui o arquivo é executado com um `self`, um `caches` e um `fetch` de
// mentira, e o que se verifica é a DECISÃO — que é a parte que é nossa.

const codigo = readFileSync(resolve(process.cwd(), "public/sw.js"), "utf8");

// Monta um mundo falso e roda o sw.js dentro dele, guardando os
// ouvintes que ele registrar.
function montarMundo({ noCache = {}, respostaDaRede, redeFalha = false, redePendura = false } = {}) {
  const ouvintes = {};
  const guardado = new Map(Object.entries(noCache));
  const registros = { put: [], waitUntil: 0, fetches: [] };

  const cacheFalso = {
    put: (req, resp) => {
      registros.put.push(req.url);
      guardado.set(req.url, resp);
      return Promise.resolve();
    },
    keys: () => Promise.resolve([...guardado.keys()]),
  };
  const caches = {
    match: (req) => Promise.resolve(guardado.get(req.url || req)),
    open: () => Promise.resolve(cacheFalso),
    keys: () => Promise.resolve(["estanty-v5"]),
    delete: () => Promise.resolve(true),
  };
  const fetch = vi.fn((req) => {
    registros.fetches.push(req.url);
    if (redeFalha) return Promise.reject(new TypeError("offline"));
    // rede ruim não rejeita: ela pendura. É o caso que o `.catch` nunca
    // pegou, e o que a espera limitada existe para atender.
    if (redePendura) return new Promise(() => {});
    return Promise.resolve(
      respostaDaRede || {
        ok: true,
        type: "basic",
        headers: { get: () => "text/javascript" },
        clone: () => ({ corpo: "cópia" }),
        corpo: "da rede",
      }
    );
  });

  const self = {
    location: { origin: "https://estanty.com.br" },
    addEventListener: (nome, fn) => (ouvintes[nome] = fn),
    skipWaiting: () => {},
    clients: { claim: () => Promise.resolve(), matchAll: () => Promise.resolve([]) },
    registration: { showNotification: () => {} },
  };

  const rodar = new Function(
    "self",
    "caches",
    "fetch",
    "Response",
    "clients",
    "URL",
    codigo + "\n//# sourceURL=sw.js"
  );
  rodar(self, caches, fetch, class Resposta {}, self.clients, URL);

  return { ouvintes, registros, guardado, fetch };
}

// Um FetchEvent de mentira: guarda o que foi respondido e conta as
// promessas entregues ao `waitUntil`.
function evento(url, { method = "GET", mode = "no-cors" } = {}) {
  const e = {
    request: { url, method, mode },
    respondida: null,
    esperas: [],
    respondWith: (p) => (e.respondida = p),
    waitUntil: (p) => e.esperas.push(p),
  };
  return e;
}

const ASSET = "https://estanty.com.br/assets/index-B6BE84hi.js";
const PAGINA = "https://estanty.com.br/";

let mundo;
beforeEach(() => {
  mundo = null;
});

describe("arquivo de /assets/ vem do cache sem perguntar à rede", () => {
  // O nome carrega o hash do conteúdo: `index-B6BE84hi.js` não pode
  // mudar sem mudar de nome. Perguntar à rede é uma ida que nunca traz
  // resposta diferente.
  it("com a cópia guardada, a rede não é tocada", async () => {
    mundo = montarMundo({ noCache: { [ASSET]: { corpo: "do cache" } } });
    const e = evento(ASSET);
    mundo.ouvintes.fetch(e);
    await expect(e.respondida).resolves.toEqual({ corpo: "do cache" });
    expect(mundo.fetch).not.toHaveBeenCalled();
  });

  it("sem a cópia, busca e guarda", async () => {
    mundo = montarMundo();
    const e = evento(ASSET);
    mundo.ouvintes.fetch(e);
    await e.respondida;
    await Promise.all(e.esperas);
    expect(mundo.registros.fetches).toEqual([ASSET]);
    expect(mundo.registros.put).toEqual([ASSET]);
  });
});

describe("a navegação continua perguntando à rede", () => {
  // É isto que faz um deploy novo ser visto. Servir o index.html do
  // cache congelaria o app na versão em que a pessoa estava.
  it("mesmo com cópia guardada, a rede vem primeiro", async () => {
    mundo = montarMundo({
      noCache: { [PAGINA]: { corpo: "index velho" } },
      respostaDaRede: {
        ok: true,
        type: "basic",
        headers: { get: () => "text/html" },
        clone: () => ({}),
        corpo: "index novo",
      },
    });
    const e = evento(PAGINA, { mode: "navigate" });
    mundo.ouvintes.fetch(e);
    await expect(e.respondida).resolves.toMatchObject({ corpo: "index novo" });
    expect(mundo.registros.fetches).toEqual([PAGINA]);
  });

  it("sem rede, cai na cópia guardada", async () => {
    mundo = montarMundo({ noCache: { [PAGINA]: { corpo: "index velho" } }, redeFalha: true });
    const e = evento(PAGINA, { mode: "navigate" });
    mundo.ouvintes.fetch(e);
    await expect(e.respondida).resolves.toEqual({ corpo: "index velho" });
  });
});

// ---------- a gravação precisa de waitUntil ----------
// O navegador pode encerrar o service worker assim que a resposta é
// devolvida. Um `caches.open(...).then(...)` solto é trabalho que
// ninguém prometeu terminar — e o cache fica vazio, sem erro em lugar
// nenhum. Só se descobre offline, quando o app não abre.
describe("a gravação no cache é prometida ao navegador", () => {
  it("o put entra num waitUntil", async () => {
    mundo = montarMundo();
    const e = evento(ASSET);
    mundo.ouvintes.fetch(e);
    await e.respondida;
    expect(e.esperas.length, "a gravação ficou solta: o SW pode morrer antes").toBeGreaterThan(0);
    await Promise.all(e.esperas);
    expect(mundo.registros.put).toEqual([ASSET]);
  });
});

// ---------- a armadilha do redirecionamento de página única ----------
// A hospedagem devolve o index.html para qualquer caminho que não
// exista. Depois de um deploy, um index.html velho pede um /assets/ que
// sumiu — e recebe HTML com status 200 em vez de 404. Guardar isso no
// cache transforma um tropeço em pane permanente: o navegador tenta ler
// HTML como módulo e o app nunca monta.
describe("HTML respondido no lugar de um asset não é guardado", () => {
  it("passa direto e não fica", async () => {
    mundo = montarMundo({
      respostaDaRede: {
        ok: true,
        type: "basic",
        headers: { get: () => "text/html; charset=utf-8" },
        clone: () => ({}),
        corpo: "<!doctype html>",
      },
    });
    const e = evento(ASSET);
    mundo.ouvintes.fetch(e);
    await e.respondida;
    await Promise.all(e.esperas);
    expect(mundo.registros.put, "HTML foi guardado sob a URL de um asset").toEqual([]);
  });
});

describe("o que não é nosso passa sem ser tocado", () => {
  for (const [nome, url] of [
    ["Google Fonts", "https://fonts.googleapis.com/css2?family=Anton"],
    ["arquivo da fonte", "https://fonts.gstatic.com/s/anton/v25/font.woff2"],
    ["capa externa", "https://s4.anilist.co/file/anilistcdn/media/manga/cover/large/x.jpg"],
    ["Supabase", "https://abc.supabase.co/rest/v1/obras"],
    ["autenticação", "https://abc.supabase.co/auth/v1/token"],
  ]) {
    it(`${nome} não é interceptado`, () => {
      mundo = montarMundo();
      const e = evento(url);
      mundo.ouvintes.fetch(e);
      expect(e.respondida, `${nome} passou pelo service worker`).toBe(null);
    });
  }

  it("POST não é interceptado", () => {
    mundo = montarMundo();
    const e = evento(ASSET, { method: "POST" });
    mundo.ouvintes.fetch(e);
    expect(e.respondida).toBe(null);
  });
});

// ---------- a rede que pendura ----------
// O `.catch` de sempre só entra quando o `fetch` REJEITA: avião ligado,
// offline de verdade. Portal de wi-fi que não deixa sair, metrô, sinal no
// fim — nada disso rejeita. O pedido fica aberto e a pessoa olha tela
// branca com uma cópia boa guardada a um centímetro dali.
describe("rede que não responde não segura a tela para sempre", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("com cópia guardada, ela entra depois da espera", async () => {
    mundo = montarMundo({ noCache: { [PAGINA]: { corpo: "index velho" } }, redePendura: true });
    const e = evento(PAGINA, { mode: "navigate" });
    mundo.ouvintes.fetch(e);

    // a rede foi perguntada primeiro — isto continua sendo rede-primeiro
    expect(mundo.registros.fetches).toEqual([PAGINA]);
    await vi.advanceTimersByTimeAsync(5000);
    await expect(e.respondida).resolves.toMatchObject({ corpo: "index velho" });
  });

  it("sem cópia guardada, espera — não devolve 503 antes da hora", async () => {
    mundo = montarMundo({ redePendura: true });
    const e = evento(PAGINA, { mode: "navigate" });
    mundo.ouvintes.fetch(e);

    await vi.advanceTimersByTimeAsync(60000);
    // nada resolveu: sem alternativa guardada, esperar é a única coisa
    // que ainda pode dar certo, e um 503 na hora seria trocar demora por
    // falha
    const corrida = await Promise.race([
      e.respondida.then(() => "respondeu"),
      Promise.resolve("ainda esperando"),
    ]);
    expect(corrida).toBe("ainda esperando");
  });
});

// ---------- o ícone do aviso apontava para um arquivo que não existe ----
// `icon-192.png` sem o E. O navegador não reclama: ele desenha o ícone
// genérico do sistema e segue. O teste é geral de propósito — o que não
// pode voltar é QUALQUER caminho do sw.js sem arquivo no public/.
describe("todo arquivo que o service worker cita existe", () => {
  it("os caminhos de imagem apontam para arquivos de verdade", () => {
    const citados = [...codigo.matchAll(/"(\/[a-z0-9._-]+\.(?:png|svg|webmanifest|json))"/gi)].map(
      (m) => m[1]
    );
    expect(citados.length, "nenhum caminho citado — o teste parou de olhar").toBeGreaterThan(0);
    const faltando = citados.filter(
      (c) => !existsSync(resolve(process.cwd(), "public" + c))
    );
    expect(faltando).toEqual([]);
  });
});
