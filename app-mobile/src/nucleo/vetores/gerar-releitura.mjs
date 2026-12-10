// ---------- O gerador dos vetores do fim e do recomeço ----------
// Ver docs/decisoes/0007 e 0028. `lib/releitura.js` decide o que acontece
// quando uma obra chega ao fim: finaliza sozinha, trava o capítulo, trava
// o status de quem acabou os capítulos, carimba a data de término, leva o
// progresso até o total ao marcar "Finalizado", não deixa o + passar do
// total, e o Reler recomeça guardando a data. O app porta tudo isso em
// `src/nucleo/releitura.ts`, e este gerador grava o que a web responde.
//
// Toda função que aceita `quando` recebe o mesmo instante fixo: o padrão
// é `new Date()`, e um vetor com a hora da geração não provaria nada.
//
//   cd app-react
//   npx esbuild src/lib/releitura.js --bundle --format=esm --platform=node \
//     --outdir=/tmp/claude-0/web
//   node ../app-mobile/src/nucleo/vetores/gerar-releitura.mjs

import { writeFileSync } from "node:fs";

import {
  avisoDeStatusTravado,
  avisoDeTeto,
  capTravado,
  carimbarFim,
  chegouAoFim,
  completarProgresso,
  datasDeFim,
  datasDeReleitura,
  inicioDaPrimeira,
  leituraAtual,
  limitarAoTotal,
  linhasDeLeitura,
  ordinal,
  reler,
  seloDeReleitura,
  semCarimbo,
  statusTravado,
  vezesRelida,
} from "/tmp/claude-0/web/releitura.js";

const QUANDO = "2026-10-01T15:00:00.000Z";
const cem = (ano) =>
  Array.from({ length: 100 }, (_, i) => new Date(Date.UTC(ano, 0, 1 + i)).toISOString());

// Cada obra existe para exercitar uma guarda; o comentário diz qual.
const OBRAS = {
  // lendo, a 5 do fim
  lendo: {
    name: "Berserk",
    tipo: "manga",
    status: "lendo",
    chapter: 370,
    last_chapter: 375,
    first_chapter: null,
    releituras: [],
    finalizacoes: [],
    created_at: "2026-01-10T12:00:00.000Z",
  },
  // chegou ao fim pelos capítulos: trava capítulo E status
  noFim: {
    name: "Vagabond",
    tipo: "manga",
    status: "finalizado",
    chapter: 327,
    last_chapter: 327,
    first_chapter: null,
    releituras: [],
    finalizacoes: ["2026-05-01T20:00:00.000Z"],
    created_at: "2026-01-02T10:00:00.000Z",
  },
  // marcada à mão, sem total: trava o capítulo, NÃO o status
  aMao: {
    name: "Solo Leveling",
    tipo: "manga",
    status: "finalizado",
    chapter: 10,
    last_chapter: null,
    first_chapter: null,
    releituras: [],
    finalizacoes: [],
    created_at: "2026-03-03T10:00:00.000Z",
  },
  // acima do total (a API atrasou): o teto não rebaixa
  acima: {
    name: "Lookism",
    tipo: "manga",
    status: "lendo",
    chapter: 210,
    last_chapter: 206,
    first_chapter: null,
    releituras: [],
    finalizacoes: [],
    created_at: "2026-02-02T10:00:00.000Z",
  },
  // dorama relido uma vez: o verbo e o substantivo mudam com o tipo
  dorama: {
    name: "Dorama X",
    tipo: "dorama",
    status: "lendo",
    chapter: 3,
    last_chapter: 16,
    first_chapter: null,
    releituras: ["2026-03-01T21:00:00.000Z"],
    finalizacoes: ["2026-02-20T22:00:00.000Z"],
    created_at: "2026-02-01T10:00:00.000Z",
  },
  // começa no capítulo 5: o Reler volta para 4
  doCinco: {
    name: "Começa no 5",
    tipo: "manga",
    status: "finalizado",
    chapter: 50,
    last_chapter: 50,
    first_chapter: 5,
    releituras: [],
    finalizacoes: [],
    created_at: "2026-04-04T10:00:00.000Z",
  },
  // sem as colunas (quem não rodou o SQL) e sem carimbo de criação
  semColunas: { name: "Antiga", tipo: "livro", status: "lendo", chapter: 1, last_chapter: null },
  // lixo nas listas: só texto não vazio conta
  lixo: {
    name: "Lixo",
    tipo: "manga",
    status: "lendo",
    chapter: 0,
    last_chapter: 10,
    releituras: ["", 3, "2026-04-01T00:00:00.000Z", null, "  "],
    finalizacoes: "não é lista",
    created_at: "data ruim",
  },
  // listas no teto de 100 do CHECK
  cheia: {
    name: "Cheia",
    tipo: "manga",
    status: "lendo",
    chapter: 9,
    last_chapter: 10,
    first_chapter: null,
    releituras: cem(2020),
    finalizacoes: cem(2021),
    created_at: "2019-01-01T00:00:00.000Z",
  },
  // backup restaurado: registro DEPOIS da releitura
  restaurada: {
    name: "Restaurada",
    tipo: "manga",
    status: "lendo",
    chapter: 5,
    last_chapter: null,
    first_chapter: null,
    releituras: ["2025-01-01T10:00:00.000Z"],
    finalizacoes: [],
    created_at: "2026-08-06T10:00:00.000Z",
  },
  // filme: total 1, ainda em 0
  filme: {
    name: "Um filme",
    tipo: "filme",
    status: "comecar",
    chapter: 0,
    last_chapter: 1,
    first_chapter: null,
    releituras: [],
    finalizacoes: [],
    created_at: "2026-06-06T10:00:00.000Z",
  },
  // relida duas vezes: a ordem do histórico (mais recente primeiro)
  relidaDuas: {
    name: "Duas vezes",
    tipo: "manga",
    status: "lendo",
    chapter: 2,
    last_chapter: 20,
    first_chapter: null,
    releituras: ["2026-04-01T10:00:00.000Z", "2026-06-01T10:00:00.000Z"],
    finalizacoes: ["2026-03-20T10:00:00.000Z", "2026-05-20T10:00:00.000Z"],
    created_at: "2026-03-01T10:00:00.000Z",
  },
  // finalizada pelos capítulos, mas saiu capítulo novo: destrava
  saiuMais: {
    name: "Saiu mais",
    tipo: "manga",
    status: "finalizado",
    chapter: 100,
    last_chapter: 110,
    first_chapter: null,
    releituras: [],
    finalizacoes: ["2026-07-07T10:00:00.000Z"],
    created_at: "2026-01-01T10:00:00.000Z",
  },
};

const porObra = Object.fromEntries(
  Object.entries(OBRAS).map(([chave, obra]) => [
    chave,
    {
      datasDeReleitura: datasDeReleitura(obra),
      vezesRelida: vezesRelida(obra),
      datasDeFim: datasDeFim(obra),
      leituraAtual: leituraAtual(obra),
      seloDeReleitura: seloDeReleitura(obra),
      capTravado: capTravado(obra),
      statusTravado: statusTravado(obra),
      avisoDeStatusTravado: avisoDeStatusTravado(obra),
      avisoDeTeto: obra.last_chapter ? avisoDeTeto(obra) : null,
      reler: reler(obra, QUANDO),
      semCarimbo: semCarimbo(obra, "lendo"),
    },
  ])
);

const ordinais = [0, 1, 2, 3, 3.7, -1, "4", null, 12].map((n) => ({ n, saida: ordinal(n) }));

const fins = [
  ["lendo", 374],
  ["lendo", 375],
  ["lendo", 380],
  ["noFim", 327],
  ["noFim", 328],
  ["aMao", 99],
  ["acima", 211],
  ["filme", 1],
  ["filme", 0],
  ["saiuMais", 110],
  ["dorama", 16],
].map(([obra, novo]) => ({ obra, novo, saida: chegouAoFim(OBRAS[obra], novo) }));

const tetos = [
  ["lendo", 371],
  ["lendo", 376],
  ["lendo", 0],
  ["acima", 211],
  ["acima", 205],
  ["aMao", 1000],
  ["filme", 2],
  ["noFim", 330],
].map(([obra, valor]) => ({ obra, valor, saida: limitarAoTotal(OBRAS[obra], valor) }));

const carimbos = [
  ["lendo", { status: "finalizado" }],
  ["lendo", { status: "lendo" }],
  ["noFim", { status: "finalizado" }],
  ["cheia", { status: "finalizado" }],
  ["semColunas", { status: "finalizado" }],
  ["lendo", { status: "finalizado", chapter: 375 }],
  ["lendo", null],
].map(([obra, campos]) => ({ obra, campos, saida: carimbarFim(OBRAS[obra], campos, QUANDO) }));

const completos = [
  ["lendo", { status: "finalizado" }],
  ["lendo", { status: "finalizado", chapter: 372 }],
  ["lendo", { status: "em_pausa" }],
  ["noFim", { status: "finalizado" }],
  ["aMao", { status: "finalizado" }],
  ["acima", { status: "finalizado" }],
  ["filme", { status: "finalizado" }],
].map(([obra, campos]) => ({ obra, campos, saida: completarProgresso(OBRAS[obra], campos) }));

// O caminho inteiro que a web faz ao mudar o status: `mudarStatus`
// chama `completarProgresso(obra, carimbarFim(obra, { status }))`.
const mudancasDeStatus = [
  ["lendo", "finalizado"],
  ["lendo", "dropado"],
  ["aMao", "lendo"],
  ["filme", "finalizado"],
  ["cheia", "finalizado"],
].map(([obra, status]) => ({
  obra,
  status,
  travado: statusTravado(OBRAS[obra]),
  saida: completarProgresso(OBRAS[obra], carimbarFim(OBRAS[obra], { status }, QUANDO)),
}));

const LEITURAS = [
  { created_at: "2026-01-05T10:00:00.000Z" },
  { created_at: "2026-03-01T10:00:00.000Z" },
  { created_at: "lixo" },
  {},
];

const inicios = [
  ["lendo", []],
  ["lendo", LEITURAS],
  ["restaurada", []],
  ["semColunas", []],
  ["semColunas", LEITURAS],
  ["lixo", []],
  ["dorama", []],
  // leitura no MESMO instante do registro: nada o contradiz, é exato
  ["lendo", [{ created_at: "2026-01-10T12:00:00.000Z" }]],
].map(([obra, leituras]) => ({ obra, leituras, saida: inicioDaPrimeira(OBRAS[obra], leituras) }));

const linhas = [
  ["dorama", []],
  ["lendo", LEITURAS],
  ["semColunas", []],
  ["restaurada", []],
  ["noFim", []],
  ["relidaDuas", []],
].map(([obra, leituras]) => ({ obra, leituras, saida: linhasDeLeitura(OBRAS[obra], leituras) }));

const saida = {
  gerado_de: "app-react/src/lib/releitura.js",
  gerado_em: new Date().toISOString().slice(0, 10),
  quando: QUANDO,
  obras: OBRAS,
  por_obra: porObra,
  ordinais,
  fins,
  tetos,
  carimbos,
  completos,
  mudancas_de_status: mudancasDeStatus,
  inicios,
  linhas,
};

writeFileSync(new URL("./releitura.json", import.meta.url), JSON.stringify(saida, null, 2) + "\n");
console.log(
  `releitura.json: ${Object.keys(OBRAS).length} obras, ${fins.length} fins, ${tetos.length} tetos, ${carimbos.length} carimbos, ${linhas.length} históricos`
);
