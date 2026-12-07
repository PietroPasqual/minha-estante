// ---------- O gerador dos vetores das novidades de capítulo ----------
// Ver docs/decisoes/0007 e 0032. A conferida diária da web pergunta às
// fontes quantos capítulos cada obra tem e decide, com `aplicarConferida`
// (`lib/novidades.js`), o que é novidade, o que regravar (`last_chapter`
// só sobe; `pub_status` quando muda) e o que lembrar para a próxima vez.
// Antes disso, `lib/buscaCache.js` decide se o título que voltou é a obra
// que se procurou (`tituloConfiavel`, `linhaDoCatalogoConfere`) e lê a
// linha do catálogo compartilhado (`resultadoDeMidia`), e
// `lib/mangaupdates.js` lê a resposta do MangaUpdates (`lerSerie`). O app
// porta tudo isso em `src/nucleo/novidades.ts` e
// `src/nucleo/catalogo/contagem.ts`.
//
// Os "conhecidos" moram no armazenamento da web; aqui, sem localStorage,
// ele cai na memória. Cada caso usa ids próprios, para um não herdar o
// conhecido do outro, e o preparo é feito pelo próprio `limparNovidade`.
//
//   cd app-react
//   npx esbuild src/lib/novidades.js src/lib/buscaCache.js src/lib/mangaupdates.js \
//     --bundle --format=esm --platform=node --outdir=/tmp/claude-0/web
//   node ../app-mobile/src/nucleo/vetores/gerar-novidades.mjs

import { writeFileSync } from "node:fs";

import {
  linhaDoCatalogoConfere,
  resultadoDeMidia,
  termoDeBusca,
  tituloConfiavel,
} from "/tmp/claude-0/web/buscaCache.js";
import { estadoDoStatus, lerSerie, totalDoStatus } from "/tmp/claude-0/web/mangaupdates.js";
import { aplicarConferida, lerConhecidos, limparNovidade } from "/tmp/claude-0/web/novidades.js";

// ---------- a conferida ----------
// `conhecido`: o que a conferida anterior deixou guardado (null = nunca).
const casos = [
  {
    nome: "nunca conferida: o que passou do total cadastrado é novidade",
    obra: { last_chapter: 100, pub_status: "lancamento" },
    conhecido: null,
    r: { total: 103, pub: "lancamento" },
  },
  {
    nome: "já conferida: conta a partir do que se sabia",
    obra: { last_chapter: 103, pub_status: "lancamento" },
    conhecido: 101,
    r: { total: 103, pub: "lancamento" },
  },
  {
    nome: "nada novo",
    obra: { last_chapter: 103, pub_status: "lancamento" },
    conhecido: 103,
    r: { total: 103, pub: "lancamento" },
  },
  {
    nome: "a fonte atrasada não rebaixa o total nem anuncia",
    obra: { last_chapter: 112, pub_status: "lancamento" },
    conhecido: 112,
    r: { total: 76, pub: "lancamento" },
  },
  {
    nome: "a fonte voltando de 76 para 80 não é novidade de quem já sabe 112",
    obra: { last_chapter: 112, pub_status: "lancamento" },
    conhecido: 76,
    r: { total: 80, pub: "lancamento" },
  },
  {
    nome: "a publicação acabou: só a situação muda",
    obra: { last_chapter: 50, pub_status: "lancamento" },
    conhecido: 50,
    r: { total: 50, pub: "finalizada" },
  },
  {
    nome: "total e situação juntos",
    obra: { last_chapter: 10, pub_status: "lancamento" },
    conhecido: 10,
    r: { total: 12, pub: "pausada" },
  },
  {
    nome: "sem total cadastrado e nunca conferida",
    obra: { last_chapter: null, pub_status: "lancamento" },
    conhecido: null,
    r: { total: 120, pub: "lancamento" },
  },
  {
    nome: "sem total cadastrado, mas já conferida",
    obra: { last_chapter: null, pub_status: "lancamento" },
    conhecido: 118,
    r: { total: 120, pub: "lancamento" },
  },
  {
    nome: "a fonte não achou nada",
    obra: { last_chapter: 10, pub_status: "lancamento" },
    conhecido: 10,
    r: null,
  },
  {
    nome: "a fonte achou, mas sem contagem",
    obra: { last_chapter: 10, pub_status: "lancamento" },
    conhecido: 10,
    r: { total: 0, pub: "finalizada" },
  },
  {
    nome: "número escrito como texto",
    obra: { last_chapter: "10", pub_status: "lancamento" },
    conhecido: null,
    r: { total: "12.5", pub: "lancamento" },
  },
  {
    nome: "sem situação na resposta, a da obra fica",
    obra: { last_chapter: 10, pub_status: "pausada" },
    conhecido: 10,
    r: { total: 11 },
  },
];

const conferidas = casos.map((caso, i) => {
  const id = `c${i}`;
  if (caso.conhecido !== null) limparNovidade(id, caso.conhecido);
  const obra = { id, ...caso.obra };
  const { novidades, atualizar } = aplicarConferida([obra], caso.r ? { [id]: caso.r } : {});
  const depois = lerConhecidos()[id];
  return {
    nome: caso.nome,
    obra: caso.obra,
    conhecido: caso.conhecido,
    r: caso.r,
    novos: novidades[id] ?? null,
    atualizar: atualizar.find((a) => a.id === id) ?? null,
    conhecidoDepois: depois ?? null,
  };
});

// ---------- o título que voltou é a obra que se procurou? ----------
const pares = [
  ["One Piece", "One Piece"],
  ["one piece!", "ONE PIECE"],
  ["Solo Leveling", "Solo Leveling: Ragnarok"],
  ["Berserk", "Berserk of Gluttony"],
  ["Kingdom", "Kingdom Hearts"],
  ["Vinland Saga", "Vinland Saga Season 2"],
  ["Dr. Stone", "Dr Stone"],
  ["", "Algo"],
  ["Algo", null],
  ["나 혼자만 레벨업", "Solo Leveling"],
  // contido, com 61% do tamanho, mas no MEIO: não é começo, não vale
  ["Leveling", "Solo Leveling"],
].map(([buscado, encontrado]) => ({
  buscado,
  encontrado,
  confia: tituloConfiavel(buscado, encontrado),
}));

const linhas = [
  {
    buscado: "Solo Leveling",
    linha: { titulo: "Na Honjaman Level Up", titulo_alt: ["Solo Leveling"] },
  },
  { buscado: "Solo Leveling", linha: { titulo: "Outra", titulo_alt: ["Mais outra", 3] } },
  { buscado: "Solo Leveling", linha: { titulo: "Solo Leveling", titulo_alt: "não é lista" } },
  { buscado: "Solo Leveling", linha: null },
].map((c) => ({ ...c, confere: linhaDoCatalogoConfere(c.buscado, c.linha) }));

const midias = [
  {
    titulo: "Berserk",
    total: 375,
    pub: "pausada",
    capa_url: "https://c",
    generos: ["Action", null, ""],
  },
  { titulo: "Sem total", total: null, pub: null },
  { titulo: "Total texto", total: "12", pub: "finalizada", generos: "não é lista" },
  { titulo: "Negativo", total: -3 },
  { titulo: "", total: 10 },
  null,
].map((linha) => ({ linha, resultado: resultadoDeMidia(linha) }));

const termos = ["  One Piece!  ", "Dr. Stone", "", null, "나 혼자만 레벨업"].map((nome) => ({
  nome,
  termo: termoDeBusca(nome),
}));

// ---------- o MangaUpdates ----------
const series = [
  {
    title: "Berserk",
    type: "Manga",
    status: "374 Chapters (Ongoing)",
    latest_chapter: 0,
    completed: false,
  },
  {
    title: "Vagabond",
    type: "Manga",
    status: "327 Chapters (Complete)\n37 Volumes",
    completed: true,
  },
  { title: "Hunter x Hunter", type: "Manga", status: "400 Chapters (Hiatus)", latest_chapter: 401 },
  { title: "Cancelada", type: "Manhwa", status: "45 chapters (Cancelled)" },
  { title: "Light novel", type: "Novel", status: "100 Chapters (Ongoing)" },
  { title: "Sem tipo", type: "", status: "10 Chapters" },
  { title: "Só o campo", type: "Manhua", status: "", latest_chapter: "88.5", completed: true },
  { title: "Dois números", type: "Manga", status: "12 Chapters + 3 Extra chapters (Ongoing)" },
  null,
].map((detalhe) => ({ detalhe, serie: lerSerie(detalhe) }));

const status = [
  ["120 Chapters (Ongoing)", false],
  ["Hiatus", false],
  ["", true],
  [null, false],
  ["Chapter 5.5 and 12 chapters", false],
].map(([texto, completo]) => ({
  texto,
  completo,
  total: totalDoStatus(texto),
  estado: estadoDoStatus(texto, completo),
}));

const saida = {
  gerado_de:
    "app-react/src/lib/novidades.js (aplicarConferida) + lib/buscaCache.js + lib/mangaupdates.js",
  gerado_em: new Date().toISOString().slice(0, 10),
  conferidas,
  pares,
  linhas,
  midias,
  termos,
  series,
  status,
};

writeFileSync(new URL("./novidades.json", import.meta.url), JSON.stringify(saida, null, 2) + "\n");
console.log(
  `novidades.json: ${conferidas.length} conferidas, ${pares.length} pares, ${linhas.length} linhas, ${midias.length} mídias, ${series.length} séries`
);
