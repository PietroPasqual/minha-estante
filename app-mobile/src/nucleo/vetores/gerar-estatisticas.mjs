// ---------- O gerador dos vetores da tela de Estatísticas ----------
// Ver docs/decisoes/0007 e 0037. O `StatsModal` da web desenha o que estas
// funções respondem: como a pessoa dá nota (`lib/estatisticas.js`), quanto
// tempo uma leitura leva (`lib/tempo.js`), o ano a ano (`lib/anos.js`), o
// mapa de calor dos seis meses (`lib/streak.js`) e o progresso das últimas
// oito semanas (`services/statsService.js`). O app porta tudo em
// `src/nucleo/estatisticas.ts`, `src/nucleo/ritmo.ts` e `src/nucleo/anos.ts`.
//
// O `leiturasPorSemana` da web consulta o banco e lê o relógio. Aqui ele
// roda de verdade, com o `fetch` global trocado por um que responde a
// consulta do PostgREST com as leituras do vetor, e o relógio parado — o
// mesmo código que a web executa, cliente do Supabase incluso, e não uma
// releitura dele.
//
//   cd app-react
//   npx esbuild src/lib/estatisticas.js src/lib/tempo.js src/lib/anos.js src/lib/streak.js \
//     --bundle --format=esm --platform=node --outdir=/tmp/claude-0/web-estatisticas
//   npx esbuild src/services/statsService.js --bundle --format=esm --platform=node \
//     --define:import.meta.env='{"VITE_SUPABASE_URL":"https://vetor.invalid","VITE_SUPABASE_ANON_KEY":"vetor"}' \
//     --log-level=error --outfile=/tmp/claude-0/web-estatisticas/statsService.js
//   TZ=America/Sao_Paulo node ../app-mobile/src/nucleo/vetores/gerar-estatisticas.mjs
//
// O TZ é parte do vetor: o ano, o dia do mapa e o começo da semana são os do
// relógio LOCAL. O teste do app exige o mesmo fuso.

import { writeFileSync } from "node:fs";

import {
  MINIMO_ANOS,
  fraseDoAno,
  leiturasTerminadas,
  melhorAno,
  melhorDe,
  porAno,
  semDataDeFim,
} from "/tmp/claude-0/web-estatisticas/anos.js";
import {
  MINIMO_NOTAS,
  faltamParaDesvio,
  fraseDeNotas,
  histogramaDeNotas,
  mediaEDesvio,
  notasDe,
  semGenero,
} from "/tmp/claude-0/web-estatisticas/estatisticas.js";
import { inicioSemana, leiturasPorSemana } from "/tmp/claude-0/web-estatisticas/statsService.js";
import { mapaDeCalor } from "/tmp/claude-0/web-estatisticas/streak.js";
import {
  MINIMO_DURACOES,
  duracaoDaEstante,
  duracoesDe,
  faltamParaMediana,
  fraseDeTempo,
  maratonas,
  medianaDeDias,
  ritmoDe,
} from "/tmp/claude-0/web-estatisticas/tempo.js";

// ---------- o relógio parado ----------
// `new Date()` sem argumento e `Date.now()` passam a responder `agora`; com
// argumento, a data de sempre. O código da web procura o `Date` global na
// hora de chamar, e não na de importar.
let agora = Date.parse("2026-10-01T15:00:00-03:00");
const DataReal = Date;
globalThis.Date = class extends DataReal {
  constructor(...a) {
    if (a.length) super(...a);
    else super(agora);
  }
  static now() {
    return agora;
  }
};

// ---------- notas ----------
const comNotas = (notas, tags = []) =>
  notas.map((rating, i) => ({ id: `n${i}`, name: `Obra ${i}`, rating, tags }));
const conjuntos = [
  { nome: "nenhuma", obras: [] },
  { nome: "só não avaliadas e lixo", obras: comNotas([0, null, undefined, "abc", -2]) },
  { nome: "uma nota", obras: comNotas([8]) },
  { nome: "quatro notas: falta uma", obras: comNotas([7, 8, 9, 6]) },
  { nome: "decimal do AniList, acima de 10 e quase zero", obras: comNotas([9.5, 12, 0.4, 7.5, 3]) },
  { nome: "concentradas e altas", obras: comNotas([9, 9, 9, 10, 9]) },
  { nome: "concentradas e medianas", obras: comNotas([6, 6, 7, 6, 6]) },
  { nome: "espalhadas", obras: comNotas([1, 10, 2, 10, 1, 9]) },
  { nome: "variadas e generosas", obras: comNotas([10, 10, 7, 6, 10, 10, 9]) },
  { nome: "variadas e exigentes", obras: comNotas([4, 6, 8, 3, 5]) },
  { nome: "variadas e saudáveis", obras: comNotas([7, 5, 8, 9, 6]) },
  { nome: "desvio exatamente 1", obras: comNotas([6, 8, 6, 8, 6, 8]) },
  { nome: "desvio exatamente 2: ainda variadas", obras: comNotas([5, 9, 5, 9, 5, 9]) },
  { nome: "média exatamente 8.5, variadas", obras: comNotas([10, 7, 10, 7, 10, 7]) },
  { nome: "média exatamente 6, variadas", obras: comNotas([4, 8, 4, 8, 6]) },
  { nome: "uma obra nula no meio", obras: [...comNotas([8, 9]), null] },
].map(({ nome, obras }) => {
  const resumo = mediaEDesvio(obras);
  return {
    nome,
    obras,
    notas: notasDe(obras),
    histograma: histogramaDeNotas(obras),
    resumo,
    frase: fraseDeNotas(resumo),
    faltam: faltamParaDesvio(resumo.n),
  };
});
const faltas = [0, 1, 4, 5, 9, null, "3", "x"].map((n) => ({ n, faltam: faltamParaDesvio(n) }));

const semGeneros = [
  { obras: [], n: 0 },
  {
    obras: [
      { tags: ["Ação", "reler depois"] },
      { tags: ["reler depois"] },
      { tags: [] },
      { tags: null },
      { tags: ["romance"] },
    ],
  },
].map(({ obras }) => ({ obras, n: semGenero(obras) }));

// ---------- tempo ----------
const obrasDoTempo = [
  {
    id: "a",
    name: "Berserk",
    tipo: "manga",
    status: "finalizado",
    chapter: 100,
    last_chapter: 100,
    created_at: "2026-01-01T12:00:00Z",
    finalizacoes: ["2026-01-08T12:00:00Z"],
    releituras: [],
  },
  {
    id: "b",
    name: "Frieren",
    tipo: "anime",
    status: "finalizado",
    chapter: 28,
    last_chapter: 28,
    created_at: "2026-02-01T10:00:00Z",
    finalizacoes: ["2026-02-01T20:00:00Z"],
    releituras: [],
  },
  {
    id: "c",
    name: "Monster",
    tipo: "manga",
    status: "finalizado",
    chapter: 162,
    last_chapter: 162,
    created_at: "2025-01-01T12:00:00Z",
    finalizacoes: ["2025-03-01T12:00:00Z", "2025-06-10T12:00:00Z"],
    releituras: ["2025-06-01T12:00:00Z"],
  },
  {
    id: "d",
    name: "Restaurada",
    tipo: "manga",
    status: "finalizado",
    chapter: 40,
    last_chapter: 40,
    created_at: "2026-05-01T12:00:00Z",
    finalizacoes: ["2026-04-01T12:00:00Z"],
    releituras: [],
  },
  {
    id: "e",
    name: "Lendo ainda",
    tipo: "manga",
    status: "lendo",
    chapter: 10,
    last_chapter: 200,
    created_at: "2026-03-01T12:00:00Z",
    finalizacoes: [],
    releituras: [],
  },
  {
    id: "f",
    name: "Só o total",
    tipo: "livro",
    status: "finalizado",
    chapter: 0,
    last_chapter: 320,
    created_at: "2026-06-01T12:00:00Z",
    finalizacoes: ["2026-06-11T12:00:00Z"],
    releituras: [],
  },
  {
    id: "g",
    name: "Sem registro",
    tipo: "filme",
    status: "finalizado",
    chapter: 120,
    last_chapter: 120,
    finalizacoes: ["2026-07-01T12:00:00Z"],
    releituras: [],
  },
  {
    id: "h",
    name: "Akira",
    tipo: "manga",
    status: "finalizado",
    chapter: 120,
    last_chapter: 120,
    created_at: "2026-08-01T12:00:00Z",
    finalizacoes: ["2026-08-08T12:00:00Z"],
    releituras: [],
  },
  {
    id: "i",
    name: "Sem capítulo",
    tipo: "manga",
    status: "finalizado",
    chapter: 0,
    last_chapter: null,
    created_at: "2026-08-01T12:00:00Z",
    finalizacoes: ["2026-08-03T12:00:00Z"],
    releituras: [],
  },
  {
    // a releitura começou DEPOIS do fim que lhe cabe: relógio errado, ou
    // backup restaurado — a 2ª leitura não tem duração
    id: "k",
    name: "Fim antes do começo",
    tipo: "manga",
    status: "finalizado",
    chapter: 30,
    last_chapter: 30,
    created_at: "2025-01-01T12:00:00Z",
    finalizacoes: ["2025-03-01T12:00:00Z", "2025-05-01T12:00:00Z"],
    releituras: ["2025-06-01T12:00:00Z"],
  },
  {
    // 2 dias e 20 horas: são 2 dias inteiros, não 3
    id: "l",
    name: "Quase três dias",
    tipo: "manga",
    status: "finalizado",
    chapter: 60,
    last_chapter: 60,
    created_at: "2026-01-01T00:00:00Z",
    finalizacoes: ["2026-01-03T20:00:00Z"],
    releituras: [],
  },
  {
    id: "j",
    name: "Lixo nas datas",
    tipo: "manga",
    status: "finalizado",
    chapter: 5,
    last_chapter: 5,
    created_at: "não é data",
    finalizacoes: ["também não", 42, null],
    releituras: "nem lista",
  },
];
const porObra = obrasDoTempo.map((o) => ({ id: o.id, duracoes: duracoesDe(o) }));
const estantes = [
  { nome: "toda", obras: obrasDoTempo },
  { nome: "vazia", obras: [] },
  { nome: "duas leituras: insuficiente", obras: obrasDoTempo.slice(0, 2) },
  { nome: "três leituras: o mínimo", obras: [obrasDoTempo[0], obrasDoTempo[1], obrasDoTempo[7]] },
  { nome: "só pisos", obras: [obrasDoTempo[3], obrasDoTempo[6]] },
  { nome: "nula", obras: null },
].map(({ nome, obras }) => {
  const r = duracaoDaEstante(obras);
  return {
    nome,
    ids: (obras ?? []).map((o) => o.id),
    resumo: {
      ...r,
      maisRapida: r.maisRapida && {
        id: r.maisRapida.obra.id,
        n: r.maisRapida.n,
        dias: r.maisRapida.dias,
      },
      maisLenta: r.maisLenta && {
        id: r.maisLenta.obra.id,
        n: r.maisLenta.n,
        dias: r.maisLenta.dias,
      },
    },
    frase: fraseDeTempo(r),
    maratonas: maratonas(obras, {}, 10).map((m) => ({ ...m, obra: m.obra.id })),
    tres: maratonas(obras).map((m) => m.obra.id),
  };
});
const medianas = [[], [3], [1, 9], [5, 1, 3], [0, 0, 7, 8], [2, NaN, 4], [10, 1, 2, 3]].map(
  (v) => ({ valores: v.map((x) => (Number.isNaN(x) ? "NaN" : x)), mediana: medianaDeDias(v) })
);
const ritmos = [
  [7, 100],
  [0, 50],
  [3, 10],
  [-1, 10],
  [5, 0],
  [5, "abc"],
  [NaN, 10],
  [4, "21"],
].map(([dias, caps]) => ({
  dias: Number.isNaN(dias) ? "NaN" : dias,
  capitulos: caps,
  ritmo: ritmoDe(dias, caps),
}));
const frasesDeTempo = [
  { n: 5, mediana: 0, suficiente: true, pelaMetade: 0 },
  { n: 5, mediana: 1, suficiente: true, pelaMetade: 0 },
  { n: 5, mediana: 5, suficiente: true, pelaMetade: 3 },
  { n: 6, mediana: 7, suficiente: true, pelaMetade: 3 },
  { n: 6, mediana: 8, suficiente: true, pelaMetade: 2 },
  { n: 4, mediana: 14, suficiente: true, pelaMetade: 0 },
  { n: 4, mediana: 31, suficiente: true, pelaMetade: 0 },
  { n: 4, mediana: 32, suficiente: true, pelaMetade: 0 },
  { n: 4, mediana: 45, suficiente: true, pelaMetade: 0 },
  { n: 4, mediana: 75, suficiente: true, pelaMetade: 0 },
  { n: 4, mediana: 400, suficiente: true, pelaMetade: 1 },
  { n: 2, mediana: 4, suficiente: false, pelaMetade: 0 },
  { n: 3, mediana: null, suficiente: true, pelaMetade: 0 },
].map((r) => ({ resumo: r, frase: fraseDeTempo(r) }));
const faltasDeMediana = [0, 2, 3, 7, null, "1"].map((n) => ({ n, faltam: faltamParaMediana(n) }));

// ---------- anos ----------
// A virada: 2025-01-01T02:00Z é 31/12/2024 em São Paulo, e conta em 2024.
const obrasDosAnos = [
  { id: "a", status: "finalizado", finalizacoes: ["2022-05-01T12:00:00Z"], releituras: [] },
  {
    id: "b",
    status: "finalizado",
    finalizacoes: ["2025-01-01T02:00:00Z", "2025-06-01T12:00:00Z"],
    releituras: ["2025-03-01T12:00:00Z"],
  },
  { id: "c", status: "finalizado", finalizacoes: [], releituras: [] },
  { id: "d", status: "finalizado", finalizacoes: ["2025-02-01T12:00:00Z"], releituras: ["x", "y"] },
  { id: "e", status: "lendo", finalizacoes: ["2024-07-01T12:00:00Z"], releituras: [] },
  { id: "f", status: "finalizado", finalizacoes: ["data ruim"], releituras: [] },
  // relida e ainda sem fim: não é "sem data", porque não terminou
  { id: "g", status: "lendo", finalizacoes: [], releituras: ["2025-08-01T12:00:00Z"] },
  null,
];
const terminadas = leiturasTerminadas(obrasDosAnos).map((l) => ({ ...l, obra: l.obra.id }));
const tabelas = [
  { nome: "a estante", obras: obrasDosAnos },
  { nome: "vazia", obras: [] },
  { nome: "um ano só", obras: [obrasDosAnos[3]] },
  { nome: "empate fica com o mais recente", obras: [obrasDosAnos[0], obrasDosAnos[4]] },
  { nome: "nula", obras: null },
].map(({ nome, obras }) => {
  const linhas = porAno(obras);
  const sem = semDataDeFim(obras);
  return {
    nome,
    ids: (obras ?? []).map((o) => o?.id ?? null),
    linhas,
    melhor: melhorAno(obras),
    sem,
    frase: fraseDoAno(linhas, sem),
    fraseSemRessalva: fraseDoAno(linhas),
  };
});
const frasesDoAno = [
  {
    linhas: [
      { ano: 2023, terminadas: 3, releituras: 0 },
      { ano: 2024, terminadas: 0, releituras: 0 },
      { ano: 2025, terminadas: 3, releituras: 1 },
    ],
    sem: 0,
  },
  {
    linhas: [
      { ano: 2022, terminadas: 9, releituras: 0 },
      { ano: 2023, terminadas: 0, releituras: 0 },
      { ano: 2024, terminadas: 0, releituras: 0 },
      { ano: 2025, terminadas: 2, releituras: 0 },
    ],
    sem: 4,
  },
  {
    linhas: [
      { ano: 2024, terminadas: 9, releituras: 0 },
      { ano: 2025, terminadas: 2, releituras: 0 },
    ],
    sem: 1,
  },
  {
    linhas: [
      { ano: 2022, terminadas: 5, releituras: 0 },
      { ano: 2023, terminadas: 0, releituras: 0 },
      { ano: 2024, terminadas: 2, releituras: 0 },
    ],
    sem: 0,
  },
  { linhas: [{ ano: 2025, terminadas: 2, releituras: 0 }], sem: 0 },
  { linhas: [], sem: 0 },
].map((c) => ({ ...c, frase: fraseDoAno(c.linhas, c.sem), melhor: melhorDe(c.linhas) }));

// ---------- o mapa de calor ----------
const leiturasDoMapa = [
  { delta: 3, created_at: "2026-10-01T12:00:00Z" },
  { delta: 2, created_at: "2026-10-01T02:30:00Z" }, // 30/09 em São Paulo
  { delta: -1, created_at: "2026-09-29T12:00:00Z" },
  { delta: 0, created_at: "2026-09-28T12:00:00Z" },
  { delta: 10, created_at: "2026-09-20T12:00:00Z" },
  { delta: 1, created_at: "2026-09-19T12:00:00Z" },
  { delta: 5, created_at: "2026-09-18T12:00:00Z" },
  { delta: 7, created_at: "2026-09-17T12:00:00Z" },
  { delta: 4, created_at: "2026-06-01T12:00:00Z" },
  { delta: 50, created_at: "2025-01-01T12:00:00Z" }, // fora da janela
];
const mapas = [
  { leituras: leiturasDoMapa, dias: 182, hoje: "2026-10-01" },
  { leituras: leiturasDoMapa, dias: 14, hoje: "2026-10-01" },
  { leituras: [], dias: 7, hoje: "2026-03-01" },
  { leituras: [{ delta: 2, created_at: "2026-03-01T12:00:00Z" }], dias: 3, hoje: "2026-03-01" },
  { leituras: null, dias: 2, hoje: "2026-03-01" },
].map((c) => ({ ...c, mapa: mapaDeCalor(c.leituras, c.dias, c.hoje) }));

// ---------- as oito semanas ----------
// O `leiturasPorSemana` pede ao banco as leituras desde o começo da
// primeira semana. Aqui o banco é a lista do vetor, filtrada do mesmo jeito.
let banco = [];
globalThis.fetch = async (url) => {
  const desde = String(new URL(String(url)).searchParams.get("created_at") ?? "").replace(
    /^gte\./,
    ""
  );
  const data = banco
    .filter((l) => new DataReal(l.created_at) >= new DataReal(desde))
    .map(({ delta, created_at }) => ({ delta, created_at }));
  return new Response(JSON.stringify(data), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
};
const leiturasDaSemana = [
  { delta: 3, created_at: "2026-09-30T12:00:00Z" },
  { delta: -1, created_at: "2026-09-29T02:30:00Z" },
  { delta: 2.25, created_at: "2026-09-28T03:30:00Z" }, // segunda 00:30 em SP
  { delta: 4, created_at: "2026-09-28T02:30:00Z" }, // domingo 23:30 em SP
  { delta: 6, created_at: "2026-08-10T12:00:00Z" },
  { delta: 9, created_at: "2026-08-09T12:00:00Z" }, // antes da janela
  { delta: -5, created_at: "2026-09-15T12:00:00Z" },
  { delta: 1, created_at: "2026-09-16T12:00:00Z" },
];
const semanas = [];
for (const [quando, leituras] of [
  ["2026-10-01T15:00:00-03:00", leiturasDaSemana],
  ["2026-09-28T00:10:00-03:00", leiturasDaSemana],
  ["2026-10-04T23:59:00-03:00", leiturasDaSemana],
  ["2026-03-02T09:00:00-03:00", []],
]) {
  agora = Date.parse(quando);
  banco = leituras;
  const r = await leiturasPorSemana();
  semanas.push({
    agora: quando,
    leituras,
    inicios: r.inicios.map((t) => new DataReal(t).toISOString()),
    valores: r.valores,
  });
}
const iniciosDeSemana = [
  "2026-09-28T02:00:00Z",
  "2026-09-28T03:00:00Z",
  "2026-10-01T15:00:00Z",
  "2026-10-04T23:00:00-03:00",
  "2026-01-01T12:00:00Z",
].map((q) => ({ quando: q, inicio: inicioSemana(q).toISOString() }));

const saida = {
  gerado_de: [
    "app-react/src/lib/estatisticas.js",
    "app-react/src/lib/tempo.js",
    "app-react/src/lib/anos.js",
    "app-react/src/lib/streak.js",
    "app-react/src/services/statsService.js",
  ],
  fuso: process.env.TZ,
  minimos: { notas: MINIMO_NOTAS, duracoes: MINIMO_DURACOES, anos: MINIMO_ANOS },
  notas: { conjuntos, faltas, semGeneros },
  tempo: {
    obras: obrasDoTempo,
    porObra,
    estantes,
    medianas,
    ritmos,
    frases: frasesDeTempo,
    faltas: faltasDeMediana,
  },
  anos: { obras: obrasDosAnos, terminadas, tabelas, frases: frasesDoAno },
  mapas,
  semanas: { porAgora: semanas, inicios: iniciosDeSemana },
};

writeFileSync(
  new URL("./estatisticas.json", import.meta.url),
  JSON.stringify(saida, null, 2) + "\n"
);
console.log(
  `estatisticas.json: ${conjuntos.length} conjuntos de notas, ${estantes.length} estantes, ${tabelas.length} tabelas de anos, ${semanas.length} semanas`
);
