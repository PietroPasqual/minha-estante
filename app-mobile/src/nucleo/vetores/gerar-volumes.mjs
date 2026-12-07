// ---------- O gerador dos vetores dos volumes ----------
// Ver docs/decisoes/0007 e 0030. `lib/volumes.js` diz em que volume (ou
// temporada) está o capítulo, a partir do mapa que a pessoa preencheu —
// `[{ v: 1, de: 1, ate: 4 }, …]` —, e como chamar a faixa em cada tipo.
// O app porta, em `src/nucleo/volumes.ts`, o que o card da web usa
// (`normalizar`, `volumeDe` e `rotuloDe`, com o selo) e, desde o Passo 9h
// (ADR 0034), o editor do mapa: `deTexto`, `paraTexto`, `faixaDe`,
// `totalDeVolumes`, `ultimoCapitulo`, `problemas`, `familiaDoMapa` e
// `mapaDoAggregate` (o mapa pronto do MangaDex).
//
//   cd app-react
//   npx esbuild src/lib/volumes.js --bundle --format=esm --platform=node \
//     --outdir=/tmp/claude-0/web
//   node ../app-mobile/src/nucleo/vetores/gerar-volumes.mjs

import { writeFileSync } from "node:fs";

import {
  ROTULOS,
  deTexto,
  faixaDe,
  familiaDoMapa,
  mapaDoAggregate,
  normalizar,
  paraTexto,
  problemas,
  rotuloDe,
  totalDeVolumes,
  ultimoCapitulo,
  volumeDe,
} from "/tmp/claude-0/web/volumes.js";

const MAPA = [
  { v: 2, de: 5, ate: 10 },
  { v: 1, de: 1, ate: 4 },
  { v: 3, de: 11, ate: 18 },
  { v: 5, de: 25, ate: 25 },
];

const mapas = {
  vazio: [],
  nulo: null,
  desordenado: MAPA,
  // o que o normalizar joga fora: fim antes do começo, número que não é
  // número, faixa nula, fim nulo (o `isFinite` da web lê null como 0). E o
  // que ele ACEITA: número escrito como texto — o `isFinite` global
  // converte. Infinity não entra: o JSON do vetor o gravaria como null.
  comLixo: [
    { v: 1, de: 1, ate: 4 },
    { v: 2, de: 10, ate: 5 },
    { v: "x", de: 5, ate: 9 },
    null,
    { v: 3, de: 11, ate: null },
    { v: 4, de: 19, ate: 24 },
    { v: 8, de: "30", ate: "32" },
  ],
  // empate no começo: o volume menor vem primeiro
  empate: [
    { v: 7, de: 1, ate: 3 },
    { v: 6, de: 1, ate: 5 },
  ],
  meioVolume: [
    { v: 1, de: 1, ate: 4.5 },
    { v: 1.5, de: 4.6, ate: 6 },
  ],
};

const normalizados = Object.entries(mapas).map(([nome, mapa]) => ({
  nome,
  mapa,
  normalizado: normalizar(mapa),
}));

const capitulos = [0, 1, 4, 4.5, 5, 10, 11, 18, 19, 22, 25, 26, 31, -1, "7", "", null, "x"];
const volumes = Object.entries(mapas).flatMap(([nome, mapa]) =>
  capitulos.map((capitulo) => ({ nome, mapa, capitulo, volume: volumeDe(mapa, capitulo) }))
);

const tipos = ["manga", "livro", "serie", "dorama", "anime", "filme", "desconhecido", null];
const rotulos = tipos.map((tipo) => {
  const r = rotuloDe(tipo);
  return {
    tipo,
    um: r.um,
    oUm: r.oUm,
    plural: r.plural,
    formato: r.formato,
    exemplo: r.exemplo,
    selo3: r.selo(3),
    selo12: r.selo(12.5),
    familia: familiaDoMapa(tipo),
  };
});

// ---------- o editor (Passo 9h) ----------
// O que a pessoa digita no campo, e o que a web entende disso.
const textos = [
  "1:1-4, 2:5-10, 3:11-18",
  "1:1-4; 2:5-10\n3:11-18",
  "4:19",
  " 1 : 1 - 4 ,, 2:5-10 , ",
  "1:1-4.5, 1.5:4.6-6",
  "1:4-1",
  "x:1-4, 2:5-10",
  "1-4",
  "1:1-4, lixo, 3:11",
  "1:a-4",
  "1:1-",
  "",
  null,
  42,
].map((texto) => ({ texto, mapa: deTexto(texto) }));

const escritos = [
  [
    { v: 1, de: 1, ate: 4 },
    { v: 2, de: 5, ate: 5 },
  ],
  [{ v: 1.5, de: 4.6, ate: 6 }],
  [],
  null,
].map((mapa) => ({ mapa, texto: paraTexto(mapa) }));

// O que se diz do mapa: as faixas, quantos volumes, até onde vai, e o
// que vale um aviso.
const leituras = [
  ...Object.entries(mapas).map(([nome, mapa]) => ({ nome, mapa })),
  {
    nome: "repetido",
    mapa: [
      { v: 1, de: 1, ate: 4 },
      { v: 1, de: 5, ate: 8 },
      { v: 3, de: 9, ate: 10 },
      { v: 3, de: 11, ate: 12 },
    ],
  },
  {
    nome: "sobreposto",
    mapa: [
      { v: 1, de: 1, ate: 5 },
      { v: 2, de: 5, ate: 10 },
      { v: 3, de: 9, ate: 12 },
    ],
  },
  {
    nome: "repetido e sobreposto",
    mapa: [
      { v: 2, de: 1, ate: 6 },
      { v: 2, de: 3, ate: 8 },
    ],
  },
  {
    nome: "buraco não é problema",
    mapa: [
      { v: 1, de: 1, ate: 4 },
      { v: 3, de: 11, ate: 18 },
    ],
  },
].map(({ nome, mapa }) => ({
  nome,
  mapa,
  total: totalDeVolumes(mapa),
  ultimo: ultimoCapitulo(mapa),
  problemas: problemas(mapa),
  faixas: [1, 2, 3, "2", 99, null].map((volume) => ({ volume, faixa: faixaDe(mapa, volume) })),
}));

// ---------- o mapa pronto do MangaDex ----------
// As três armadilhas do comentário da web: capítulos em ordem
// decrescente, a chave "none" nos dois níveis, e `[]` no lugar de `{}`.
const agregados = [
  {
    nome: "o formato real",
    agg: {
      volumes: {
        1: { volume: "1", count: 6, chapters: { 6: {}, 5: {}, 4: {}, 3: {}, 2: {}, 1: {} } },
        2: { volume: "2", count: 4, chapters: { 10: {}, 9.5: {}, 8: {}, 7: {} } },
        none: { volume: "none", chapters: { 11: {}, 12: {} } },
      },
    },
  },
  {
    nome: "capítulo sem número",
    agg: { volumes: { 3: { chapters: { none: {}, 20: {}, 18: {} } } } },
  },
  { nome: "volume sem capítulo", agg: { volumes: { 4: { chapters: {} }, 5: {} } } },
  { nome: "a lista vazia do PHP", agg: { volumes: [] } },
  {
    nome: "uma lista que não está vazia também não é mapa",
    agg: { volumes: [{ chapters: { 1: {} } }] },
  },
  { nome: "sem volumes", agg: {} },
  { nome: "nada", agg: null },
  {
    nome: "fora de ordem",
    agg: { volumes: { 10: { chapters: { 90: {} } }, 2: { chapters: { 9: {}, 12: {} } } } },
  },
].map((c) => ({ ...c, mapa: mapaDoAggregate(c.agg) }));

const saida = {
  gerado_de: "app-react/src/lib/volumes.js",
  gerado_em: new Date().toISOString().slice(0, 10),
  rotulos_conhecidos: Object.keys(ROTULOS),
  normalizados,
  volumes,
  rotulos,
  textos,
  escritos,
  leituras,
  agregados,
};

writeFileSync(new URL("./volumes.json", import.meta.url), JSON.stringify(saida, null, 2) + "\n");
console.log(
  `volumes.json: ${normalizados.length} mapas, ${volumes.length} capítulos, ${rotulos.length} tipos`
);
