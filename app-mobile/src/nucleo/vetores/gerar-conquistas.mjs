// ---------- O gerador dos vetores das conquistas ----------
// Ver docs/decisoes/0007 e 0038. `lib/conquistas.js` guarda a lista das
// conquistas (id, nome, descrição, o campo e o alvo do progresso) e as
// regras: o que cada uma pede, como o progresso se mostra e como a
// estante vira o objeto de estatísticas que elas leem. O app porta tudo em
// `src/nucleo/conquistas.ts`, e este vetor é o que prova que a lista e as
// regras são as mesmas.
//
// A web lê a meta da semana e duas marcas (`achv:backup`, `achv:coruja`)
// do `localStorage`. Aqui ele é um de mentira, preenchido caso a caso, e o
// relógio fica parado: os dias de estante e a semana da meta dependem dele.
//
//   cd app-react
//   npx esbuild src/lib/conquistas.js --bundle --format=esm --platform=node \
//     --outfile=/tmp/claude-0/web-conquistas/conquistas.js
//   TZ=America/Sao_Paulo node ../app-mobile/src/nucleo/vetores/gerar-conquistas.mjs

import { writeFileSync } from "node:fs";

import {
  CONQUISTAS,
  calcularStats,
  conquistaPorId,
  contarDesbloqueadas,
  idsDesbloqueados,
  leuDeMadrugada,
  progressoDe,
} from "/tmp/claude-0/web-conquistas/conquistas.js";

// ---------- o relógio parado ----------
const AGORA = Date.parse("2026-10-01T15:00:00-03:00");
const DataReal = Date;
globalThis.Date = class extends DataReal {
  constructor(...a) {
    if (a.length) super(...a);
    else super(AGORA);
  }
  static now() {
    return AGORA;
  }
};

// ---------- o localStorage de mentira ----------
// O `armazenamento.js` da web sonda o depósito na primeira leitura; daí em
// diante usa este. Cada caso limpa e escreve o que precisa.
const guardado = new Map();
globalThis.localStorage = {
  getItem: (k) => (guardado.has(k) ? guardado.get(k) : null),
  setItem: (k, v) => void guardado.set(k, String(v)),
  removeItem: (k) => void guardado.delete(k),
};
// A semana da meta é a do relógio parado (segunda, 28/09).
const SEMANA = "2026-09-28";

// ---------- a lista ----------
const lista = CONQUISTAS.map(({ test, ...resto }) => resto);

// ---------- as regras, campo a campo ----------
// Um objeto de estatísticas zerado e, para cada conquista com progresso,
// o campo dela um abaixo do alvo e no alvo. As booleanas, ligadas uma a
// uma. O vetor grava o que a web responde a cada um.
const ZERO = {
  totalObras: 0,
  totalCaps: 0,
  finalizadas: 0,
  favoritos: 0,
  notasDadas: 0,
  notas10: 0,
  temNota10: false,
  numTags: 0,
  tiposUsados: 0,
  filmes: 0,
  livros: 0,
  comCapa: 0,
  comNotas: 0,
  comLink: 0,
  pastas: 0,
  importadas: 0,
  naFila: 0,
  lendoAgora: 0,
  maiorObra: 0,
  maiorTemporada: 0,
  diasEstante: 0,
  metaBatida: false,
  amigos: 0,
  numGrupos: 0,
  maxSemana: 0,
  fezBackup: false,
  coruja: false,
};
const sinteticos = [{ nome: "zerado", stats: ZERO }];
for (const c of CONQUISTAS) {
  if (!c.progressoCampo) continue;
  for (const valor of [c.progressoAlvo - 1, c.progressoAlvo, c.progressoAlvo * 2]) {
    sinteticos.push({
      nome: `${c.progressoCampo} = ${valor}`,
      stats: { ...ZERO, [c.progressoCampo]: valor },
    });
  }
}
for (const campo of ["temNota10", "metaBatida", "fezBackup", "coruja"]) {
  sinteticos.push({ nome: `${campo} ligado`, stats: { ...ZERO, [campo]: true } });
}
sinteticos.push({
  nome: "campo negativo e quebrado",
  stats: { ...ZERO, totalObras: -3, favoritos: "abc" },
});
const regras = sinteticos.map(({ nome, stats }) => ({
  nome,
  stats,
  desbloqueadas: idsDesbloqueados(stats),
  quantas: contarDesbloqueadas(stats),
  progresso: Object.fromEntries(CONQUISTAS.map((c) => [c.id, progressoDe(c, stats)])),
}));

// ---------- a estante vira estatísticas ----------
const obra = (campos) => ({
  name: "Obra",
  chapter: 0,
  status: "lendo",
  favorite: false,
  rating: null,
  tags: [],
  tipo: "manga",
  cover_url: null,
  notes: "",
  link: "",
  serie: null,
  compartilhada_de: null,
  temporada: null,
  created_at: "2026-09-01T12:00:00Z",
  ...campos,
});
const estante = [
  obra({
    chapter: 120,
    status: "finalizado",
    favorite: true,
    rating: 10,
    tags: ["Ação", "reler"],
    cover_url: "https://c/1.jpg",
    notes: "li no ônibus",
    link: "https://l",
    serie: "Saga",
    created_at: "2025-09-15T12:00:00Z",
  }),
  obra({
    tipo: "anime",
    chapter: 24,
    rating: 9.5,
    tags: ["Ação"],
    serie: "Saga",
    temporada: 2,
    compartilhada_de: "amigo-1",
  }),
  obra({ tipo: "filme", chapter: 130, status: "finalizado", rating: 0, notes: "   ", link: "  " }),
  obra({ tipo: "livro", chapter: 320, status: "comecar", tags: ["Drama", "Romance"], serie: "" }),
  obra({ tipo: null, chapter: "abc", status: "em_pausa", rating: "8", created_at: "não é data" }),
  obra({ tipo: "dorama", chapter: 16, status: "lendo", rating: 10, temporada: "3" }),
];
const contextos = [
  { nome: "sem nada", obras: [], ctx: undefined, marcas: {} },
  { nome: "a estante, sem contexto", obras: estante, ctx: undefined, marcas: {} },
  {
    nome: "a estante, com amigos, grupos e a semana",
    obras: estante,
    ctx: { amigos: 2, grupos: 1, maxSemana: 57, leituras: [] },
    marcas: {},
  },
  {
    nome: "meta batida nesta semana",
    obras: estante.slice(0, 2),
    ctx: {},
    marcas: { "meta:alvo": "10", "meta:progresso": JSON.stringify({ semana: SEMANA, lidos: 12 }) },
  },
  {
    nome: "meta de outra semana não conta",
    obras: estante.slice(0, 2),
    ctx: {},
    marcas: {
      "meta:alvo": "10",
      "meta:progresso": JSON.stringify({ semana: "2026-09-21", lidos: 40 }),
    },
  },
  {
    nome: "meta zero nunca é batida",
    obras: estante.slice(0, 2),
    ctx: {},
    marcas: { "meta:alvo": "0", "meta:progresso": JSON.stringify({ semana: SEMANA, lidos: 3 }) },
  },
  {
    nome: "meta exatamente no alvo",
    obras: [],
    ctx: {},
    marcas: { "meta:alvo": "10", "meta:progresso": JSON.stringify({ semana: SEMANA, lidos: 10 }) },
  },
  {
    // 30 dias e 18 horas: são 30 dias inteiros, não 31
    nome: "dias de estante com fração",
    obras: [obra({ created_at: "2026-09-01T00:00:00Z" })],
    ctx: {},
    marcas: {},
  },
  { nome: "marca do backup", obras: [], ctx: {}, marcas: { "achv:backup": "1" } },
  { nome: "marca da coruja", obras: [], ctx: {}, marcas: { "achv:coruja": "1" } },
  {
    nome: "coruja pela leitura, sem marca",
    obras: [],
    ctx: { leituras: [{ delta: 1, created_at: "2026-09-30T05:30:00Z" }] },
    marcas: {},
  },
].map(({ nome, obras, ctx, marcas }) => {
  guardado.clear();
  for (const [k, v] of Object.entries(marcas)) guardado.set(k, v);
  return { nome, obras, ctx: ctx ?? null, marcas, stats: calcularStats(obras, ctx) };
});

// ---------- a madrugada ----------
// São Paulo: 05:30Z é 02:30; 08:00Z é 05:00 (já não é madrugada).
const madrugadas = [
  [{ delta: 1, created_at: "2026-09-30T05:30:00Z" }],
  [{ delta: 1, created_at: "2026-09-30T08:00:00Z" }],
  [{ delta: 1, created_at: "2026-09-30T07:59:00Z" }],
  [{ delta: 0, created_at: "2026-09-30T05:30:00Z" }],
  [{ delta: -1, created_at: "2026-09-30T05:30:00Z" }],
  [{ delta: 1, created_at: "não é data" }],
  [null],
  [],
  null,
].map((leituras) => ({ leituras, madrugada: leuDeMadrugada(leituras) }));

const porId = ["coruja", "primeira-pagina", "nao-existe", null].map((id) => ({
  id,
  nome: conquistaPorId(id)?.nome ?? null,
}));

const saida = {
  gerado_de: "app-react/src/lib/conquistas.js",
  fuso: process.env.TZ,
  agora: new DataReal(AGORA).toISOString(),
  lista,
  regras,
  contextos,
  madrugadas,
  porId,
  vazias: { semStats: idsDesbloqueados(null) },
};

writeFileSync(new URL("./conquistas.json", import.meta.url), JSON.stringify(saida, null, 2) + "\n");
console.log(
  `conquistas.json: ${lista.length} conquistas, ${regras.length} regras, ${contextos.length} estantes`
);
