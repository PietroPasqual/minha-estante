import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// ---------- As quatro páginas que a loja exige ----------
// Privacidade, Termos, Suporte e Exclusão. Elas são HTML estático em
// `public/`, e não rota do React, por dois motivos medidos: o bundle
// tinha 2,4 kB de folga quando isto foi escrito, e estas páginas não
// passam pelo Vite — não custam um byte lá; e elas abrem com o
// JavaScript desligado, que é como parte dos revisores de loja confere
// um link de política.
//
// ---------- o portão de verdade deste arquivo ----------
// Elas nascem com lacunas: o nome de quem responde pelos dados, o e-mail
// de contato, o prazo de resposta e a idade mínima são decisões do dono,
// e inventá-las seria escrever mentira num documento jurídico.
//
// A lacuna é marcada com `class="preencher"`, em amarelo berrante. E a
// regra é condicional, que é o que faz dela um portão em vez de um
// lembrete: enquanto houver marcador, a página NÃO pode estar no
// sitemap. Publicar para buscador uma política com "PREENCHER: prazo"
// dentro é pior que não ter política.
const RAIZ = join(import.meta.dirname, "..", "..", "public");

const PAGINAS = ["privacidade", "termos", "suporte", "excluir-conta"];

const ler = (nome) => readFileSync(join(RAIZ, `${nome}.html`), "utf8");
const sitemap = () => readFileSync(join(RAIZ, "sitemap.xml"), "utf8");

describe("as quatro páginas públicas", () => {
  it.each(PAGINAS)("%s.html existe e tem título próprio", (nome) => {
    const html = ler(nome);
    const titulo = html.match(/<title>(.*?)<\/title>/);
    expect(titulo, "sem <title>").toBeTruthy();
    expect(titulo[1]).toContain("Estanty");
  });

  it.each(PAGINAS)("%s.html declara o idioma e a viewport", (nome) => {
    const html = ler(nome);
    expect(html).toContain('<html lang="pt-BR">');
    expect(html).toContain('name="viewport"');
  });

  // Sem script nenhum: é o que garante que a página abre com o
  // JavaScript desligado, e é também o que a mantém fora da conta de
  // hashes da CSP (ver plugins/csp-por-hash.js).
  it.each(PAGINAS)("%s.html não tem JavaScript", (nome) => {
    expect(ler(nome)).not.toMatch(/<script/i);
  });

  it.each(PAGINAS)("%s.html leva de volta para as outras três", (nome) => {
    const html = ler(nome);
    for (const outra of PAGINAS) {
      if (outra === nome) continue;
      expect(html, `falta link para /${outra}`).toContain(`href="/${outra}"`);
    }
  });

  it("a página de exclusão diz o que SOBREVIVE, e não só o que some", () => {
    const html = ler("excluir-conta");
    expect(html).toMatch(/den[úu]ncias/i);
    expect(html).toMatch(/sem o v[íi]nculo com voc[êe]/i);
  });

  it("a privacidade lista as seis fontes de catálogo que recebem o termo buscado", () => {
    const html = ler("privacidade");
    for (const fonte of ["AniList", "MangaDex", "MangaUpdates", "TMDB", "Open Library", "Trakt"]) {
      expect(html, `falta ${fonte}`).toContain(fonte);
    }
  });
});

describe("o portão: lacuna e sitemap não convivem", () => {
  const pendentes = Object.fromEntries(
    PAGINAS.map((nome) => [nome, (ler(nome).match(/class="preencher"/g) || []).length])
  );

  it.each(PAGINAS)("%s só entra no sitemap depois de preenchida", (nome) => {
    const noSitemap = sitemap().includes(`/${nome}`);
    if (!noSitemap) return;
    expect(
      `${nome}: ${pendentes[nome]} lacuna(s)`,
      "está no sitemap com lacuna dentro — preencha antes de publicar"
    ).toBe(`${nome}: 0 lacuna(s)`);
  });

  // Não falha: só imprime. O número é a lista de tarefas do dono, e ele
  // some sozinho quando as decisões 1, 2 e 3 do Passo 1 forem tomadas.
  it("o que ainda falta decidir fica visível no relatório", () => {
    const total = Object.values(pendentes).reduce((s, n) => s + n, 0);
    if (total > 0) {
      console.log(
        `\n  ${total} lacuna(s) nas páginas públicas — elas ficam FORA do sitemap até sumirem:`
      );
      for (const [nome, n] of Object.entries(pendentes)) if (n) console.log(`    ${nome}: ${n}`);
    }
    expect(total).toBeGreaterThanOrEqual(0);
  });
});
