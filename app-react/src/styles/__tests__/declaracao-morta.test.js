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

  // ---------- a morte que atravessa contextos ----------
  // O teste acima só enxerga duas regras no MESMO contexto. Falta a outra
  // metade, e ela é pior de achar: uma regra dentro de `@media` que uma
  // regra BASE, escrita mais abaixo no arquivo, sobrescreve. `@media` não
  // acrescenta especificidade nenhuma — empatando, a cascata decide por
  // ordem, e quem está por último vence, esteja ou não dentro de uma
  // consulta de mídia.
  //
  // Não é hipótese, e não é uma vez só. Quando este teste foi escrito a
  // varredura achou duas, e o navegador confirmou as duas:
  //
  //   `.apresenta-wrap`  pedia 760 / 820 / 1080 / 1320px de largura em
  //                      quatro degraus, e desenhava 680px a 1024, 1440 e
  //                      2000px — as quatro mortas. Confirmado por
  //                      mutação: trocar o 1320 por 1900 não mexeu um
  //                      pixel a 2000px.
  //   `.logout-btn svg`  pedia 15px acima de 1200px e desenhava 13px em
  //                      1200, 1440 e 2000px — metade do "alvo de mouse,
  //                      não de dedo" nunca chegou à tela, enquanto a
  //                      outra metade (a fonte) chegava.
  //
  // O conserto das duas foi o mesmo, e é o que este teste protege: a
  // regra da `@media` vai para DEPOIS da base, ou o par troca de forma
  // (o `--apres-larg`, lido pela caixa e pelo título, é o caso da
  // apresentação). Escrever a `@media` antes da base é escrever letra
  // morta com cara de regra viva.
  it("nenhuma regra de @media morre para uma regra base escrita depois", () => {
    const mortas = [];
    for (const [chave, ocorrencias] of regras) {
      const [ctx, sel] = chave.split(" || ");
      if (!/width/.test(ctx || "")) continue;
      // contexto vazio = regra de topo; a chave nasce com o `|| ` na frente
      const base = regras.get(" || " + sel);
      if (!base) continue;
      for (const dentro of ocorrencias) {
        const props = propriedadesDe(dentro.corpo);
        for (const depois of base) {
          if (depois.linha <= dentro.linha) continue;
          const daBase = propriedadesDe(depois.corpo);
          for (const [prop, valor] of props)
            if (daBase.has(prop))
              mortas.push(
                `linha ${dentro.linha}: \`${sel} { ${prop}: ${valor} }\` dentro de ` +
                  `[${ctx}] nunca chega à tela — a linha ${depois.linha} redeclara ` +
                  `(${daBase.get(prop)}) na base, DEPOIS, e @media não dá especificidade`
              );
        }
      }
    }
    expect([...new Set(mortas)]).toEqual([]);
  });

  // ---------- a terceira morte: dois `@media` que se cobrem ----------
  // Os dois testes acima cobrem "mesmo contexto" e "@media contra a
  // base". Falta o caso em que os DOIS lados são `@media`, e a faixa de
  // um contém a do outro.
  //
  // Achado numa revisão, e confirmado no navegador: `.cover` pedia
  // 50x72 dentro de `@media (max-width: 379px)` e desenhava 62x88 num
  // telefone de 360px, porque o bloco de `max-width: 559px` — que
  // também vale a 360 — vem DEPOIS no arquivo. A regra do telefone
  // pequeno nunca chegou a uma tela.
  //
  // ---------- o critério é CONTER, e não "se cruzar" ----------
  // Faixas que se cruzam pela metade não são letra morta: a regra de
  // baixo vence só na parte comum, e a de cima continua valendo no
  // resto. Morre quem tem a faixa inteira coberta por uma regra escrita
  // depois — aí não sobra largura nenhuma em que ela apareça.
  //
  // Só entram contextos feitos SÓ de largura. `prefers-color-scheme` e
  // companhia não se comparam por intervalo, e chutar ali daria alarme
  // falso, que é o jeito mais rápido de um teste virar ruído.
  const faixa = (ctx) => {
    const consultas = (ctx || "").split(" > ").filter(Boolean);
    let min = 0;
    let max = Infinity;
    for (const c of consultas) {
      const condicoes = [...c.matchAll(/\((min|max)-width:\s*(\d+)px\)/g)];
      // uma consulta com QUALQUER outra condição sai da comparação
      if (
        !condicoes.length ||
        c
          .replace(/@media\s*/, "")
          .replace(/\((min|max)-width:\s*\d+px\)\s*(and)?\s*/g, "")
          .trim()
      )
        return null;
      for (const [, lado, px] of condicoes)
        if (lado === "min") min = Math.max(min, Number(px));
        else max = Math.min(max, Number(px));
    }
    return { min, max };
  };

  it("nenhuma regra de @media morre para outra @media de faixa maior", () => {
    const porSeletor = new Map();
    for (const [chave, ocorrencias] of regras) {
      const [ctx, sel] = chave.split(" || ");
      if (!ctx) continue; // a base já é assunto do teste anterior
      const f = faixa(ctx);
      if (!f) continue;
      if (!porSeletor.has(sel)) porSeletor.set(sel, []);
      for (const o of ocorrencias) porSeletor.get(sel).push({ ...o, ctx, f });
    }

    const mortas = [];
    for (const [sel, lista] of porSeletor) {
      for (const x of lista)
        for (const y of lista) {
          if (y.linha <= x.linha || y.ctx === x.ctx) continue;
          // a faixa de `y` precisa CONTER a de `x`
          if (!(y.f.min <= x.f.min && y.f.max >= x.f.max)) continue;
          const props = propriedadesDe(x.corpo);
          const depois = propriedadesDe(y.corpo);
          for (const [prop, valor] of props)
            if (depois.has(prop))
              mortas.push(
                `linha ${x.linha}: \`${sel} { ${prop}: ${valor} }\` dentro de ` +
                  `[${x.ctx}] nunca chega à tela — a linha ${y.linha} redeclara ` +
                  `(${depois.get(prop)}) em [${y.ctx}], que cobre a faixa inteira`
              );
        }
    }
    expect([...new Set(mortas)]).toEqual([]);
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
