// @vitest-environment node
//
// Ambiente node: aqui se testa código que roda na BORDA da Cloudflare, e
// não no navegador. O `HTMLRewriter` é global de lá e não existe em lugar
// nenhum aqui — ele entra como dublê, e o que se verifica é quais metas a
// Function mandou trocar, que é a decisão dela.
import { describe, it, expect, beforeEach, vi } from "vitest";
import { onRequest } from "../../functions/_middleware";

const ENV = { VITE_SUPABASE_URL: "https://banco.invalid", VITE_SUPABASE_ANON_KEY: "chave" };

// Registra as trocas pedidas, para o teste poder olhar o que a Function
// decidiu em vez de olhar HTML.
let trocas;
class RewriterFalso {
  on(seletor, handler) {
    const el = { setAttribute: (_, v) => trocas.push([seletor, v]) };
    handler.element(el);
    return this;
  }
  transform(resposta) {
    return new Response("<html></html>", { headers: resposta.headers });
  }
}

const html = (corpo = "<html></html>") =>
  new Response(corpo, { headers: { "content-type": "text/html; charset=utf-8" } });

const chamar = ({ url, resposta = html(), env = ENV }) =>
  onRequest({ request: new Request(url), env, next: async () => resposta });

const respondeCom = (json, ok = true) => vi.fn(async () => ({ ok, json: async () => json }));

beforeEach(() => {
  trocas = [];
  globalThis.HTMLRewriter = RewriterFalso;
});

// ---------- o caminho de todo mundo ----------
// A esmagadora maioria dos pedidos não tem `?share=`. Para eles a Function
// não pode fazer NADA além de deixar passar — nem uma ida ao banco.
describe("sem o link compartilhado, não faz nada", () => {
  it("página normal passa direto e não consulta o banco", async () => {
    globalThis.fetch = respondeCom([{ dono: "Pietro", obras: 39, lendo: 12 }]);
    const r = await chamar({ url: "https://estanty.com.br/" });
    expect(await r.text()).toBe("<html></html>");
    expect(trocas).toEqual([]);
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  // O `next()` também devolve JS, CSS e imagem. Passar o HTMLRewriter num
  // bundle seria trabalho jogado fora em cada arquivo do site.
  it("o que não é HTML passa intocado", async () => {
    globalThis.fetch = respondeCom([{ dono: "Pietro", obras: 39, lendo: 12 }]);
    const js = new Response("console.log(1)", {
      headers: { "content-type": "application/javascript" },
    });
    const r = await chamar({ url: "https://estanty.com.br/x.js?share=abc", resposta: js });
    expect(await r.text()).toBe("console.log(1)");
    expect(trocas).toEqual([]);
  });
});

describe("com o link, o cartão vira o da pessoa", () => {
  it("troca o título, a descrição e o alt da imagem", async () => {
    globalThis.fetch = respondeCom([{ dono: "Pietro", obras: 39, lendo: 12 }]);
    await chamar({ url: "https://estanty.com.br/?share=abc" });
    expect(trocas).toEqual([
      ['meta[property="og:title"]', "A estante do Pietro 📚"],
      [
        'meta[property="og:description"]',
        "39 obras · 12 em leitura agora. Veja a estante completa no Estanty.",
      ],
      ['meta[property="og:image:alt"]', "A estante do Pietro 📚"],
    ]);
  });

  it("manda o token para o banco, e nada além dele", async () => {
    globalThis.fetch = respondeCom([{ dono: "Pietro", obras: 39, lendo: 12 }]);
    await chamar({ url: "https://estanty.com.br/?share=token-123" });
    const [endereco, opcoes] = globalThis.fetch.mock.calls[0];
    expect(endereco).toBe("https://banco.invalid/rest/v1/rpc/resumo_publico");
    expect(JSON.parse(opcoes.body)).toEqual({ share: "token-123" });
  });

  // O robots.txt barra `?share=`, mas só vale para quem o lê — o robô do
  // WhatsApp não é buscador e busca assim mesmo. Este cabeçalho é a
  // segunda tranca.
  it("marca a página como noindex", async () => {
    globalThis.fetch = respondeCom([{ dono: "Pietro", obras: 39, lendo: 12 }]);
    const r = await chamar({ url: "https://estanty.com.br/?share=abc" });
    expect(r.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
  });
});

// ---------- nada aqui pode quebrar a página ----------
// Uma prévia bonita não vale uma estante que não abre. Toda falha cai na
// resposta original.
describe("qualquer falha entrega a página normal", () => {
  it("estante desligada: o banco devolve vazio", async () => {
    globalThis.fetch = respondeCom([]);
    const r = await chamar({ url: "https://estanty.com.br/?share=desligada" });
    expect(await r.text()).toBe("<html></html>");
    expect(trocas).toEqual([]);
  });

  it("a função ainda não existe no banco", async () => {
    globalThis.fetch = respondeCom({ code: "42883" }, false);
    await chamar({ url: "https://estanty.com.br/?share=abc" });
    expect(trocas).toEqual([]);
  });

  // Se o servidor diz que deu erro, o corpo não vale — mesmo que ele
  // pareça uma resposta boa. Sem esta regra, um 500 com corpo de cache
  // viraria cartão.
  it("resposta de erro é descartada mesmo com corpo válido", async () => {
    globalThis.fetch = respondeCom([{ dono: "Pietro", obras: 39, lendo: 12 }], false);
    await chamar({ url: "https://estanty.com.br/?share=abc" });
    expect(trocas).toEqual([]);
  });

  it("rede caída não derruba a página", async () => {
    globalThis.fetch = vi.fn(async () => {
      throw new Error("sem rede");
    });
    const r = await chamar({ url: "https://estanty.com.br/?share=abc" });
    expect(await r.text()).toBe("<html></html>");
  });

  it("JSON quebrado não derruba a página", async () => {
    globalThis.fetch = vi.fn(async () => ({
      ok: true,
      json: async () => {
        throw new Error("json inválido");
      },
    }));
    const r = await chamar({ url: "https://estanty.com.br/?share=abc" });
    expect(await r.text()).toBe("<html></html>");
  });

  // Sem as variáveis no painel do Pages, a Function não tem para onde
  // perguntar. Ela não pode nem tentar.
  it("sem credenciais, não chama ninguém", async () => {
    globalThis.fetch = respondeCom([{ dono: "Pietro", obras: 39, lendo: 12 }]);
    const r = await chamar({ url: "https://estanty.com.br/?share=abc", env: {} });
    expect(globalThis.fetch).not.toHaveBeenCalled();
    expect(await r.text()).toBe("<html></html>");
  });

  it("estante vazia fica com a prévia genérica", async () => {
    globalThis.fetch = respondeCom([{ dono: "Ana", obras: 0, lendo: 0 }]);
    await chamar({ url: "https://estanty.com.br/?share=abc" });
    expect(trocas).toEqual([]);
  });
});

// ---------- estanty.com.br/<nick> ----------
// O perfil aberto a todos (PerfilPublico.jsx) é para quem tem o @, e não
// para o buscador. O cabeçalho sai sem consultar o banco — e por isso
// igual para @nick que existe e que não existe.
describe("o perfil pelo endereço", () => {
  it("marca /<nick> como noindex, sem ir ao banco", async () => {
    globalThis.fetch = respondeCom([]);
    const r = await chamar({ url: "https://estanty.com.br/pietro" });
    expect(r.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
    expect(await r.text()).toBe("<html></html>");
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it.each([
    "https://estanty.com.br/",
    "https://estanty.com.br/ajuda",
    "https://estanty.com.br/onde-parei/",
  ])("%s não é perfil, e passa sem o cabeçalho", async (url) => {
    const r = await chamar({ url });
    expect(r.headers.get("X-Robots-Tag")).toBeNull();
  });

  it("o que não é HTML no mesmo caminho passa intocado", async () => {
    const js = new Response("x", { headers: { "content-type": "application/javascript" } });
    const r = await chamar({ url: "https://estanty.com.br/pietro", resposta: js });
    expect(r.headers.get("X-Robots-Tag")).toBeNull();
  });
});
