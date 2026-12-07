// ---------- O gerador dos vetores dos tipos de mídia ----------
// Ver docs/decisoes/0007. Importa as tabelas do `helpers.js` da web e
// registra o que ELAS dizem. Uma unidade trocada de um lado fica vermelha do
// outro — e "unidade errada" é o defeito que a pessoa vê primeiro, num filme
// dizendo "128 cap." em vez de "128 min".
//
// Rodar da raiz do repositório, com o app-react instalado:
//
//   cd app-react
//   npx esbuild src/lib/helpers.js --bundle --format=esm --platform=node \
//     --outfile=/tmp/helpers-empacotada.mjs
//   node ../app-mobile/src/nucleo/vetores/gerar-tipos.mjs
//
// Depois de gerar, rode as duas suítes.

import { writeFileSync } from "node:fs";

import { ABAS, STATUS, TIPOS, fmtChap, somaPorUnidade } from "/tmp/helpers-empacotada.mjs";

const casosDeSoma = [
  {
    nome: "só mangá",
    obras: [
      { tipo: "manga", chapter: 10 },
      { tipo: "manga", chapter: 5 },
    ],
  },
  {
    nome: "mangá e anime",
    obras: [
      { tipo: "manga", chapter: 10 },
      { tipo: "anime", chapter: 3 },
    ],
  },
  {
    nome: "com filme",
    obras: [
      { tipo: "filme", chapter: 128 },
      { tipo: "livro", chapter: 200 },
    ],
  },
  {
    nome: "zero não conta",
    obras: [
      { tipo: "manga", chapter: 0 },
      { tipo: "manga", chapter: 4 },
    ],
  },
  { nome: "vazia", obras: [] },
];

// `NaN` não sobrevive ao JSON, então ele vai como texto e o teste desfaz.
const entradasDeFormatacao = [0, 1, 1.5, 2, 112, 357.25, null, undefined, NaN];

const saida = {
  gerado_de: "app-react/src/lib/helpers.js",
  gerado_em: new Date().toISOString().slice(0, 10),
  tipos: Object.entries(TIPOS).map(([id, t]) => ({ id, ...t })),
  status: Object.entries(STATUS).map(([id, s]) => ({ id, label: s.label })),
  abas: ABAS.map((a) => ({ id: a.id, label: a.label })),
  formatacao: entradasDeFormatacao.map((entrada) => ({
    entrada: Number.isNaN(entrada) ? "NaN" : (entrada ?? null),
    saida: fmtChap(entrada),
  })),
  soma: casosDeSoma.map((c) => ({ ...c, saida: somaPorUnidade(c.obras) })),
  tipoDesconhecidoCaiEm: TIPOS.manga.label,
};

writeFileSync(new URL("./tipos.json", import.meta.url), JSON.stringify(saida, null, 2) + "\n");
console.log(`tipos.json: ${saida.tipos.length} tipos, ${saida.abas.length} abas`);
