// ---------- O gerador dos vetores da vitrine do Perfil ----------
// Ver docs/decisoes/0007 e 0060. O Perfil da web monta os blocos do acervo
// com `features/perfil/statsPerfil.js` (os números de cada grupo de
// tipos), `lib/lendoAgora.js` (qual obra está sendo lida agora, e onde a
// pessoa parou) e `lib/diario.js` (começos e términos, por mês). O app
// porta os três em `src/nucleo/statsPerfil.ts`, `lendoAgora.ts` e
// `diario.ts`, e as releituras de um grupo em `releitura.ts`; este vetor é
// o que prova que as regras são as mesmas.
//
// O TZ é parte do vetor: o mês de cada evento é o do relógio local.
//
//   cd app-react
//   npx esbuild src/lib/lendoAgora.js src/lib/diario.js src/lib/releitura.js \
//     --bundle --format=esm --platform=node --log-level=error --outdir=/tmp/claude-0/web-vitrine
//   npx esbuild src/features/perfil/statsPerfil.js --bundle --format=esm --platform=node \
//     --log-level=error --outfile=/tmp/claude-0/web-vitrine-stats.js
//   TZ=America/Sao_Paulo node ../app-mobile/src/nucleo/vetores/gerar-vitrine.mjs

import { writeFileSync } from "node:fs";

import { agruparStats } from "/tmp/claude-0/web-vitrine-stats.js";
import { obraEmLeitura, posicaoEmTexto } from "/tmp/claude-0/web-vitrine/lendoAgora.js";
import {
  diarioPorMes,
  eventosDoDiario,
  fraseDoEvento,
  nomeDoMes,
  resumoDoMes,
  tituloDoDiario,
} from "/tmp/claude-0/web-vitrine/diario.js";
import { maisRelidas, totaisDeReleitura } from "/tmp/claude-0/web-vitrine/releitura.js";

const TIPOS_ANIME = ["anime", "serie", "dorama", "filme"];
const TIPOS_MANGA = ["manga", "livro"];

// Uma estante com um pouco de tudo: os seis tipos e um sem tipo, os cinco
// status e um desconhecido, arquivadas, nota nula, zero e quebrada,
// releituras e términos (com lixo no meio), registro inválido, a Fila sem
// progresso (que não começou) e a com progresso, e um término às 23h de
// 31 de julho no Brasil (que é julho aqui e agosto em UTC).
const base = { tags: [], favorite: false, rating: null, releituras: [], finalizacoes: [] };
const obras = [
  {
    ...base,
    id: "m1",
    name: "Berserk",
    tipo: "manga",
    status: "lendo",
    chapter: 370,
    last_chapter: 375,
    created_at: "2026-07-09T12:00:00.000Z",
    updated_at: "2026-10-01T10:00:00.000Z",
    favorite: true,
    rating: 9,
  },
  {
    ...base,
    id: "m2",
    name: "Vagabond",
    tipo: "manga",
    status: "finalizado",
    chapter: 327,
    last_chapter: 327,
    created_at: "2026-06-02T12:00:00.000Z",
    updated_at: "2026-09-01T10:00:00.000Z",
    rating: 10,
    releituras: ["2026-08-10T12:00:00.000Z", "", null, "2026-09-05T12:00:00.000Z"],
    finalizacoes: ["2026-08-01T02:00:00.000Z", "2026-08-20T12:00:00.000Z", 7],
  },
  {
    ...base,
    id: "m3",
    name: "Akira",
    tipo: "manga",
    status: "comecar",
    chapter: 0,
    last_chapter: 120,
    created_at: "2026-09-01T12:00:00.000Z",
    updated_at: "2026-09-01T12:00:00.000Z",
  },
  {
    ...base,
    id: "m4",
    name: "Monster",
    tipo: "manga",
    status: "comecar",
    chapter: 3,
    last_chapter: 162,
    created_at: "2026-09-02T12:00:00.000Z",
    updated_at: "2026-09-02T12:00:00.000Z",
    rating: 0,
  },
  {
    ...base,
    id: "m5",
    name: "Dorohedoro",
    tipo: "manga",
    status: "dropado",
    chapter: 0,
    last_chapter: null,
    created_at: "2026-09-03T12:00:00.000Z",
    updated_at: "2026-09-03T12:00:00.000Z",
  },
  {
    ...base,
    id: "m6",
    name: "Blame!",
    tipo: "manga",
    status: "dropado",
    chapter: 11,
    first_chapter: 10,
    last_chapter: null,
    created_at: "2026-09-04T12:00:00.000Z",
    updated_at: "2026-09-04T12:00:00.000Z",
  },
  {
    ...base,
    id: "m7",
    name: "Pluto",
    tipo: "manga",
    status: "em_pausa",
    chapter: 20,
    last_chapter: 65,
    created_at: "data-ruim",
    updated_at: "2026-08-15T12:00:00.000Z",
    rating: 7.5,
    tags: ["seinen", "_arquivada"],
    favorite: true,
  },
  {
    ...base,
    id: "l1",
    name: "Duna",
    tipo: "livro",
    status: "lendo",
    chapter: 130,
    last_chapter: 600,
    created_at: "2026-09-20T12:00:00.000Z",
    updated_at: "2026-09-30T12:00:00.000Z",
    rating: 8,
  },
  {
    ...base,
    id: "x1",
    name: "Sem Tipo",
    tipo: null,
    status: "estranho",
    chapter: 4,
    last_chapter: null,
    created_at: "2026-09-21T12:00:00.000Z",
    updated_at: "2026-09-21T12:00:00.000Z",
  },
  {
    ...base,
    id: "a1",
    name: "Frieren",
    tipo: "anime",
    status: "finalizado",
    chapter: 28,
    last_chapter: 28,
    created_at: "2026-07-10T12:00:00.000Z",
    updated_at: "2026-07-30T12:00:00.000Z",
    favorite: true,
    rating: 10,
    finalizacoes: ["2026-07-30T12:00:00.000Z"],
  },
  {
    ...base,
    id: "a2",
    name: "Bleach",
    tipo: "anime",
    status: "lendo",
    chapter: 6,
    last_chapter: 13,
    created_at: "2026-07-11T12:00:00.000Z",
    updated_at: "2026-10-02T12:00:00.000Z",
    rating: 8,
  },
  {
    ...base,
    id: "s1",
    name: "Gavião Arqueiro",
    tipo: "serie",
    status: "lendo",
    chapter: 3,
    last_chapter: 6,
    temporada: 2,
    created_at: "2026-07-15T12:00:00.000Z",
    updated_at: "2026-09-29T12:00:00.000Z",
  },
  {
    ...base,
    id: "s2",
    name: "Lanternas",
    tipo: "serie",
    status: "em_pausa",
    chapter: 3,
    last_chapter: null,
    temporada: null,
    created_at: "2026-07-17T12:00:00.000Z",
    updated_at: "2026-08-17T12:00:00.000Z",
    releituras: ["2026-08-17T12:00:00.000Z"],
  },
  {
    ...base,
    id: "d1",
    name: "Uncontrollably Fond",
    tipo: "dorama",
    status: "dropado",
    chapter: 5,
    last_chapter: 20,
    temporada: 1,
    created_at: "2026-07-18T12:00:00.000Z",
    updated_at: "2026-07-25T12:00:00.000Z",
    tags: ["_arquivada"],
  },
  {
    ...base,
    id: "f1",
    name: "Gigantes de Aço",
    tipo: "filme",
    status: "finalizado",
    chapter: 127,
    last_chapter: 127,
    created_at: "2026-07-14T12:00:00.000Z",
    updated_at: "2026-07-14T14:00:00.000Z",
    rating: 6,
    finalizacoes: ["2026-07-14T14:00:00.000Z"],
  },
  {
    ...base,
    id: "f2",
    name: "Amélie",
    tipo: "filme",
    status: "finalizado",
    chapter: 122,
    last_chapter: 122,
    created_at: "2026-07-14T12:00:00.000Z",
    updated_at: "2026-07-14T14:00:00.000Z",
    finalizacoes: ["2026-07-14T14:00:00.000Z"],
  },
];

const leituras = [
  { obra_id: "m1", created_at: "2026-10-01T10:00:00.000Z" },
  { obra_id: "a2", created_at: "2026-10-02T09:00:00.000Z" },
  { obra_id: "d1", created_at: "2026-10-03T09:00:00.000Z" },
  { obra_id: "sumiu", created_at: "2026-10-04T09:00:00.000Z" },
  { obra_id: "l1", created_at: null },
];

const ids = (lista) => lista.map((x) => ({ id: x.obra.id, vezes: x.vezes }));
const numeros = (d) => ({ ...d, campeas: ids(d.campeas) });
const evento = (ev) => ({
  tipo: ev.tipo,
  obra: ev.obra.id,
  n: ev.n,
  quando: ev.quando,
  t: ev.t,
  exato: ev.exato,
  frase: fraseDoEvento(ev),
});
const mes = (m) => ({
  mes: m.mes,
  label: m.label,
  eventos: m.eventos.map(evento),
  resumo: resumoDoMes(m.eventos),
});
const doTipo = (tipos) => obras.filter((o) => tipos.includes(o.tipo || "manga"));

const lendoAgora = [
  { caso: "a escolhida vence", escolhida: "s1", leituras },
  { caso: "a escolhida arquivada não vale", escolhida: "m7", leituras },
  { caso: "a escolhida que não existe não vale", escolhida: "nada", leituras },
  { caso: "a leitura mais recente, sem arquivada nem obra sumida", escolhida: null, leituras },
  { caso: "sem leitura, a Lendo mexida por último", escolhida: null, leituras: [] },
  {
    caso: "leitura de obra sumida cai na regra de baixo",
    escolhida: null,
    leituras: [leituras[3]],
  },
].map((c) => {
  const o = obraEmLeitura(obras, c.leituras, c.escolhida);
  return { ...c, saida: o ? o.id : null };
});
const semLendo = obraEmLeitura(
  obras.filter((o) => o.status !== "lendo"),
  [],
  null
);

writeFileSync(
  new URL("./vitrine.json", import.meta.url),
  JSON.stringify(
    {
      gerado_em: new Date().toISOString().slice(0, 10),
      fuso: process.env.TZ,
      obras,
      leituras,
      grupos: {
        anime: numeros(agruparStats(obras, TIPOS_ANIME)),
        manga: numeros(agruparStats(obras, TIPOS_MANGA)),
        todos: numeros(agruparStats(obras, [...TIPOS_ANIME, ...TIPOS_MANGA])),
        vazio: numeros(agruparStats([], TIPOS_ANIME)),
      },
      releituras: {
        totais: totaisDeReleitura(obras),
        mais: ids(maisRelidas(obras, 2)),
        vazio: totaisDeReleitura(null),
      },
      lendo_agora: lendoAgora,
      sem_lendo: semLendo ? semLendo.id : null,
      posicoes: Object.fromEntries(obras.map((o) => [o.id, posicaoEmTexto(o)])),
      eventos: eventosDoDiario(obras).map(evento),
      meses: diarioPorMes(obras).map(mes),
      meses_limite_2: diarioPorMes(obras, 2).map((m) => m.mes),
      titulos: {
        todos: tituloDoDiario(eventosDoDiario(obras)),
        so_ler: tituloDoDiario(eventosDoDiario(doTipo(TIPOS_MANGA))),
        so_ver: tituloDoDiario(eventosDoDiario(doTipo(TIPOS_ANIME))),
        vazio: tituloDoDiario([]),
      },
      nomes_de_mes: ["2026-01", "2026-12", "2026-13", "lixo"].map((c) => ({
        chave: c,
        nome: nomeDoMes(c),
      })),
    },
    null,
    2
  ) + "\n"
);
console.log("vitrine.json gravado");
