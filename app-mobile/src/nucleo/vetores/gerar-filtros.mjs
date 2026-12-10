// ---------- O gerador dos vetores dos filtros da estante ----------
// Ver docs/decisoes/0007 e 0027. Três arquivos da web decidem o que a
// estante mostra e em que ordem: `lib/filtros.js` (aba, tipo, tags, nota,
// busca e ordenação), `lib/arquivo.js` (a tag reservada `_arquivada`) e
// `lib/ordem-estavel.js` (a lista que não pula embaixo do dedo). O app
// porta os três em `src/nucleo/filtros.ts`, e este gerador grava o que a
// web RESPONDE para cada caso — o teste do app compara o porte contra isso.
//
// As obras daqui têm a forma da web (snake_case, `updated_at` em ISO). O
// teste converte para a forma do app antes de chamar o porte.
//
// Fora dos casos, de propósito: status desconhecido. A web o deixa fora da
// aba Lendo; o app o desenha como "Lendo" e o mostra lá (ADR 0022), e essa
// diferença tem teste próprio.
//
//   cd app-react
//   npx esbuild src/lib/filtros.js src/lib/arquivo.js src/lib/ordem-estavel.js \
//     --bundle --format=esm --platform=node --outdir=/tmp/claude-0/web
//   node ../app-mobile/src/nucleo/vetores/gerar-filtros.mjs

import { writeFileSync } from "node:fs";

import { alternarArquivo, estaArquivada, tagsVisiveis } from "/tmp/claude-0/web/arquivo.js";
import { contarFiltros, filtrarObras } from "/tmp/claude-0/web/filtros.js";
import { chaveDoContexto, esquecerOrdem, ordemEstavel } from "/tmp/claude-0/web/ordem-estavel.js";

const dia = (d) => `2026-09-${String(d).padStart(2, "0")}T12:00:00.000Z`;

// Cada obra existe para exercitar alguma coisa, e o comentário diz qual.
const OBRAS = [
  // favorita, nota máxima, empata com o11 na nota
  {
    id: "o01",
    name: "Berserk",
    status: "lendo",
    tipo: "manga",
    favorite: true,
    rating: 10,
    tags: ["seinen", "Dark"],
    serie: null,
    chapter: 300,
    last_chapter: 375,
    updated_at: dia(1),
  },
  // a busca "berserk" acha pelo nome e pela pasta; sem nota
  {
    id: "o02",
    name: "berserk of gluttony",
    status: "comecar",
    tipo: "manga",
    favorite: false,
    rating: null,
    tags: [],
    serie: "Berserk",
    chapter: 0,
    last_chapter: null,
    updated_at: dia(20),
  },
  // acento no começo do nome (A–Z) e na tag
  {
    id: "o03",
    name: "Ébano",
    status: "finalizado",
    tipo: "livro",
    favorite: false,
    rating: 8,
    tags: ["clássico"],
    serie: null,
    chapter: 200,
    last_chapter: 200,
    updated_at: dia(5),
  },
  // "abc" e "Abc": só a caixa muda (A–Z); empatam no updated_at
  {
    id: "o04",
    name: "abc",
    status: "em_pausa",
    tipo: "anime",
    favorite: true,
    rating: 6.5,
    tags: ["Shonen"],
    serie: "ABC",
    chapter: 3,
    last_chapter: 12,
    updated_at: dia(15),
  },
  {
    id: "o05",
    name: "Abc",
    status: "dropado",
    tipo: "anime",
    favorite: false,
    rating: 5,
    tags: ["shonen", "dark"],
    serie: null,
    chapter: 1,
    last_chapter: 24,
    updated_at: dia(15),
  },
  // last_chapter 0 é "sem total" para o atraso
  {
    id: "o06",
    name: "Zebra",
    status: "lendo",
    tipo: "serie",
    favorite: false,
    rating: 9,
    tags: ["drama"],
    serie: null,
    chapter: 5,
    last_chapter: 0,
    updated_at: dia(25),
  },
  // acento na busca, na tag e na pasta
  {
    id: "o07",
    name: "Ação total",
    status: "lendo",
    tipo: "filme",
    favorite: false,
    rating: 7,
    tags: ["ação"],
    serie: "Ação",
    chapter: 1,
    last_chapter: 1,
    updated_at: dia(10),
  },
  // arquivadas: uma favorita lendo, uma finalizada
  {
    id: "o08",
    name: "Arquivada lida",
    status: "lendo",
    tipo: "manga",
    favorite: true,
    rating: 7,
    tags: ["_arquivada", "seinen"],
    serie: null,
    chapter: 10,
    last_chapter: 50,
    updated_at: dia(28),
  },
  {
    id: "o09",
    name: "Arquivada fim",
    status: "finalizado",
    tipo: "dorama",
    favorite: false,
    rating: null,
    tags: ["_arquivada"],
    serie: null,
    chapter: 16,
    last_chapter: 16,
    updated_at: dia(2),
  },
  // tipo que o app não conhece: não entra no filtro "manga"
  {
    id: "o10",
    name: "Podcast estranho",
    status: "lendo",
    tipo: "podcast",
    favorite: false,
    rating: 3,
    tags: ["Dark"],
    serie: null,
    chapter: 2,
    last_chapter: null,
    updated_at: dia(12),
  },
  // favorita, empata com o06 no updated_at e com o01 na nota
  {
    id: "o11",
    name: "Vagabond",
    status: "em_pausa",
    tipo: "manga",
    favorite: true,
    rating: 10,
    tags: ["seinen", "Clássico"],
    serie: "Musashi",
    chapter: 327,
    last_chapter: 327,
    updated_at: dia(25),
  },
  {
    id: "o12",
    name: "Dorama X",
    status: "comecar",
    tipo: "dorama",
    favorite: false,
    rating: 8,
    tags: ["drama", "romance"],
    serie: null,
    chapter: 0,
    last_chapter: 16,
    updated_at: dia(8),
  },
  // sem tipo: a web o trata como mangá no filtro de tipo
  {
    id: "o13",
    name: "Sem tipo",
    status: "lendo",
    tipo: null,
    favorite: false,
    rating: null,
    tags: [],
    serie: null,
    chapter: 4,
    last_chapter: null,
    updated_at: dia(3),
  },
];

const CRITERIOS = [
  ["padrão", {}],
  ...["todos", "lendo", "comecar", "em_pausa", "dropado", "finalizado", "favoritos"].map((aba) => [
    `aba ${aba}`,
    { aba },
  ]),
  ...["manga", "anime", "livro", "podcast"].map((tipo) => [`tipo ${tipo}`, { tipo }]),
  ["tag dark", { tags: ["dark"] }],
  ["tags Dark e seinen", { tags: ["Dark", "seinen"] }],
  ["tags dark ou drama", { tags: ["dark", "drama"], modoTag: "ou" }],
  ["tag em caixa alta", { tags: ["SEINEN"] }],
  ["tag inexistente", { tags: ["inexistente"], modoTag: "ou" }],
  ...[6, 6.5, 8, 10].map((notaMin) => [`nota mínima ${notaMin}`, { notaMin }]),
  ...[
    "berserk",
    "  BER  ",
    "#dark",
    "#Dar",
    "#",
    "ação",
    "acao",
    "musashi",
    "abc",
    "#clássico",
    "seinen",
    "zzz",
  ].map((busca) => [`busca ${JSON.stringify(busca)}`, { busca }]),
  ...["recent", "az", "nota", "behind"].map((ordem) => [`ordem ${ordem}`, { ordem }]),
  ["arquivadas", { mostrarArquivadas: true }],
  ["arquivadas na aba lendo", { mostrarArquivadas: true, aba: "lendo" }],
  ["arquivadas em A–Z", { mostrarArquivadas: true, ordem: "az" }],
  ["lendo por nota", { aba: "lendo", ordem: "nota" }],
  ["mangá seinen nota 8+", { tipo: "manga", tags: ["seinen"], notaMin: 8 }],
  ["favoritos com busca b", { aba: "favoritos", busca: "b" }],
  ["busca a por atraso", { busca: "a", ordem: "behind" }],
  ["favoritos em A–Z (a estrela não sobe)", { aba: "todos", ordem: "az" }],
];

const filtros = CRITERIOS.map(([nome, criterios]) => ({
  nome,
  criterios,
  ids: filtrarObras(OBRAS, criterios).map((o) => o.id),
}));

const contagens = [
  {},
  { tipo: "manga" },
  { tags: ["a", "b"] },
  { notaMin: 8 },
  { busca: "   " },
  { busca: "x", tipo: "anime", tags: ["a"], notaMin: 6 },
].map((criterios) => ({ criterios, total: contarFiltros(criterios) }));

const arquivo = [
  [],
  ["a"],
  ["_arquivada"],
  ["a", "_arquivada"],
  ["_arquivada", "b", "_arquivada"],
].map((tags) => ({
  tags,
  arquivada: estaArquivada({ tags }),
  visiveis: tagsVisiveis({ tags }),
  alternada: alternarArquivo({ tags }),
}));

// ---------- a ordem estável, como uma sequência de chamadas ----------
// O retrato é estado: o que importa é a resposta de cada chamada dado o
// que veio antes. `esquecer` é o `esquecerOrdem` da web.
const ids = (...xs) => xs.map((id) => ({ id }));
const k1 = chaveDoContexto({});
const k2 = chaveDoContexto({ ordem: "az" });
const PASSOS = [
  { esquecer: true, lista: ids("a", "b", "c"), chave: k1 },
  { lista: ids("c", "a", "b"), chave: k1 },
  { lista: ids("c", "a", "b", "d"), chave: k1 },
  { lista: ids("d", "c", "b", "a"), chave: k1 },
  { lista: ids("d", "c", "b", "a"), chave: k2 },
  { esquecer: true, lista: ids("a", "d", "c", "b"), chave: k2 },
  { lista: ids("b", "a"), chave: k2 },
  { lista: ids("a", "b"), chave: k2 },
];
const sequencia = PASSOS.map(({ esquecer, lista, chave }) => {
  if (esquecer) esquecerOrdem();
  return {
    esquecer: !!esquecer,
    entrada: lista.map((o) => o.id),
    chave,
    saida: ordemEstavel(lista, chave).map((o) => o.id),
  };
});

const chaves = [
  {},
  { tags: ["b", "a"] },
  { tags: ["a", "b"] },
  {
    aba: "lendo",
    busca: "x",
    tipo: "anime",
    modoTag: "ou",
    notaMin: 8,
    ordem: "nota",
    mostrarArquivadas: true,
  },
].map((criterios) => ({ criterios, chave: chaveDoContexto(criterios) }));

const saida = {
  gerado_de: "app-react/src/lib/{filtros,arquivo,ordem-estavel}.js",
  gerado_em: new Date().toISOString().slice(0, 10),
  obras: OBRAS,
  filtros,
  contagens,
  arquivo,
  ordem_estavel: sequencia,
  chaves,
};

writeFileSync(new URL("./filtros.json", import.meta.url), JSON.stringify(saida, null, 2) + "\n");
console.log(
  `filtros.json: ${filtros.length} critérios, ${contagens.length} contagens, ${sequencia.length} passos de ordem estável`
);
