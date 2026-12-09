// ---------- O gerador dos vetores do ritmo da sessão ----------
// Ver docs/decisoes/0007 e 0085. `lib/ritmoDaSessao.js` diz o ritmo em
// palavras ("≈ 6 min por capítulo — nesse ritmo, o fim fica a ~28 h"), a
// linha viva da sessão ("+4 cap. · 24 min · …"), o tamanho do salto e das
// metas rápidas por tipo de obra, quanto da meta já foi, e os números do
// recibo de fim de sessão ("≈ 6,2 min/cap", "1 h 05 min") e o relógio da
// sessão ("18:42", que começa no zero). O app porta tudo
// em `src/nucleo/ritmoDaSessao.ts`: a frase tem de sair igual, vírgula por
// vírgula.
//
//   cd app-react
//   npx esbuild src/lib/ritmoDaSessao.js --bundle --format=esm --platform=node \
//     --outdir=/tmp/claude-0/web
//   node ../app-mobile/src/nucleo/vetores/gerar-ritmo-sessao.mjs

import { writeFileSync } from "node:fs";

import {
  metasDaSessao,
  progressoDaMeta,
  relogioDaSessao,
  resumoDaSessao,
  ritmoCurto,
  ritmoDaSessao,
  saltoDaSessao,
  tempoDaSessao,
} from "/tmp/claude-0/web/ritmoDaSessao.js";

// [minutos, antes, depois, total, unidadeLonga]
const ritmos = [
  [24, 29, 33, 300, "Capítulo"],
  [24, 29, 33, 0, "Capítulo"],
  [24, 29, 33, null, "Capítulo"],
  [24, 29, 33, 33, "Capítulo"],
  [24, 29, 33, 30, "Capítulo"],
  [10, 1, 5, 8, "Episódio"],
  [3, 10, 13, 14, "Capítulo"],
  [1, 0, 120, 121, "Página"],
  [90, 0, 3, 10, "Capítulo"],
  [31, 29, 34, 340, "Capítulo"],
  [0, 29, 33, 300, "Capítulo"],
  [-5, 29, 33, 300, "Capítulo"],
  [24, 33, 33, 300, "Capítulo"],
  [24, 33, 29, 300, "Capítulo"],
  [24, "29", "33", "300", "Capítulo"],
  [24, "x", 33, 300, "Capítulo"],
  [7, 0, 0.5, 2, "Volume"],
].map(([minutos, antes, depois, total, unidadeLonga]) => ({
  minutos,
  antes,
  depois,
  total,
  unidadeLonga,
  frase: ritmoDaSessao(minutos, antes, depois, total, unidadeLonga),
}));

// [minutos, antes, depois, total, unidade, unidadeLonga]
const resumos = [
  [24, 29, 33, 300, "cap.", "Capítulo"],
  [24.9, 29, 33, 300, "cap.", "Capítulo"],
  [0.6, 29, 30, 300, "cap.", "Capítulo"],
  [0, 29, 30, 300, "cap.", "Capítulo"],
  [10, 0, 0.5, null, "cap.", "Capítulo"],
  [10, 0, 0.333, null, "vol.", "Volume"],
  [45, 100, 150, 320, "pág.", "Página"],
  [12, 3, 4, 12, "ep.", "Episódio"],
  [30, 10, 10, 300, "cap.", "Capítulo"],
  [30, 12, 10, 300, "cap.", "Capítulo"],
  ["15", 1, 2, 3, "cap.", "Capítulo"],
  [null, 1, 2, 3, "cap.", "Capítulo"],
  ["abc", 1, 2, 3, "cap.", "Capítulo"],
].map(([minutos, antes, depois, total, unidade, unidadeLonga]) => ({
  minutos,
  antes,
  depois,
  total,
  unidade,
  unidadeLonga,
  frase: resumoDaSessao(minutos, antes, depois, total, unidade, unidadeLonga),
}));

// Os seis tipos da tabela TIPOS, e o que não é tipo nenhum.
const TIPOS = ["manga", "serie", "dorama", "anime", "filme", "livro", "manhwa", "", null];
const tipos = TIPOS.map((tipo) => ({
  tipo,
  salto: saltoDaSessao(tipo),
  metas: metasDaSessao(tipo),
}));

// [feito, meta]
const progressos = [
  [2, 5],
  [0, 5],
  [5, 5],
  [7, 5],
  [-1, 5],
  [null, 5],
  ["3", "10"],
  [1, 0],
  [1, -5],
  [1, null],
  [1, "abc"],
  [0.5, 3],
].map(([feito, meta]) => ({ feito, meta, progresso: progressoDaMeta(feito, meta) }));

// [minutos, lidos, unidade] — o terceiro número do recibo
const curtos = [
  [31, 5, "cap."],
  [45, 3, "ep."],
  [20, 40, "pág."],
  [10, 1, "cap."],
  [9, 1, "cap."],
  [7, 3, "vol."],
  [0, 5, "cap."],
  [31, 0, "cap."],
  [31, -2, "cap."],
  [90, 30, "min"],
  [31, 5, ""],
  [31, 5, null],
  ["31", "5", "cap."],
].map(([minutos, lidos, unidade]) => ({
  minutos,
  lidos,
  unidade,
  ritmo: ritmoCurto(minutos, lidos, unidade),
}));

const tempos = [
  0,
  59_999,
  60_000,
  31 * 60_000 + 7_000,
  59 * 60_000 + 59_999,
  60 * 60_000,
  65 * 60_000,
  125 * 60_000,
  -5,
  "abc",
  null,
].map((ms) => ({ ms, texto: tempoDaSessao(ms) }));

const relogios = [
  0,
  300,
  999,
  1_000,
  (18 * 60 + 42) * 1_000 + 500,
  59 * 60_000 + 59_999,
  60 * 60_000,
  (65 * 60 + 9) * 1_000,
  -5,
  "abc",
  null,
].map((ms) => ({ ms, texto: relogioDaSessao(ms) }));

const saida = {
  gerado_de: "app-react/src/lib/ritmoDaSessao.js",
  gerado_em: new Date().toISOString().slice(0, 10),
  ritmos,
  resumos,
  tipos,
  progressos,
  curtos,
  tempos,
  relogios,
};

writeFileSync(
  new URL("./ritmo-sessao.json", import.meta.url),
  JSON.stringify(saida, null, 2) + "\n"
);
console.log(
  `ritmo-sessao.json: ${ritmos.length} ritmos, ${resumos.length} resumos, ${tipos.length} tipos, ` +
    `${progressos.length} metas, ${curtos.length} ritmos curtos, ${tempos.length} tempos, ` +
    `${relogios.length} relógios`
);
