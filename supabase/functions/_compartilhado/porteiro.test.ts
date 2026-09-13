import { describe, expect, it, vi } from "vitest";
import {
  criarCache,
  criarLimite,
  erroDaFonte,
  erroInterno,
  identificarChamador,
  lerCorpo,
  recusarExcesso,
  recusarMetodo,
  subDoToken,
  termoDeBusca,
} from "./porteiro";

const CORS = { "Access-Control-Allow-Origin": "*" };

const pedido = (init: RequestInit & { corpo?: string } = {}) =>
  new Request("https://x/buscar", {
    method: init.method ?? "POST",
    headers: init.headers,
    body: init.corpo,
  });

// Um JWT de mentira: só o meio importa, e ninguém verifica assinatura
// aqui — quem verifica é o gateway do Supabase.
const jwt = (corpo: object) =>
  `cabecalho.${btoa(JSON.stringify(corpo)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")}.assinatura`;

// ---------- método ----------
// `req.method === "GET" ? ... : await req.json()` mandava PUT, DELETE e
// PATCH para o ramo do POST.
describe("o método", () => {
  it.each(["GET", "POST"])("%s passa quando é permitido", (method) => {
    expect(recusarMetodo(pedido({ method }), ["GET", "POST", "OPTIONS"], CORS)).toBeNull();
  });

  // TRACE ficou de fora: o próprio construtor de `Request` o recusa.
  it.each(["PUT", "DELETE", "PATCH", "HEAD"])("%s é recusado", (method) => {
    const r = recusarMetodo(pedido({ method }), ["GET", "POST", "OPTIONS"], CORS);
    expect(r?.status).toBe(405);
  });

  it("a recusa diz o que aceita", () => {
    const r = recusarMetodo(pedido({ method: "PUT" }), ["GET", "POST"], CORS);
    expect(r?.headers.get("Allow")).toBe("GET, POST");
  });

  it("e continua mandando o CORS: senão o navegador esconde o 405", () => {
    const r = recusarMetodo(pedido({ method: "PUT" }), ["GET"], CORS);
    expect(r?.headers.get("Access-Control-Allow-Origin")).toBe("*");
  });
});

// ---------- quem está chamando ----------
describe("identificar quem chama", () => {
  it("com sessão, é a conta", () => {
    const req = pedido({
      headers: { authorization: `Bearer ${jwt({ sub: "u1" })}` },
    });
    expect(identificarChamador(req)).toBe("u:u1");
  });

  it("sem sessão, é o IP", () => {
    expect(identificarChamador(pedido({ headers: { "x-forwarded-for": "1.2.3.4" } }))).toBe(
      "ip:1.2.3.4"
    );
  });

  // O `x-forwarded-for` acumula os proxies do caminho; o cliente é o
  // primeiro.
  it("com vários proxies, fica o primeiro", () => {
    const req = pedido({
      headers: { "x-forwarded-for": "1.2.3.4, 10.0.0.1, 10.0.0.2" },
    });
    expect(identificarChamador(req)).toBe("ip:1.2.3.4");
  });

  it("sem nada, cai num balde só", () => {
    expect(identificarChamador(pedido())).toBe("anonimo");
  });

  it.each(["", "nada", "a.b", "a.b.c.d", "Bearer "])("token inválido (%p) não vira conta", (t) => {
    expect(subDoToken(t)).toBeNull();
  });

  it("token sem sub também não", () => {
    expect(subDoToken(jwt({ email: "x@y" }))).toBeNull();
  });
});

// ---------- limite de chamadas ----------
describe("o limite por chamador", () => {
  it("deixa passar até o teto", () => {
    const permitir = criarLimite({ janelaMs: 60_000, maximo: 3 });
    expect([1, 2, 3].map(() => permitir("u:1", 1000))).toEqual([true, true, true]);
  });

  it("e barra do teto em diante", () => {
    const permitir = criarLimite({ janelaMs: 60_000, maximo: 3 });
    for (let i = 0; i < 3; i++) permitir("u:1", 1000);
    expect(permitir("u:1", 1000)).toBe(false);
    expect(permitir("u:1", 1000)).toBe(false);
  });

  // Barrar um não pode barrar os outros.
  it("cada chamador tem o seu balde", () => {
    const permitir = criarLimite({ janelaMs: 60_000, maximo: 1 });
    permitir("u:1", 1000);
    expect(permitir("u:1", 1000)).toBe(false);
    expect(permitir("u:2", 1000), "o limite de um vazou para o outro").toBe(true);
  });

  it("passada a janela, libera de novo", () => {
    const permitir = criarLimite({ janelaMs: 60_000, maximo: 1 });
    permitir("u:1", 1000);
    expect(permitir("u:1", 1000)).toBe(false);
    expect(permitir("u:1", 62_000)).toBe(true);
  });

  it("a recusa manda o Retry-After", () => {
    expect(recusarExcesso(CORS, 60_000).headers.get("Retry-After")).toBe("60");
    expect(recusarExcesso(CORS, 60_000).status).toBe(429);
  });
});

// ---------- tamanho da entrada ----------
describe("o corpo da requisição", () => {
  it("mede o limite em bytes, inclusive para texto multibyte", async () => {
    const corpo = JSON.stringify({ nome: "á".repeat(2500) });
    expect(corpo.length).toBeLessThan(4096);
    expect(await lerCorpo(pedido({ corpo }))).toEqual({ excedeu: true });
  });

  it("interrompe o fluxo quando excede o limite sem consumir o resto", async () => {
    const cancel = vi.fn();
    let produzidos = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        produzidos++;
        controller.enqueue(new Uint8Array(4096));
        if (produzidos === 100) controller.close();
      },
      cancel,
    });
    const req = new Request("https://x/buscar", {
      method: "POST",
      body,
      duplex: "half",
    } as RequestInit);
    expect(await lerCorpo(req)).toEqual({ excedeu: true });
    expect(cancel).toHaveBeenCalledOnce();
    expect(produzidos).toBeLessThan(100);
  });

  it("decodifica caracteres divididos entre pedaços do fluxo", async () => {
    const bytes = new TextEncoder().encode(JSON.stringify({ nome: "Ação 📚" }));
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        for (const byte of bytes) controller.enqueue(new Uint8Array([byte]));
        controller.close();
      },
    });
    const req = new Request("https://x/buscar", {
      method: "POST",
      body,
      duplex: "half",
    } as RequestInit);
    expect(await lerCorpo(req)).toEqual({ dados: { nome: "Ação 📚" } });
  });

  it("um termo normal passa", async () => {
    const r = await lerCorpo(pedido({ corpo: JSON.stringify({ nome: "Frieren" }) }));
    expect(r).toEqual({ dados: { nome: "Frieren" } });
  });

  it("corpo gigante é recusado", async () => {
    const r = await lerCorpo(pedido({ corpo: JSON.stringify({ nome: "x".repeat(9000) }) }));
    expect(r).toEqual({ excedeu: true });
  });

  // O `content-length` é do cliente e pode mentir: quem decide é o que
  // foi lido.
  it("content-length mentindo para menos não passa", async () => {
    const req = pedido({
      corpo: JSON.stringify({ nome: "x".repeat(9000) }),
      headers: { "content-length": "10" },
    });
    expect(await lerCorpo(req)).toEqual({ excedeu: true });
  });

  it("corpo quebrado vira objeto vazio, e não estouro", async () => {
    expect(await lerCorpo(pedido({ corpo: "{{{" }))).toEqual({ dados: {} });
  });

  it("corpo que não é objeto também", async () => {
    expect(await lerCorpo(pedido({ corpo: '"texto"' }))).toEqual({ dados: {} });
  });
});

describe("o termo de busca", () => {
  it("aceita um nome normal", () => {
    expect(termoDeBusca("  Frieren  ")).toBe("Frieren");
  });

  it.each([null, undefined, 42, {}, [], "ab", "  "])("recusa %p", (v) => {
    expect(termoDeBusca(v)).toBeNull();
  });

  // Corta em vez de recusar: quem colou um parágrafo por engano ainda
  // recebe uma busca, e o catálogo não recebe o parágrafo.
  it("um termo longo demais é cortado, não recusado", () => {
    const cortado = termoDeBusca("a".repeat(500));
    expect(cortado).toHaveLength(120);
  });
});

// ---------- respostas guardadas ----------
describe("o cache das buscas", () => {
  it("devolve o que guardou", () => {
    const c = criarCache<number>({ ttlMs: 1000 });
    c.gravar("frieren", 7, 0);
    expect(c.ler("frieren", 500)).toBe(7);
  });

  it("esquece depois do prazo", () => {
    const c = criarCache<number>({ ttlMs: 1000 });
    c.gravar("frieren", 7, 0);
    expect(c.ler("frieren", 1500)).toBeUndefined();
  });

  it("o que nunca entrou não sai", () => {
    expect(criarCache<number>({ ttlMs: 1000 }).ler("nada")).toBeUndefined();
  });

  // Sem teto, um processo que vive horas guarda tudo o que já foi
  // buscado.
  it("não cresce além do teto", () => {
    const c = criarCache<number>({ ttlMs: 10_000, maximo: 3 });
    for (let i = 0; i < 10; i++) c.gravar(`k${i}`, i, 0);
    expect(c.tamanho).toBe(3);
    expect(c.ler("k0", 0), "o mais velho devia ter saído").toBeUndefined();
    expect(c.ler("k9", 0)).toBe(9);
  });
});

// ---------- o erro que a resposta pode contar ----------
// `json({ erro: String(e) }, 500)` devolvia a mensagem crua: caminho de
// arquivo, nome de variável de ambiente, pedaço de URL com chave.
describe("as mensagens de erro", () => {
  it("o erro interno não conta nada de dentro", async () => {
    const corpo = await erroInterno(CORS).json();
    expect(JSON.stringify(corpo)).not.toMatch(/Deno|env|api_key|https?:\/\/|\.ts|at \w/);
  });

  it("a falha da fonte diz que foi lá fora, sem repetir o que ela disse", async () => {
    const r = erroDaFonte(CORS);
    expect(r.status).toBe(502);
    expect(JSON.stringify(await r.json())).not.toMatch(/\d{3}/);
  });
});
