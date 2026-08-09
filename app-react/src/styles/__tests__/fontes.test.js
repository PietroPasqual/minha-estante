import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const css = readFileSync(resolve(process.cwd(), "src/styles/index.css"), "utf8");
const html = readFileSync(resolve(process.cwd(), "index.html"), "utf8");

// ---------- a fonte não pode voltar para o @import ----------
// Com `@import url(fonts.googleapis...)` na primeira linha do CSS, o
// navegador só DESCOBRE esse pedido depois de baixar e parsear os 82 kB
// da folha — e a folha do Google ainda aponta para um terceiro host com
// os arquivos. São três idas em série no caminho crítico do texto.
//
// Medido no Chromium, com o CSS principal demorando 60ms:
//
//   @import no CSS   folha da fonte aos 102ms, arquivo aos 245ms
//   <link> no head   folha da fonte aos  36ms, arquivo aos 162ms
//
// No celular, onde os 82 kB demoram bem mais que 60ms, a distância
// cresce junto: o `@import` não pode começar antes do fim do download.

const linkDaFonte = html.match(
  /<link[^>]*rel="stylesheet"[^>]*href="(https:\/\/fonts\.googleapis\.com\/css2[^"]*)"/
);

describe("as fontes são pedidas no <head>, não pelo CSS", () => {
  it("o CSS não tem @import de fonte externa", () => {
    const semComentarios = css.replace(/\/\*[\s\S]*?\*\//g, " ");
    expect(semComentarios, "o @import voltou — refaça a medição antes").not.toMatch(
      /@import[^;]*fonts\.googleapis/
    );
  });

  it("e o index.html pede a folha", () => {
    expect(linkDaFonte, "o <link> das fontes sumiu do index.html").toBeTruthy();
  });

  // São DOIS hosts: o `googleapis` devolve o CSS, o `gstatic` guarda os
  // .woff2. Sem os dois `preconnect`, quem chega pela primeira vez paga
  // DNS e TLS no meio do caminho crítico.
  it("os dois hosts têm preconnect", () => {
    expect(html).toMatch(/<link[^>]*rel="preconnect"[^>]*href="https:\/\/fonts\.googleapis\.com"/);
    expect(html).toMatch(/<link[^>]*rel="preconnect"[^>]*href="https:\/\/fonts\.gstatic\.com"/);
  });

  // Fonte é buscada em modo CORS. Sem o `crossorigin`, o navegador abre
  // uma conexão no preconnect e OUTRA para baixar o arquivo — o preconnect
  // vira desperdício em vez de economia.
  it("o preconnect do gstatic é crossorigin", () => {
    const linha = html.match(/<link[^>]*href="https:\/\/fonts\.gstatic\.com"[^>]*>/);
    expect(linha, "o preconnect do gstatic sumiu").toBeTruthy();
    expect(linha[0], "sem crossorigin o preconnect do gstatic não serve").toContain("crossorigin");
  });

  // Sem `display=swap` o texto fica invisível esperando a fonte chegar.
  it("o texto não espera a fonte para aparecer", () => {
    expect(linkDaFonte[1]).toContain("display=swap");
  });
});

// ---------- pedir um peso que não é baixado ----------
// A URL lista os pesos que serão buscados. Um `font-weight` numérico que
// não esteja lá não deixa de existir: o navegador desenha o mais próximo
// que tem, ou sintetiza. O CSS passa a dizer uma coisa e a tela mostra
// outra, sem erro em lugar nenhum.
//
// Foi o que este teste achou quando nasceu: duas regras pediam 900, e a
// Archivo é buscada só até 800.
describe("todo peso usado no CSS é um peso baixado", () => {
  it("nenhum font-weight fica sem fonte correspondente", () => {
    const pedidos = new Set(
      [...linkDaFonte[1].matchAll(/wght@([\d;]+)/g)].flatMap((m) => m[1].split(";"))
    );
    pedidos.add("400"); // a Anton só tem um peso, e ele não aparece na URL

    const usados = new Set(
      [...css.replace(/\/\*[\s\S]*?\*\//g, " ").matchAll(/font-weight:\s*(\d+)/g)].map((m) => m[1])
    );
    // se a varredura não achar peso nenhum, ela quebrou — e o teste
    // passaria vazio dizendo que está tudo certo
    expect(usados.size, "nenhum font-weight encontrado: a varredura quebrou").toBeGreaterThan(2);

    const semFonte = [...usados].filter((p) => !pedidos.has(p)).sort();
    expect(
      semFonte,
      `pesos usados no CSS que ninguém baixa: ${semFonte.join(", ")} — ` +
        `ou some da URL das fontes, ou troca pelo peso mais próximo que existe`
    ).toEqual([]);
  });
});
