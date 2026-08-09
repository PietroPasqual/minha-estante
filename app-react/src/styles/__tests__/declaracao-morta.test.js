import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const css = readFileSync(resolve(process.cwd(), "src/styles/index.css"), "utf8");

// ---------- a declaração que ninguém vê morrer ----------
// O arquivo tem 3900 linhas e NOVE blocos `@media (max-width: 559px)` no
// topo. Quando a mesma regra é escrita duas vezes no mesmo contexto, a
// de baixo vence — e a de cima vira letra morta que continua parecendo
// viva. Quem for ajustar o card no celular acha a primeira, muda o
// número, recarrega, e não acontece nada.
//
// Isso não é hipótese. Uma varredura achou 20 declarações assim, e o
// navegador confirmou 8 de 8 das testadas: `.cover` pedia 56x80 e
// desenhava 62x88, `.cap-num` pedia 1.3rem e desenhava 1.45rem, o
// `body` pedia 90px de respiro e usava 76px. Duas delas já tinham
// mordido antes nesta mesma sessão — a duplicata do `.card-notes` e a
// do `.modal` no celular.
//
// Este arquivo é o que transforma a classe inteira em teste vermelho.

// Varredura de chaves de verdade: uma regex com `[^}]*` pararia na
// primeira `}` de dentro de um `@media` e leria o contexto errado.
const analisar = () => {
  const pilha = [];
  const regras = new Map();
  const semComentario = (s) => s.replace(/\/\*[\s\S]*?\*\//g, " ").trim();
  let i = 0;
  let inicio = 0;

  while (i < css.length) {
    if (css.startsWith("/*", i)) {
      const f = css.indexOf("*/", i);
      i = f === -1 ? css.length : f + 2;
      continue;
    }
    const c = css[i];
    if (c === "{") {
      const cabeca = semComentario(css.slice(inicio, i));
      if (cabeca.startsWith("@")) pilha.push(cabeca);
      else {
        // ---------- a chave é o seletor SOZINHO, nunca a lista ----------
        // Em CSS a especificidade de uma lista vale por seletor: escrever
        // `.card-bottom, .card-tools { gap: 3px }` sobrescreve um
        // `.card-tools { gap }` anterior tão bem quanto `.card-tools`
        // sozinho. A primeira versão indexava a lista inteira como uma
        // chave só — e um mutante que duplicava por lista PASSOU. Agora
        // cada regra se registra sob cada um dos seus seletores.
        const linha = css.slice(0, i).split("\n").length;
        for (const bruto of cabeca.split(",")) {
          const sel = bruto.replace(/\s+/g, " ").trim();
          if (!sel) continue;
          const chave = pilha.join(" > ") + " || " + sel;
          if (!regras.has(chave)) regras.set(chave, []);
          regras.get(chave).push({ linha, corpo: i + 1 });
        }
        pilha.push("\0regra");
      }
      inicio = i + 1;
    } else if (c === "}") {
      pilha.pop();
      inicio = i + 1;
    } else if (c === ";") {
      inicio = i + 1;
    }
    i++;
  }
  return regras;
};

// propriedades do PRIMEIRO nível da regra — as de dentro de um bloco
// aninhado pertencem a outra regra e não competem com estas
const propriedadesDe = (de) => {
  let profundidade = 1;
  let j = de;
  for (; j < css.length && profundidade > 0; j++) {
    if (css[j] === "{") profundidade++;
    else if (css[j] === "}") profundidade--;
  }
  const corpo = css.slice(de, j - 1).replace(/\/\*[\s\S]*?\*\//g, " ");
  const soDoNivel = corpo.replace(/\{[^{}]*\}/g, "");
  const mapa = new Map();
  for (const decl of soDoNivel.split(";")) {
    const nome = decl.split(":")[0].trim();
    if (nome && !nome.includes("{") && !nome.includes("}"))
      mapa.set(nome, (decl.split(/:(.+)/)[1] || "").trim());
  }
  return mapa;
};

describe("nenhuma declaração do CSS morre em silêncio", () => {
  const regras = analisar();

  // Se o parser não achar regra nenhuma, tudo abaixo passa vazio — que é
  // exatamente o defeito que este arquivo existe para pegar.
  it("o parser enxerga o arquivo", () => {
    expect(regras.size, "o parser não achou regra nenhuma: ele quebrou").toBeGreaterThan(500);
  });

  it("nenhuma propriedade é redeclarada pelo mesmo seletor no mesmo contexto", () => {
    const mortas = [];
    for (const [chave, ocorrencias] of regras) {
      if (ocorrencias.length < 2) continue;
      const corpos = ocorrencias.map((o) => propriedadesDe(o.corpo));
      for (let a = 0; a < corpos.length - 1; a++)
        for (const [prop, valor] of corpos[a])
          for (let b = a + 1; b < corpos.length; b++)
            if (corpos[b].has(prop)) {
              const [ctx, sel] = chave.split(" || ");
              mortas.push(
                `linha ${ocorrencias[a].linha}: \`${sel} { ${prop}: ${valor} }\` ` +
                  `nunca chega à tela — a linha ${ocorrencias[b].linha} redeclara ` +
                  `(${corpos[b].get(prop)}) no mesmo contexto [${ctx || "topo"}]`
              );
              break;
            }
    }
    expect([...new Set(mortas)]).toEqual([]);
  });
});
