import { describe, it, expect } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

const arquivo = (p) => {
  const caminho = resolve(process.cwd(), p);
  return existsSync(caminho) ? readFileSync(caminho, "utf8") : "";
};

const sitemap = arquivo("public/sitemap.xml");
const robots = arquivo("public/robots.txt");
const html = arquivo("index.html");
const securityTxt = arquivo("public/.well-known/security.txt");

// ---------- por que dois arquivos de texto têm teste ----------
// O `sitemap.xml` e o `robots.txt` são lidos por uma máquina que não
// avisa quando não entende. Eles têm três formas de apodrecer em
// silêncio, e as três só aparecem semanas depois, no painel do Google:
//
//   1. alguém mexe no `public/` e eles deixam de ir para o `dist/`;
//   2. o domínio muda num arquivo e não nos outros, e o sitemap passa a
//      apontar para um site que não existe;
//   3. a barreira de `?share=` cai, e a estante de uma pessoa vira
//      resultado de busca.
//
// Nenhuma das três dá erro em lugar nenhum. Este arquivo transforma as
// três em teste vermelho.
describe("o mapa do site", () => {
  it("existe onde o buscador procura", () => {
    expect(sitemap, "public/sitemap.xml sumiu").not.toBe("");
  });

  it("é XML de sitemap de verdade", () => {
    expect(sitemap).toMatch(/^<\?xml version="1\.0" encoding="UTF-8"\?>/);
    expect(sitemap, "sem o namespace, o Google recusa o arquivo inteiro").toContain(
      'xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"'
    );
  });

  const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);

  it("lista a página inicial", () => {
    expect(locs, "o sitemap não lista nenhuma URL").toHaveLength(1);
    expect(locs[0]).toMatch(/^https:\/\/[^/]+\/$/);
  });

  // ---------- o sitemap não pode entregar token ----------
  // `?share=` e `?lista=` abrem a estante de uma pessoa, e o que as
  // protege é o token na URL. Listar uma aqui seria entregar esse token
  // ao Google com as próprias mãos — e o robots.txt abaixo, que barra o
  // rastreio, não desfaz o que o sitemap ENTREGOU.
  it("não lista nenhum endereço com token", () => {
    // sem os comentários: eles EXPLICAM por que share= e lista= não
    // entram, e a explicação não pode disparar a própria conferência
    const semComentario = sitemap.replace(/<!--[\s\S]*?-->/g, "");
    expect(semComentario, "token de estante alheia no sitemap").not.toMatch(/share=|lista=/);
  });
});

describe("o robots.txt", () => {
  it("existe na raiz", () => {
    expect(robots, "public/robots.txt sumiu").not.toBe("");
  });

  // Sem esta linha o Google só acha o sitemap se alguém o cadastrar à
  // mão no Search Console — e ninguém lembra de recadastrar.
  it("aponta para o sitemap", () => {
    const m = robots.match(/^Sitemap:\s*(\S+)$/m);
    expect(m, "faltou a linha Sitemap:").not.toBeNull();
    expect(m[1]).toBe(locs0() + "sitemap.xml");
  });

  it("barra a estante e as listas de outra pessoa", () => {
    const barrados = [...robots.matchAll(/^Disallow:\s*(\S+)$/gm)].map((m) => m[1]);
    expect(barrados, "?share= deixou de ser barrado").toContain("/*share=");
    expect(barrados, "?lista= deixou de ser barrado").toContain("/*lista=");
  });

  // O contrário do teste acima: barrar a raiz derrubaria o site inteiro
  // da busca com uma linha, e é o erro clássico de robots.txt — quase
  // sempre uma cópia de um arquivo de ambiente de teste.
  it("não barra o site inteiro", () => {
    expect(robots, "Disallow: / tira o site todo da busca").not.toMatch(/^Disallow:\s*\/\s*$/m);
  });
});

// ---------- o domínio está escrito em quatro lugares ----------
// index.html (og:url e og:image), sitemap.xml, robots.txt e
// security.txt. Não dá para ter uma porta única: cada um desses arquivos
// é lido por um programa alheio, que não tem de onde deduzir o caminho —
// caminho relativo não funciona em nenhum dos quatro.
//
// O que dá para ter é a conferência: se o domínio mudar de novo, ou muda
// nos quatro, ou este teste fica vermelho.
function locs0() {
  const m = sitemap.match(/<loc>(https:\/\/[^/]+\/)/);
  return m ? m[1] : "";
}

describe("todos falam do mesmo site", () => {
  const dominio = locs0();

  it("o sitemap tem um domínio para comparar", () => {
    expect(dominio, "sem <loc> não há o que conferir: o teste passaria vazio").toMatch(
      /^https:\/\/.+\/$/
    );
  });

  it("o og:url do index.html é o mesmo", () => {
    const m = html.match(/property="og:url"\s+content="([^"]+)"/);
    expect(m, "faltou o og:url").not.toBeNull();
    expect(m[1]).toBe(dominio);
  });

  it("a prévia do link sai do mesmo domínio", () => {
    const m = html.match(/property="og:image"\s+content="([^"]+)"/);
    expect(m, "faltou o og:image").not.toBeNull();
    expect(m[1].startsWith(dominio), `og:image aponta para fora de ${dominio}`).toBe(true);
  });

  it("o security.txt aponta para o mesmo domínio", () => {
    const m = securityTxt.match(/^Canonical:\s*(\S+)$/m);
    expect(m, "faltou o Canonical no security.txt").not.toBeNull();
    expect(m[1].startsWith(dominio), `Canonical aponta para fora de ${dominio}`).toBe(true);
  });
});
