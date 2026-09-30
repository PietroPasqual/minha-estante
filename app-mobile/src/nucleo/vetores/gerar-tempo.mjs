// ---------- O gerador dos vetores de data, meta e sequência ----------
// Mesmo mecanismo do gerar.mjs e do ADR 0007: importa as funções puras da
// web e registra o que ELAS devolvem. Data é o assunto em que transcrever
// mais erra — a web já registra três defeitos de fuso que custaram dia
// errado no mapa, sequência quebrada e meta zerando às 21h.
//
// Rodar da raiz do repositório, com o app-react instalado:
//
//   cd app-react
//   npx esbuild src/lib/datas.js src/lib/streak.js src/lib/meta.js \
//     --bundle --format=esm --platform=node --outdir=/tmp/claude-0/web
//   TZ=America/Sao_Paulo node ../app-mobile/src/nucleo/vetores/gerar-tempo.mjs
//
// O TZ é parte do vetor: todas estas funções respondem no relógio LOCAL, e
// um vetor gerado em UTC não provaria nada. Ele fica gravado no arquivo, e
// o teste do app exige o mesmo fuso.

import { writeFileSync } from "node:fs";

import { diaLocal, segundaDaSemana, somarDias } from "/tmp/claude-0/web/datas.js";
import { HORA_DA_VIRADA, diasParaVirar, semanaAtual } from "/tmp/claude-0/web/meta.js";
import {
  calcularStreak,
  diasComLeitura,
  melhorStreak,
  porMesDeLeitura,
} from "/tmp/claude-0/web/streak.js";

const iso = (s) => new Date(s).toISOString();

const momentos = [
  "2026-03-09T12:00:00",
  "2026-03-09T00:30:00",
  "2026-03-09T01:00:00",
  "2026-03-08T23:59:00",
  "2026-03-15T20:00:00",
  "2026-12-31T22:00:00",
  "2026-01-01T00:10:00",
  "2026-02-28T23:30:00",
  "2024-02-29T10:00:00",
];

const dias = ["2026-03-09", "2026-01-01", "2026-12-31", "2026-02-28", "2024-02-28", "2026-10-31"];

const leituras = [
  { delta: 3, created_at: iso("2026-03-09T21:00:00") },
  { delta: 1, created_at: iso("2026-03-08T20:00:00") },
  { delta: 5, created_at: iso("2026-03-07T09:00:00") },
  { delta: 0, created_at: iso("2026-03-06T09:00:00") },
  { delta: -2, created_at: iso("2026-03-06T10:00:00") },
  { delta: 2, created_at: iso("2026-03-04T23:30:00") },
  { delta: 7, created_at: iso("2026-02-20T08:00:00") },
  { delta: 4, created_at: iso("2026-01-15T08:00:00") },
];

const saida = {
  fuso: process.env.TZ ?? null,
  horaDaVirada: HORA_DA_VIRADA,

  diaLocal: momentos.map((m) => ({ entrada: m, saida: diaLocal(new Date(m)) })),

  somarDias: dias.flatMap((d) =>
    [-400, -31, -1, 0, 1, 31, 400].map((n) => ({ dia: d, n, saida: somarDias(d, n) }))
  ),

  segundaDaSemana: momentos.map((m) => ({ entrada: m, saida: segundaDaSemana(new Date(m)) })),

  semanaAtual: momentos.map((m) => ({ entrada: m, saida: semanaAtual(new Date(m)) })),

  diasParaVirar: momentos.map((m) => ({ entrada: m, saida: diasParaVirar(new Date(m)) })),

  diasComLeitura: [...diasComLeitura(leituras)].sort(),

  calcularStreak: ["2026-03-09", "2026-03-10", "2026-03-11", "2026-03-05"].map((hoje) => ({
    hoje,
    saida: calcularStreak(leituras, hoje),
  })),

  melhorStreak: melhorStreak(leituras),

  porMesDeLeitura: porMesDeLeitura(leituras, 4, "2026-03-09"),

  leituras,
};

writeFileSync(new URL("./tempo.json", import.meta.url), JSON.stringify(saida, null, 2) + "\n");
console.log(`tempo.json gerado no fuso ${saida.fuso}`);
