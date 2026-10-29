import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { resolve, join } from "node:path";

// ---------- o `public/_headers` é configuração que ninguém executa ----------
// Ele não é importado por arquivo nenhum, não aparece em stack de erro e
// não quebra build se sumir. É lido pela Cloudflare, na borda, longe
// daqui — e é o tipo de arquivo que se apaga sem querer numa faxina de
// `public/` e ninguém descobre por meses.
//
// Estes testes não julgam se a política é boa: julgam se ela continua
// EXISTINDO e se ela continua batendo com o que o app de fato faz.
const HEADERS = readFileSync(resolve(process.cwd(), "public/_headers"), "utf8");

// só as linhas de declaração, sem os comentários (que citam nomes de
// cabeçalho para explicá-los, e casariam por engano)
const DECLARACOES = HEADERS.split("\n")
  .filter((l) => /^\s+[A-Za-z-]+:/.test(l))
  .join("\n");

const csp = (() => {
  const m = DECLARACOES.match(/Content-Security-Policy:\s*(.+)/);
  return m ? m[1] : "";
})();
const diretiva = (nome) => {
  const m = csp.match(new RegExp(`(?:^|;)\\s*${nome}\\s+([^;]+)`));
  return m ? m[1].trim() : null;
};

describe("os cabeçalhos de borda continuam de pé", () => {
  it("o arquivo declara os cinco cabeçalhos", () => {
    for (const nome of [
      "Content-Security-Policy",
      "Referrer-Policy",
      "X-Frame-Options",
      "X-Content-Type-Options",
      "Permissions-Policy",
    ])
      expect(DECLARACOES, `${nome} sumiu do _headers`).toContain(`${nome}:`);
  });

  // ---------- este é o que conserta um vazamento de verdade ----------
  // A estante pública abre por `?share=<uuid>`, e o uuid é a chave do
  // link. As capas vêm de servidores de terceiros, e requisição de
  // imagem manda o `Referer` da página: sem esta linha, a URL inteira —
  // uuid dentro — ia para cada host de capa da estante.
  //
  // `no-referrer` também serviria e é mais forte; `strict-origin…` é o
  // que está escolhido porque ainda manda a ORIGEM, que alguns serviços
  // de imagem usam para liberar hotlink.
  it("o `Referer` não carrega o caminho para fora do site", () => {
    const v = DECLARACOES.match(/Referrer-Policy:\s*(.+)/)?.[1].trim();
    expect(v, "sem política de referer, o `?share=` vaza nas capas").toBeTruthy();
    expect(["strict-origin-when-cross-origin", "strict-origin", "no-referrer"]).toContain(v);
  });

  // As quatro que valem MESMO com o `'unsafe-inline'` do `script-src`
  // (ver o comentário do _headers sobre o que ele custa): elas não
  // dependem de bloquear script, então continuam sendo barreira.
  it("as travas que independem do `script-src` continuam lá", () => {
    expect(diretiva("frame-ancestors"), "a página volta a poder ser emoldurada").toBe("'none'");
    expect(diretiva("object-src")).toBe("'none'");
    expect(diretiva("base-uri")).toBe("'self'");
    expect(diretiva("form-action")).toBe("'self'");
  });

  // ---------- o Realtime morre em silêncio sem isto ----------
  // Chat e avisos de amizade viajam por WebSocket. Uma CSP sem `wss:`
  // não dá erro na tela: as mensagens simplesmente param de chegar, e o
  // app parece "lento" em vez de quebrado. É a linha mais fácil de
  // apagar numa arrumação da lista, e a mais cara de descobrir.
  it("o Realtime tem por onde falar", () => {
    expect(diretiva("connect-src"), "sem `wss:` o chat para sem dar erro").toMatch(
      /wss:\/\/\*\.supabase\.co/
    );
  });

  // ---------- a reserva (reserva/README.md) ----------
  // Se o Supabase sair do ar, a virada é trocar VITE_SUPABASE_URL no
  // Cloudflare para https://api.estanty.com.br. Sem este host na CSP o
  // navegador bloqueia TODA chamada ao banco novo e a virada "não pega"
  // — e o erro parece de rede, não de política. Fica liberado de
  // antemão, ao lado do Supabase, para a troca ser só de variável.
  it("a API da reserva já está liberada, HTTP e WebSocket", () => {
    const c = diretiva("connect-src");
    expect(c).toContain("https://api.estanty.com.br");
    expect(c).toContain("wss://api.estanty.com.br");
  });
});

// ---------- e a lista bate com o que o app REALMENTE chama ----------
// Este é o teste que envelhece bem. Acrescentar uma fonte nova de dados
// (outra API de capítulos, outro proxy) e esquecer do `connect-src` dá
// um app que funciona no `npm run dev` — onde não há CSP nenhuma — e
// falha só em produção, só para quem usa aquela função.
//
// A varredura ignora comentários (o repositório cita host em texto o
// tempo todo) e ignora os arquivos de teste, que têm host de mentira.
describe("nenhum host novo entra sem passar pela política", () => {
  // Hosts que só servem IMAGEM. Não precisam de `connect-src` porque
  // quem os libera é o `img-src https:`, largo de propósito — a capa é
  // uma URL que a pessoa pode colar de qualquer lugar.
  //
  // A lista é explícita para forçar a decisão: host novo cai no teste, e
  // quem o acrescentar escolhe entre pôr no `connect-src` ou declarar
  // aqui que é só imagem. O que não dá é passar batido.
  const SO_IMAGEM = new Set(["image.tmdb.org"]);

  // ---------- e hosts para onde o app só NAVEGA ----------
  // Um `<a href>` que abre outra aba é navegação, e navegação não passa
  // pela CSP desta página: `connect-src` governa `fetch`, `img-src`
  // governa imagem, e não há diretiva implementada que barre um link.
  // Pôr a Amazon no `connect-src` seria abrir permissão de REDE para um
  // host que o app nunca chama — permissão a mais, pelo motivo errado.
  //
  // A lista existe pela mesma razão da de cima: força a decisão. Host
  // novo continua caindo no teste, e quem o acrescenta escolhe entre as
  // três gavetas em vez de passar batido.
  const SO_LINK = new Set(["www.amazon.com.br"]);

  const fontes = [];
  (function andar(dir) {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) {
        if (e.name !== "__tests__") andar(p);
      } else if (/\.jsx?$/.test(e.name) && !/\.test\./.test(e.name)) fontes.push(p);
    }
  })(resolve(process.cwd(), "src"));

  it("todo host chamado pelo app está liberado", () => {
    const conexao = diretiva("connect-src") || "";
    const achados = new Set();
    for (const p of fontes) {
      const semComentario = readFileSync(p, "utf8")
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .split("\n")
        .filter((l) => !/^\s*\/\//.test(l))
        .join("\n");
      for (const m of semComentario.matchAll(/https:\/\/([a-z0-9.-]+\.[a-z]{2,})/gi))
        achados.add(m[1].toLowerCase());
    }
    // `.invalid` é reservado por RFC justamente para não existir: é o que
    // o app usa como endereço de mentira quando falta credencial
    const deFora = [...achados].filter(
      (h) => !h.endsWith(".invalid") && !SO_IMAGEM.has(h) && !SO_LINK.has(h)
    );
    const semPermissao = deFora.filter((h) => !conexao.includes(h));
    expect(
      semPermissao,
      "host novo sem lugar na CSP: some em produção e funciona no `npm run dev`"
    ).toEqual([]);
    // e a varredura precisa estar ACHANDO alguma coisa, senão ela passa
    // por vazia — a mesma armadilha do `.filter(Boolean)` silencioso
    //
    // Era `> 4`, e caiu para `> 2` porque a lista ENCOLHEU de verdade:
    // saíram os três proxies CORS públicos (codetabs, allorigins,
    // corsproxy) e a api.mangadex.org, que agora é falada pela Edge
    // Function e não pelo navegador. O número aqui é canário de "a
    // varredura ainda varre", não meta — mas mantê-lo em 4 seria
    // afirmar um fato que deixou de ser verdade.
    expect(deFora.length, "a varredura não achou host nenhum: ela parou de varrer").toBeGreaterThan(
      2
    );
  });
});
