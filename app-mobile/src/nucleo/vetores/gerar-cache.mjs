// ---------- O gerador dos vetores do cache de busca ----------
// Ver docs/decisoes/0007.
//
//   cd app-react
//   npx esbuild src/lib/buscaCache.js --bundle --format=esm --platform=node \
//     --outdir=/tmp/claude-0/web
//   node ../app-mobile/src/nucleo/vetores/gerar-cache.mjs

import { writeFileSync } from "node:fs";

import {
  MAXIMO,
  MINIMO,
  VALIDADE,
  chaveDeBusca,
  podar,
  termoDeBusca,
  valeCachear,
  venceu,
} from "/tmp/claude-0/web/buscaCache.js";

const AGORA = Date.parse("2026-09-15T12:00:00Z");

const entradas = (quantas, base) =>
  Object.fromEntries(
    Array.from({ length: quantas }, (_, i) => [`k${i}`, { em: base + i * 1000, lista: [] }])
  );

const saida = {
  gerado_de: "app-react/src/lib/buscaCache.js",
  gerado_em: new Date().toISOString().slice(0, 10),
  constantes: { VALIDADE, MINIMO, MAXIMO },

  chaveDeBusca: [
    ["Solo Leveling", "manga", 5],
    ["solo leveling", "manga", 5],
    ["Solo  Leveling!", "manga", 5],
    ["Solo Leveling", "anime", 5],
    ["Solo Leveling", "manga", 20],
    ["Solo Leveling", undefined, undefined],
    ["Solo Leveling", "manga", "capa"],
    ["", "manga", 5],
    ["   ", "manga", 5],
    ["외모지상주의", "manga", 5],
    ["Solo Leveling", "", 5],
  ].map(([nome, tipo, limite]) => ({
    nome,
    tipo: tipo === undefined ? null : tipo,
    limite: limite === undefined ? null : limite,
    saida:
      tipo === undefined && limite === undefined
        ? chaveDeBusca(nome)
        : chaveDeBusca(nome, tipo, limite),
  })),

  valeCachear: ["", "  ", "so", "sol", " sol ", "solo leveling", null].map((e) => ({
    entrada: e,
    saida: valeCachear(e),
  })),

  termoDeBusca: ["Solo Leveling", "  SOLO  leveling!  ", "", "외모지상주의", null].map((e) => ({
    entrada: e,
    saida: termoDeBusca(e),
  })),

  venceu: [
    { nome: "agora mesmo", entrada: { em: AGORA }, saida: venceu({ em: AGORA }, AGORA) },
    {
      nome: "23h atrás",
      entrada: { em: AGORA - 23 * 3600e3 },
      saida: venceu({ em: AGORA - 23 * 3600e3 }, AGORA),
    },
    {
      nome: "25h atrás",
      entrada: { em: AGORA - 25 * 3600e3 },
      saida: venceu({ em: AGORA - 25 * 3600e3 }, AGORA),
    },
    {
      nome: "no futuro",
      entrada: { em: AGORA + 3600e3 },
      saida: venceu({ em: AGORA + 3600e3 }, AGORA),
    },
    { nome: "sem carimbo", entrada: {}, saida: venceu({}, AGORA) },
    { nome: "carimbo zero", entrada: { em: 0 }, saida: venceu({ em: 0 }, AGORA) },
    { nome: "carimbo ilegível", entrada: { em: "ontem" }, saida: venceu({ em: "ontem" }, AGORA) },
    { nome: "nulo", entrada: null, saida: venceu(null, AGORA) },
  ],

  podar: [
    {
      nome: "abaixo do teto",
      maximo: 3,
      entradas: entradas(3, AGORA),
      saida: podar(entradas(3, AGORA), 3),
    },
    {
      nome: "acima do teto, os mais velhos saem",
      maximo: 3,
      entradas: entradas(6, AGORA),
      saida: podar(entradas(6, AGORA), 3),
    },
    { nome: "vazio", maximo: 3, entradas: {}, saida: podar({}, 3) },
    { nome: "nulo", maximo: 3, entradas: null, saida: podar(null, 3) },
    {
      nome: "entrada que não é objeto é ignorada",
      maximo: 1,
      entradas: { a: { em: AGORA }, b: "lixo", c: null },
      saida: podar({ a: { em: AGORA }, b: "lixo", c: null }, 1),
    },
  ],
};

writeFileSync(new URL("./cache.json", import.meta.url), JSON.stringify(saida, null, 2) + "\n");
console.log("cache.json gerado");
