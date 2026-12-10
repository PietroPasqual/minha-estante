// ---------- O gerador dos vetores das pastas ----------
// Ver docs/decisoes/0007 e 0030. `lib/pastas.js` decide o que vira pasta na
// estante: duas ou mais obras com o mesmo nome de pasta (igualdade exata
// de texto), e a pilha entra na posição da primeira obra dela. A contagem
// da pasta é o `totalLido` de `lib/helpers.js` ("210 cap. · 130 ep.").
// O app porta os dois em `src/nucleo/pastas.ts`.
//
//   cd app-react
//   npx esbuild src/lib/pastas.js src/lib/helpers.js --bundle --format=esm \
//     --platform=node --outdir=/tmp/claude-0/web
//   node ../app-mobile/src/nucleo/vetores/gerar-pastas.mjs

import { writeFileSync } from "node:fs";

import { totalLido } from "/tmp/claude-0/web/helpers.js";
import { agruparEmPastas } from "/tmp/claude-0/web/pastas.js";

const obra = (id, serie, tipo = "manga", chapter = 1) => ({ id, serie, tipo, chapter });

// Cada lista é a estante JÁ filtrada e ordenada: o agrupamento respeita a
// ordem que chegou.
const listas = {
  vazia: [],
  semPasta: [obra("a", null), obra("b", "")],
  sozinhaNaPasta: [obra("a", "Berserk"), obra("b", null)],
  duasJuntas: [obra("a", "Berserk"), obra("b", "Berserk")],
  aPilhaEntraNaPrimeira: [
    obra("a", null),
    obra("b", "Monster"),
    obra("c", null),
    obra("d", "Monster"),
  ],
  duasPastas: [
    obra("a", "Fate"),
    obra("b", "Monster"),
    obra("c", "Fate"),
    obra("d", "Monster"),
    obra("e", "Fate"),
  ],
  igualdadeExata: [obra("a", "Fate"), obra("b", "fate"), obra("c", "Fate "), obra("d", "Fate")],
  // Uma pasta chamada "constructor" (ou qualquer chave de Object.prototype)
  // NÃO entra aqui: a web estoura com ela — `porSerie` é um objeto literal,
  // e `porSerie["constructor"].push` não é função. O app usa um Map; o caso
  // tem teste próprio em pastas.test.ts (ADR 0030).
};

const agrupamentos = Object.entries(listas).map(([nome, lista]) => ({
  nome,
  lista,
  entradas: agruparEmPastas(lista).map((e) =>
    e.tipo === "pasta"
      ? { tipo: "pasta", serie: e.serie, membros: e.membros.map((m) => m.id) }
      : { tipo: "obra", id: e.it.id }
  ),
}));

const totais = [
  [],
  [{ tipo: "manga", chapter: 0 }],
  [{ tipo: "manga", chapter: 10 }],
  [{ tipo: "manga", chapter: 10.5 }],
  [
    { tipo: "manga", chapter: 200 },
    { tipo: "anime", chapter: 24 },
    { tipo: "livro", chapter: 130 },
    { tipo: "manga", chapter: 10 },
  ],
  [
    { tipo: "anime", chapter: 12 },
    { tipo: "serie", chapter: 8 },
    { tipo: "filme", chapter: 120 },
  ],
  [
    { tipo: "desconhecido", chapter: 3 },
    { tipo: null, chapter: "4" },
  ],
].map((obras) => ({ obras, texto: totalLido(obras) }));

const saida = {
  gerado_de: "app-react/src/lib/pastas.js + totalLido de app-react/src/lib/helpers.js",
  gerado_em: new Date().toISOString().slice(0, 10),
  agrupamentos,
  totais,
};

writeFileSync(new URL("./pastas.json", import.meta.url), JSON.stringify(saida, null, 2) + "\n");
console.log(`pastas.json: ${agrupamentos.length} agrupamentos, ${totais.length} totais`);
