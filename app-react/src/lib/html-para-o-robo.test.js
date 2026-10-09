// @vitest-environment node
//
// Ambiente node, e não o jsdom padrão da suíte: este teste roda o plugin
// do Vite de verdade, e o plugin usa o esbuild para resolver os imports
// sem extensão do lib/apresentacao.js. O esbuild recusa rodar dentro do
// jsdom — ele checa que `new TextEncoder().encode("")` é um Uint8Array
// do próprio realm, e o do jsdom não é.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import apresentacaoNoHtml, { escapar } from "../../plugins/apresentacao-no-html";
import { BORDAO, TAGLINE, SUBTITULO, destaquesDaApresentacao } from "./apresentacao";
import { EMAIL_SUPORTE, USO_ATUAL } from "./informacoesPublicas";

// ---------- o que o rastreador lê sem rodar JavaScript ----------
// O `<body>` entregue tinha só `<h1>Estanty</h1>` e três retângulos de
// esqueleto: toda a apresentação só existia depois de o React montar. O
// Google renderiza JS numa segunda passada, atrasada; o Bing e os
// rastreadores de IA, na prática, não rodam.
//
// Este teste roda o plugin de verdade sobre o index.html de verdade —
// não sobre um HTML de mentira —, porque o valor está justamente em o
// arquivo real continuar tendo os ganchos que o plugin procura.
const raiz = path.resolve(__dirname, "../..");
const html = fs.readFileSync(path.join(raiz, "index.html"), "utf8");
const transformar = (entrada = html) => apresentacaoNoHtml().transformIndexHtml(entrada);

const noscriptDe = (saida) => saida.match(/<noscript>([\s\S]*?)<\/noscript>/)[1];
const jsonLdDe = (saida) =>
  JSON.parse(saida.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);

describe("a apresentação vai para o HTML", () => {
  it("a tagline e o subtítulo entram no noscript", async () => {
    const bloco = noscriptDe(await transformar());
    expect(bloco).toContain(TAGLINE);
    expect(bloco).toContain(SUBTITULO);
  });

  // ---------- a mesma ordem da recepção ----------
  // O bordão é o título da primeira tela; para quem não roda JavaScript
  // ele tem de ser a primeira coisa também, com a tagline explicando
  // logo depois. Em caixa normal: a caixa alta é do CSS, e o robô lê o
  // texto.
  it("o noscript começa pelo bordão, e a tagline vem em seguida", async () => {
    const bloco = noscriptDe(await transformar());
    expect(bloco).toMatch(new RegExp(`^\\s*<h2>${BORDAO}</h2>\\s*<p>${TAGLINE}</p>`));
    expect(bloco).not.toContain(BORDAO.toUpperCase());
  });

  // A descrição para busca e compartilhamento continua sendo a que
  // descreve — o bordão não diz o que o app faz.
  it('o `<meta name="description">` e as tags `og:` não mudam', async () => {
    const saida = await transformar();
    const meta = (nome) => html.match(new RegExp(`<meta ${nome}[^>]*>`))?.[0];
    for (const nome of ['name="description"', 'property="og:title"', 'property="og:description"']) {
      expect(meta(nome), `sumiu a tag ${nome}`).toBeTruthy();
      expect(saida).toContain(meta(nome));
      expect(meta(nome)).not.toContain(BORDAO);
    }
  });

  // ---------- a derivação do Guia é o ponto ----------
  // Os destaques SAEM de lib/guia.js. Se alguém renomear um verbete lá, a
  // apresentação muda sozinha — e o HTML tem de mudar junto, senão volta
  // a existir a segunda fonte de verdade que o lib/apresentacao.js foi
  // escrito para evitar.
  it("os seis destaques são exatamente os da apresentação", async () => {
    const bloco = noscriptDe(await transformar());
    const destaques = destaquesDaApresentacao();
    expect(destaques).toHaveLength(6);
    for (const d of destaques) {
      expect(bloco, `faltou o destaque "${d.nome}"`).toContain(d.nome);
      expect(bloco, `faltou a descrição de "${d.nome}"`).toContain(d.desc);
    }
  });

  it("o bloco fica dentro do body, e não da cabeça", async () => {
    const saida = await transformar();
    expect(saida.indexOf("<noscript>")).toBeGreaterThan(saida.indexOf("</head>"));
  });

  // Texto escondido com CSS para o robô ler é o padrão que buscador pune.
  // O `<noscript>` é honesto: é de fato o que um cliente sem JavaScript
  // recebe, e quem tem JavaScript nunca o vê.
  it("não esconde nada com CSS", async () => {
    const bloco = noscriptDe(await transformar());
    expect(bloco).not.toMatch(/display\s*:\s*none|visibility\s*:\s*hidden|hidden/i);
  });

  it("o noscript só tem as tags que o plugin escreve", async () => {
    const bloco = noscriptDe(await transformar());
    const tags = [...bloco.matchAll(/<(\/?[a-z0-9]+)/gi)].map((m) => m[1].toLowerCase());
    expect(new Set(tags)).toEqual(
      new Set(["h2", "/h2", "p", "/p", "ul", "/ul", "li", "/li", "strong", "/strong", "a", "/a"])
    );
  });

  it("informa gratuidade e suporte também sem JavaScript", async () => {
    const bloco = noscriptDe(await transformar());
    expect(bloco).toContain(USO_ATUAL);
    expect(bloco).toContain(`href="mailto:${EMAIL_SUPORTE}"`);
    expect(bloco).toContain(`>${EMAIL_SUPORTE}</a>`);
  });

  // ---------- este teste existe por causa de um mutante ----------
  // Nenhuma descrição de hoje tem `<` ou `&`, então apagar o escape
  // inteiro não mudava uma vírgula do HTML gerado: o teste acima passava
  // verde. Quem tem de ser testado é a função, com a entrada que ela
  // existe para tratar.
  it("escapa o que quebraria a página", () => {
    expect(escapar('Mangá & <script>alert("x")</script>')).toBe(
      "Mangá &amp; &lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;"
    );
  });

  it("o & vira &amp; antes de tudo, e não escapa duas vezes", () => {
    expect(escapar("a & b")).toBe("a &amp; b");
    expect(escapar("&lt;")).toBe("&amp;lt;");
  });
});

describe("o canonical e o JSON-LD", () => {
  const ogUrl = html.match(/property="og:url"\s+content="([^"]+)"/)[1];

  // O domínio já mora em quatro arquivos, com um teste segurando os
  // quatro. Estas duas tags o LEEM do og:url em vez de virarem o quinto e
  // o sexto lugar para esquecer.
  it("o canonical usa o mesmo endereço do og:url", async () => {
    const saida = await transformar();
    const m = saida.match(/<link rel="canonical" href="([^"]+)"/);
    expect(m, "faltou o canonical").not.toBeNull();
    expect(m[1]).toBe(ogUrl);
  });

  it("o JSON-LD parseia e fala do mesmo site", async () => {
    const dados = jsonLdDe(await transformar());
    expect(dados["@type"]).toBe("WebApplication");
    expect(dados.url).toBe(ogUrl);
    expect(dados.description).toBe(TAGLINE);
    expect(dados.inLanguage).toBe("pt-BR");
  });

  it("diz que é de graça, que é o que o buscador mostra", async () => {
    const dados = jsonLdDe(await transformar());
    expect(dados.isAccessibleForFree).toBe(true);
    expect(dados.offers.price).toBe("0");
  });

  // Sem o og:url não há de onde tirar o endereço. Falhar alto no build é
  // melhor que publicar um canonical apontando para "undefined".
  it("sem og:url, o build quebra em vez de inventar um endereço", async () => {
    const semOg = html.replace(/<meta property="og:url"[^>]*>/, "");
    await expect(transformar(semOg)).rejects.toThrow(/og:url/);
  });
});
