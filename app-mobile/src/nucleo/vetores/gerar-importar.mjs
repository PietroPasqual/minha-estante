// ---------- O gerador dos vetores da importação ----------
// Ver docs/decisoes/0007 e 0035. `lib/importar.js` decide como uma entrada
// de fora (AniList, MyAnimeList, Trakt — todas no mesmo formato) vira uma
// obra daqui: o status de lá, o capítulo e o total, a nota, a capa, o
// gênero como tag, a anotação; e, na prévia, o que é novo, o que já está
// na estante e o que se repete dentro da própria lista. O app porta tudo
// em `src/nucleo/importar.ts`.
//
// Os leitores de cada fonte (`services/importers/*`) falam com a rede e não
// exportam o pedaço puro; o do AniList foi portado com teste próprio.
//
//   cd app-react
//   npx esbuild src/lib/importar.js --bundle --format=esm --platform=node \
//     --outdir=/tmp/claude-0/web-importar
//   node ../app-mobile/src/nucleo/vetores/gerar-importar.mjs

import { writeFileSync } from "node:fs";

import {
  chaveDeStatus,
  chavesDaEntrada,
  obraDeEntrada,
  prepararImportacao,
  resumoDaImportacao,
  statusDe,
} from "/tmp/claude-0/web-importar/importar.js";

// ---------- os status de todas as fontes ----------
const brutos = [
  "CURRENT",
  "WATCHING",
  "READING",
  "REPEATING",
  "PLANNING",
  "Plan to Read",
  "Plan to Watch",
  "COMPLETED",
  "Completed",
  "PAUSED",
  "On-Hold",
  "on_hold",
  "DROPPED",
  "Dropped",
  "watching",
  "",
  null,
  "Algo novo",
].map((bruto) => ({ bruto, chave: chaveDeStatus(bruto), status: statusDe(bruto).status }));

// ---------- uma entrada vira uma obra ----------
const base = {
  fonte: "anilist",
  idExterno: "1",
  titulo: "Berserk",
  titulos: ["Berserk", "ベルセルク"],
  tipo: "manga",
  statusExterno: "CURRENT",
  progresso: 120,
  total: 380,
  nota: 9.5,
  pub: "pausada",
  capa: "https://s4.anilist.co/b.jpg",
  notas: "",
  generos: ["Action", "Drama", "Fantasy"],
};
const entradas = [
  { nome: "completa", e: base },
  {
    nome: "terminou lá sem contar episódio",
    e: { ...base, statusExterno: "COMPLETED", progresso: 0 },
  },
  {
    nome: "terminou e o total é desconhecido",
    e: { ...base, statusExterno: "COMPLETED", progresso: 0, total: 0 },
  },
  { nome: "progresso passa do total", e: { ...base, progresso: 412 } },
  { nome: "progresso e total quebrados", e: { ...base, progresso: "12.7", total: "abc" } },
  { nome: "negativo e nulo", e: { ...base, progresso: -3, total: null } },
  { nome: "nota zero não é nota", e: { ...base, nota: 0 } },
  { nome: "nota com casas e acima de 10", e: { ...base, nota: 10.04 } },
  { nome: "nota 7.25", e: { ...base, nota: 7.25 } },
  { nome: "nota 10.5: o teto vale depois de arredondar", e: { ...base, nota: 10.5 } },
  { nome: "nota que não é número", e: { ...base, nota: "bom" } },
  { nome: "sem capa nem situação", e: { ...base, capa: null, pub: null } },
  { nome: "anotação com espaço", e: { ...base, notas: "  li no ônibus  " } },
  { nome: "anotação só espaço", e: { ...base, notas: "   " } },
  { nome: "sem tipo", e: { ...base, tipo: undefined } },
  { nome: "abandonada", e: { ...base, statusExterno: "DROPPED", progresso: 0 } },
  {
    nome: "gêneros repetidos e desconhecidos",
    e: { ...base, generos: ["Action", "Ação", "Dark Fantasy", ""] },
  },
  { nome: "sem gêneros", e: { ...base, generos: undefined } },
  { nome: "título com espaço", e: { ...base, titulo: "  Berserk  " } },
  { nome: "sem título", e: { ...base, titulo: "" } },
  { nome: "nada", e: null },
].map(({ nome, e }) => ({
  nome,
  entrada: e,
  obra: obraDeEntrada(e),
  chaves: e ? chavesDaEntrada(e) : [],
}));

// ---------- a prévia ----------
const estante = [
  { id: "a", name: "Kimetsu no Yaiba" },
  { id: "b", name: "Re:Zero" },
  { id: "c", name: "" },
  { id: "d", name: "Vinland Saga" },
];
const lista = [
  { ...base, titulo: "Demon Slayer", titulos: ["Demon Slayer", "Kimetsu no Yaiba", "鬼滅の刃"] },
  { ...base, titulo: "re zero", titulos: ["re zero"] },
  { ...base, titulo: "Frieren", titulos: ["Frieren", "Sousou no Frieren"] },
  { ...base, titulo: "Sousou no Frieren", titulos: ["Sousou no Frieren"], tipo: "anime" },
  { ...base, titulo: "", titulos: [] },
  { ...base, titulo: "Monster", titulos: ["Monster"] },
  { ...base, titulo: "MONSTER!", titulos: [] },
  null,
];
const previa = prepararImportacao(lista, estante);
const previas = {
  lista,
  estante,
  novas: previa.novas.map((n) => ({ titulo: n.entrada.titulo, obra: n.obra })),
  duplicadas: previa.duplicadas.map((d) => ({
    titulo: d.entrada.titulo,
    existente: d.existente ? d.existente.id : null,
  })),
  invalidas: previa.invalidas.length,
  vazia: prepararImportacao([], []),
  // a estante com a mesma obra duas vezes: vale a PRIMEIRA
  repetidaNaEstante: prepararImportacao(
    [{ ...base, titulo: "Berserk", titulos: [] }],
    [
      { id: "x", name: "Berserk" },
      { id: "y", name: "berserk!" },
    ]
  ).duplicadas.map((d) => d.existente.id),
  nula: prepararImportacao(null, null),
};

const resumos = [
  { criadas: 0 },
  { criadas: 1 },
  { criadas: 12, duplicadas: 1 },
  { criadas: 3, duplicadas: 4, falhas: 1 },
  { criadas: 2, falhas: 2 },
  {},
  undefined,
].map((c) => ({ contas: c ?? null, frase: resumoDaImportacao(c) }));

const saida = {
  gerado_de: "app-react/src/lib/importar.js",
  gerado_em: new Date().toISOString().slice(0, 10),
  brutos,
  entradas,
  previas,
  resumos,
};

writeFileSync(new URL("./importar.json", import.meta.url), JSON.stringify(saida, null, 2) + "\n");
console.log(
  `importar.json: ${brutos.length} status, ${entradas.length} entradas, ${previa.novas.length} novas na prévia`
);
