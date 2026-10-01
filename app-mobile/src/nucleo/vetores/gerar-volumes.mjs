// ---------- O gerador dos vetores dos volumes ----------
// Ver docs/decisoes/0007 e 0030. `lib/volumes.js` diz em que volume (ou
// temporada) está o capítulo, a partir do mapa que a pessoa preencheu —
// `[{ v: 1, de: 1, ate: 4 }, …]` —, e como chamar a faixa em cada tipo.
// O app porta, em `src/nucleo/volumes.ts`, o que o card da web usa:
// `normalizar`, `volumeDe` e `rotuloDe` (com o selo). O editor do mapa
// (`deTexto`, `paraTexto`, `faixaDe`, `problemas`, `familiaDoMapa`,
// `mapaDoAggregate`) fica para quando o app editar volumes.
//
//   cd app-react
//   npx esbuild src/lib/volumes.js --bundle --format=esm --platform=node \
//     --outdir=/tmp/claude-0/web
//   node ../app-mobile/src/nucleo/vetores/gerar-volumes.mjs

import { writeFileSync } from "node:fs";

import { ROTULOS, normalizar, rotuloDe, volumeDe } from "/tmp/claude-0/web/volumes.js";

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
  return { tipo, um: r.um, plural: r.plural, selo3: r.selo(3), selo12: r.selo(12.5) };
});

const saida = {
  gerado_de: "app-react/src/lib/volumes.js",
  gerado_em: new Date().toISOString().slice(0, 10),
  rotulos_conhecidos: Object.keys(ROTULOS),
  normalizados,
  volumes,
  rotulos,
};

writeFileSync(new URL("./volumes.json", import.meta.url), JSON.stringify(saida, null, 2) + "\n");
console.log(
  `volumes.json: ${normalizados.length} mapas, ${volumes.length} capítulos, ${rotulos.length} tipos`
);
