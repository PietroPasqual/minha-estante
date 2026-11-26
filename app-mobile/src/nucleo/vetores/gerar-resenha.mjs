// ---------- O gerador dos vetores da resenha ----------
// Ver docs/decisoes/0007 e 0029. `lib/resenhas.js` decide quando um texto é
// resenha (não vazio depois de aparado, e até o teto da constraint
// `obras_resenha_tamanho`). O app porta isso em `src/nucleo/resenha.ts`.
// O trecho para o feed (`trechoDaResenha`) fica de fora: o feed está fora
// do escopo do app (regra 8).
//
//   cd app-react
//   npx esbuild src/lib/resenhas.js --bundle --format=esm --platform=node \
//     --outdir=/tmp/claude-0/web
//   node ../app-mobile/src/nucleo/vetores/gerar-resenha.mjs

import { writeFileSync } from "node:fs";

import { LIMITE_RESENHA, resenhaValida } from "/tmp/claude-0/web/resenhas.js";

const casos = [
  "Uma resenha.",
  "",
  "   ",
  null,
  "  com espaço em volta  ",
  "x".repeat(LIMITE_RESENHA),
  "x".repeat(LIMITE_RESENHA + 1),
  ` ${"x".repeat(LIMITE_RESENHA)} `,
].map((entrada) => ({ entrada, valida: resenhaValida(entrada) }));

const saida = {
  gerado_de: "app-react/src/lib/resenhas.js",
  gerado_em: new Date().toISOString().slice(0, 10),
  LIMITE_RESENHA,
  casos,
};

writeFileSync(new URL("./resenha.json", import.meta.url), JSON.stringify(saida, null, 2) + "\n");
console.log(`resenha.json: limite ${LIMITE_RESENHA}, ${casos.length} casos`);
