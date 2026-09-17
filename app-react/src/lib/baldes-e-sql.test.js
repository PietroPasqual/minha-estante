// @vitest-environment node
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { BALDE_DO_TIPO } from "./nivel";
import { TIPOS } from "./helpers";

// ---------- os quatro baldes existem em dois lugares, e de formas
// diferentes ----------
// No JavaScript eles são DERIVADOS: o `nivel.js` lê a `unidade` de cada
// mídia no `TIPOS` e agrupa sozinho. No SQL eles são ESCRITOS POR
// EXTENSO, porque um `filter (where o.tipo = 'manga')` não tem como
// perguntar ao helpers.js qual é a unidade de mangá.
//
// Essa assimetria é a armadilha, e ela é pior que uma lista duplicada
// comum: acrescentar uma sétima mídia ao `TIPOS` faz o JS ganhar o balde
// novo SOZINHO e em silêncio, enquanto o SQL continua sem ele. O
// resultado é que o dono veria um nível e quem visita veria outro, sem
// erro em lugar nenhum.
//
// Este arquivo lê o .sql como texto e cobra a paridade. É o mesmo
// desenho do `listas-e-sql.test.js` e do `paleta-e-sql.test.js`.
const SQL = readFileSync(
  resolve(process.cwd(), "..", "supabase", "perfil-fase-2-nivel.sql"),
  "utf8"
);

// Os quatro `filter (where o.tipo ...)` do bloco `totais`, na ordem em
// que o arquivo os escreve. Cada um vira `[apelido, [tipos]]`.
//
// Aceita as duas formas que o SQL usa: `o.tipo = 'manga'` para o balde
// de uma mídia só e `o.tipo in ('a','b')` para os de mais de uma.
const baldesDoSql = () => {
  const bloco = SQL.match(/totais as \(([\s\S]*?)\n {2}\),/);
  if (!bloco) return null;
  /** @type {Record<string, string[]>} */
  const achados = {};
  const re = /filter \(where o\.tipo (?:= '([^']+)'|in \(([^)]*)\))\), 0\s*\)?\s*as (\w+)/g;
  for (const m of bloco[1].matchAll(re)) {
    const tipos = m[1] ? [m[1]] : [...m[2].matchAll(/'([^']+)'/g)].map((x) => x[1]);
    achados[m[3]] = tipos.sort();
  }
  return achados;
};

// O apelido que o SQL dá a cada balde ↔ o nome que o `nivel.js` usa.
// Escrito aqui, e não inferido, porque é a única coisa que realmente
// difere entre os dois lados — e uma tradução errada é justamente o que
// este teste existe para pegar.
const NOME_DO_APELIDO = {
  caps: "capitulos",
  eps: "episodios",
  pags: "paginas",
  mins: "minutos",
};

describe("os quatro baldes do banco são os do app", () => {
  const doSql = baldesDoSql();

  it("o bloco `totais` existe no arquivo", () => {
    expect(doSql).not.toBeNull();
  });

  it("são exatamente quatro, com os apelidos esperados", () => {
    expect(Object.keys(doSql).sort()).toEqual(Object.keys(NOME_DO_APELIDO).sort());
  });

  it("cada balde do SQL tem os mesmos tipos que o do app", () => {
    // O lado do app, virado do avesso: de `tipo → balde` para
    // `balde → [tipos]`, que é a forma em que o SQL escreve.
    /** @type {Record<string, string[]>} */
    const doApp = {};
    for (const [tipo, balde] of Object.entries(BALDE_DO_TIPO)) {
      (doApp[balde] = doApp[balde] || []).push(tipo);
    }
    for (const lista of Object.values(doApp)) lista.sort();

    for (const [apelido, tipos] of Object.entries(doSql)) {
      expect({ [apelido]: tipos }).toEqual({ [apelido]: doApp[NOME_DO_APELIDO[apelido]] });
    }
  });

  // ---------- a prova que pega a sétima mídia ----------
  // É este `it` que falha no dia em que alguém acrescentar um tipo ao
  // `helpers.js` e esquecer o SQL. Sem ele, os dois de cima continuariam
  // verdes: eles comparam o que existe dos dois lados, e uma mídia que
  // só existe de um lado ficaria fora da comparação.
  it("toda mídia do TIPOS aparece em algum balde do SQL", () => {
    const noSql = new Set(Object.values(doSql).flat());
    for (const tipo of Object.keys(TIPOS)) {
      expect({ tipo, noSql: noSql.has(tipo) }).toEqual({ tipo, noSql: true });
    }
  });

  it("e nenhuma mídia aparece em dois baldes ao mesmo tempo", () => {
    const todos = Object.values(doSql).flat();
    expect(todos.length).toBe(new Set(todos).size);
  });
});
