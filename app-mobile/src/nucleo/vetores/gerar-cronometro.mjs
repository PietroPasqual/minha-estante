// ---------- O gerador dos vetores da sessão de leitura ----------
// Ver docs/decisoes/0007. Duas fontes da web, e as duas rodam de verdade:
//
// `lib/sessaoLeitura.js` dá as funções puras de tempo (criar, pausar,
// retomar, acrescentar, reconciliar), a validação do que volta do
// armazenamento e a formatação.
//
// `store/sessaoLeituraSlice.js` dá a máquina de estados da sessão (pausar a
// sessão, intervalo, voltar a ler, trocar de obra, o fim de cada
// cronômetro). Ela mora dentro do slice do Zustand e não é exportada como
// função pura — então o gerador DIRIGE o slice real, com um relógio de
// mentira, e grava o estado depois de cada ação. O porte do app tem de
// produzir o mesmo estado, passo a passo (cronometro.test.ts).
//
// O relógio DA SESSÃO (`decorridoDaSessao`, que só corre lendo), a meta
// rápida e o capítulo de partida vieram depois, como campos opcionais: os
// casos antigos continuam aqui como eram, e as seções `decorridos`,
// `estados`, `ausencias`, `penduradas` e `metas` são as deles.
//
//   cd app-react
//   npx esbuild src/lib/sessaoLeitura.js --bundle --format=esm --platform=node \
//     --outdir=/tmp/claude-0/web
//   npx esbuild src/store/sessaoLeituraSlice.js --bundle --format=esm --platform=node \
//     --outfile=/tmp/claude-0/web/sessaoLeituraSlice.js
//   node ../app-mobile/src/nucleo/vetores/gerar-cronometro.mjs

import { writeFileSync } from "node:fs";

import {
  MAXIMO_META_SESSAO,
  MAXIMO_MINUTOS_TIMER,
  SESSAO_ANTIGA_MS,
  SESSAO_DESCARTAVEL_MS,
  acrescentarAoTimer,
  cancelarTimer,
  criarSessaoLeitura,
  criarTimer,
  decorridoDaSessao,
  descontarAusencia,
  formatarDuracao,
  metaSessaoValida,
  mudarEstadoDaSessao,
  pausarTimer,
  pendurarObra,
  persistirSessaoLeitura,
  reconciliarTimer,
  restanteDoTimer,
  restaurarSessaoLeitura,
  retomarTimer,
  validarSessaoLeitura,
} from "/tmp/claude-0/web/sessaoLeitura.js";
import { criarSessaoLeituraSlice } from "/tmp/claude-0/web/sessaoLeituraSlice.js";

const MIN = 60_000;
const H = 60 * MIN;

// ---------- as funções puras ----------
const formatacao = [
  0,
  999,
  1000,
  1001,
  59_999,
  60_000,
  61_000,
  3_599_000,
  3_600_000,
  3_661_000,
  43_200_000,
  -5,
  null,
  "abc",
].map((ms) => ({ ms, texto: formatarDuracao(ms) }));

const criacoes = [25, 0.5, 1, 720, 0, -5, 721, "15", "abc", null].map((minutos) => ({
  minutos,
  timer: criarTimer(minutos, 1_000),
}));

// Uma linha do tempo de um cronômetro: cada passo aplica uma função no
// instante `em`, e o resultado (e o restante naquele instante) é gravado.
const funcoes = {
  pausar: (t, em) => pausarTimer(t, em),
  retomar: (t, em) => retomarTimer(t, em),
  reconciliar: (t, em) => reconciliarTimer(t, em),
  cancelar: (t) => cancelarTimer(t),
  mais5: (t, em) => acrescentarAoTimer(t, 5, em),
  mais10: (t, em) => acrescentarAoTimer(t, 10, em),
};
const linhas = [
  {
    nome: "corre, pausa por horas e retoma do mesmo ponto",
    minutos: 5,
    inicio: 10_000,
    passos: [
      ["pausar", 70_000],
      ["reconciliar", 9_000_000],
      ["retomar", 9_000_000],
      ["reconciliar", 9_239_999],
      ["reconciliar", 9_240_000],
    ],
  },
  {
    nome: "vence em segundo plano e volta finalizado",
    minutos: 10,
    inicio: 1_000,
    passos: [
      ["reconciliar", 121_000],
      ["reconciliar", 601_000],
      ["mais5", 700_000],
    ],
  },
  {
    nome: "+5 em andamento, pausado e depois do fim",
    minutos: 15,
    inicio: 0,
    passos: [
      ["mais5", MIN],
      ["pausar", 2 * MIN],
      ["mais5", 3 * MIN],
      ["retomar", 4 * MIN],
      ["reconciliar", 60 * MIN],
      ["mais5", 61 * MIN],
    ],
  },
  {
    nome: "o teto de 12 h",
    minutos: 715,
    inicio: 0,
    passos: [
      ["mais5", 0],
      ["mais5", 0],
      ["mais10", 0],
    ],
  },
  {
    nome: "cancelar zera, e cancelado não retoma",
    minutos: 25,
    inicio: 0,
    passos: [
      ["cancelar", MIN],
      ["retomar", 2 * MIN],
      ["pausar", 2 * MIN],
      ["mais5", 3 * MIN],
    ],
  },
  {
    nome: "retomar com restante zero termina",
    minutos: 1,
    inicio: 0,
    passos: [
      ["pausar", MIN],
      ["retomar", 2 * MIN],
    ],
  },
].map((l) => {
  let timer = criarTimer(l.minutos, l.inicio);
  const rastro = l.passos.map(([f, em]) => {
    timer = funcoes[f](timer, em);
    return { f, em, timer, restante: restanteDoTimer(timer, em) };
  });
  return { ...l, rastro };
});

// ---------- o que volta do armazenamento ----------
const base = () => ({
  ...criarSessaoLeitura("obra-1", 1_000, "u1"),
  limiteLeitura: criarTimer(5, 1_000),
});
const validacoes = [
  ["íntegra", base(), 2_000],
  ["sem obra (só cronômetro)", { ...base(), obraId: null }, 2_000],
  ["versão errada", { ...base(), versao: 2 }, 2_000],
  ["obraId número", { ...base(), obraId: 7 }, 2_000],
  ["usuarioId objeto", { ...base(), usuarioId: {} }, 2_000],
  ["usuarioId ausente vale", { ...base(), usuarioId: undefined }, 2_000],
  ["estado desconhecido", { ...base(), estado: "dormindo" }, 2_000],
  ["criadaEm não numérico", { ...base(), criadaEm: "ontem" }, 2_000],
  ["vinda do futuro", base(), 500],
  ["com exatamente 7 dias", base(), 1_000 + SESSAO_DESCARTAVEL_MS],
  ["com 7 dias e 1 ms", base(), 1_000 + SESSAO_DESCARTAVEL_MS + 1],
  [
    "timer com estado inválido",
    { ...base(), limiteLeitura: { ...criarTimer(5, 1_000), estado: "x" } },
    2_000,
  ],
  [
    "timer com endsAt texto",
    { ...base(), limiteLeitura: { ...criarTimer(5, 1_000), endsAt: "não é data" } },
    2_000,
  ],
  [
    "timer acima de 12 h",
    { ...base(), limiteLeitura: { ...criarTimer(5, 1_000), duracaoMs: 13 * H } },
    2_000,
  ],
  [
    "em andamento sem endsAt",
    { ...base(), limiteLeitura: { ...criarTimer(5, 1_000), endsAt: null } },
    2_000,
  ],
  [
    "pausado com restante negativo",
    {
      ...base(),
      limiteLeitura: { ...pausarTimer(criarTimer(5, 1_000), 2_000), restantePausadoMs: -1 },
    },
    3_000,
  ],
  ["vencido enquanto fechado", base(), 1_000 + 6 * MIN],
  [
    "pausa corrompida não leva a leitura junto",
    { ...base(), cronometroPausa: { estado: "pausado", duracaoMs: 1 } },
    2_000,
  ],
  ["nulo", null, 2_000],
  // ---------- os campos opcionais ----------
  [
    "relógio, meta e partida válidos voltam como número",
    { ...base(), tempoPausadoMs: "500", metaSessao: "5", capituloInicial: 12 },
    2_000,
  ],
  ["meta nula é meta nenhuma, e fica", { ...base(), metaSessao: null }, 2_000],
  [
    "campos opcionais estragados saem sem levar a sessão",
    { ...base(), tempoPausadoMs: -1, metaSessao: 0, capituloInicial: null },
    2_000,
  ],
  [
    "meta acima do teto sai",
    { ...base(), metaSessao: MAXIMO_META_SESSAO + 1, tempoPausadoMs: "x" },
    2_000,
  ],
  ["sessão lendo não tem pausa aberta", { ...base(), pausadaSessaoEm: 1_500 }, 2_000],
  ["sessão lendo com pausa nula fica igual", { ...base(), pausadaSessaoEm: null }, 2_000],
  [
    "a pausa aberta não passa da última gravação",
    { ...base(), estado: "pausado", atualizadaEm: 1_800, pausadaSessaoEm: 9_000 },
    2_000,
  ],
  [
    "a pausa aberta não começa antes da sessão",
    { ...base(), estado: "intervalo", atualizadaEm: 1_800, pausadaSessaoEm: 10 },
    2_000,
  ],
  [
    "parada de antes do relógio para na última gravação",
    { ...base(), estado: "pausado", atualizadaEm: 1_800 },
    9_000,
  ],
  [
    "parada com pausa estragada também",
    { ...base(), estado: "pausado", atualizadaEm: 1_800, pausadaSessaoEm: "ontem" },
    9_000,
  ],
].map(([nome, valor, agora]) => ({
  nome,
  valor: valor ?? null,
  agora,
  resultado: validarSessaoLeitura(valor, agora),
}));

// ---------- o relógio da sessão ----------
const decorridos = [
  ["sem pausa", criarSessaoLeitura("o", 1_000, "u1"), 61_000],
  ["sessão de antes do relógio", { versao: 1, criadaEm: 0 }, 18 * MIN],
  ["com pausas já encerradas", { criadaEm: 0, tempoPausadoMs: 5 * MIN }, 30 * MIN],
  ["com pausa aberta", { criadaEm: 0, tempoPausadoMs: MIN, pausadaSessaoEm: 10 * MIN }, H],
  ["pausa aberta no futuro para no agora", { criadaEm: 0, pausadaSessaoEm: 9 * MIN }, MIN],
  ["pausa nula não congela", { criadaEm: 0, pausadaSessaoEm: null }, 3 * MIN],
  ["pausas maiores que a sessão", { criadaEm: 0, tempoPausadoMs: 9 * MIN }, MIN],
  ["pausa negativa não soma", { criadaEm: 0, tempoPausadoMs: -5 * MIN }, MIN],
  ["criada no futuro", { criadaEm: 5_000 }, 1_000],
  ["criadaEm estragado", { criadaEm: "ontem" }, 1_000],
  ["criadaEm nulo", { criadaEm: null }, 1_000],
  ["sem sessão", null, 1_000],
].map(([nome, sessao, agora]) => ({
  nome,
  sessao,
  agora,
  decorrido: decorridoDaSessao(sessao, agora),
}));

// Uma linha do tempo de estados: cada passo troca o estado no instante
// `em`, e grava a sessão e o relógio naquele instante.
const estados = (() => {
  let sessao = criarSessaoLeitura("o", 0, "u1");
  return [
    ["lendo", MIN],
    ["pausado", 10 * MIN],
    ["intervalo", 20 * MIN],
    ["pausado", 25 * MIN],
    ["lendo", 30 * MIN],
    ["intervalo", 40 * MIN],
    ["lendo", 50 * MIN],
  ].map(([estado, em]) => {
    sessao = mudarEstadoDaSessao(sessao, estado, em);
    return { estado, em, sessao, decorrido: decorridoDaSessao(sessao, em) };
  });
})();
const estadosSemPausa = [
  {
    nome: "voltar a ler sem o instante da pausa",
    sessao: { ...criarSessaoLeitura("o", 0, "u1"), estado: "pausado" },
    estado: "lendo",
    em: 5 * MIN,
  },
  {
    nome: "pausa aberta depois do agora não fica negativa",
    sessao: {
      ...criarSessaoLeitura("o", 0, "u1"),
      estado: "pausado",
      pausadaSessaoEm: 9 * MIN,
      tempoPausadoMs: MIN,
    },
    estado: "lendo",
    em: 5 * MIN,
  },
].map((c) => ({ ...c, resultado: mudarEstadoDaSessao(c.sessao, c.estado, c.em) }));

const ausencias = [
  [
    "lendo desde a última gravação",
    { ...criarSessaoLeitura("o", 0, "u1"), atualizadaEm: 20 * MIN },
    30 * H,
  ],
  [
    "lendo com pausas antigas",
    { ...criarSessaoLeitura("o", 0, "u1"), atualizadaEm: 20 * MIN, tempoPausadoMs: 5 * MIN },
    30 * H,
  ],
  [
    "parada já tem a ausência na pausa",
    mudarEstadoDaSessao(criarSessaoLeitura("o", 0, "u1"), "pausado", 5 * MIN),
    30 * H,
  ],
  [
    "gravação estragada não desconta",
    { ...criarSessaoLeitura("o", 0, "u1"), atualizadaEm: "x" },
    30 * H,
  ],
].map(([nome, sessao, agora]) => ({
  nome,
  sessao,
  agora,
  resultado: descontarAusencia(sessao, agora),
}));

const penduradas = [
  ["obra com capítulo", criarSessaoLeitura(null, 0, "u1"), { id: "a", chapter: 29 }],
  ["capítulo zero também é partida", criarSessaoLeitura(null, 0, "u1"), { id: "a", chapter: 0 }],
  ["capítulo quebrado", criarSessaoLeitura(null, 0, "u1"), { id: "a", chapter: 12.5 }],
  ["obra ainda sem capítulo parte do zero", criarSessaoLeitura(null, 0, "u1"), { id: "a" }],
  ["capítulo vazio também", criarSessaoLeitura(null, 0, "u1"), { id: "a", chapter: "" }],
  ["capítulo negativo não é partida", criarSessaoLeitura(null, 0, "u1"), { id: "a", chapter: -1 }],
  [
    "trocar para obra sem capítulo parte do zero",
    { ...criarSessaoLeitura("a", 0, "u1"), capituloInicial: 29 },
    { id: "b", chapter: null },
  ],
  [
    "capítulo que não é número apaga a partida da anterior",
    { ...criarSessaoLeitura("a", 0, "u1"), capituloInicial: 29 },
    { id: "b", chapter: "abc" },
  ],
  [
    "trocar troca a partida",
    { ...criarSessaoLeitura("a", 0, "u1"), capituloInicial: 29 },
    { id: "b", chapter: 4 },
  ],
].map(([nome, sessao, obra]) => ({ nome, sessao, obra, resultado: pendurarObra(sessao, obra) }));

const metas = [
  5,
  "10",
  1,
  MAXIMO_META_SESSAO,
  MAXIMO_META_SESSAO + 1,
  0,
  -3,
  2.5,
  "abc",
  "",
  null,
].map((valor) => ({ valor, meta: metaSessaoValida(valor) }));

// A idade: até 24 h volta direto; depois disso volta perguntando.
const idades = [0, SESSAO_ANTIGA_MS, SESSAO_ANTIGA_MS + 1, 3 * 24 * H].map((idade) => {
  persistirSessaoLeitura(criarSessaoLeitura("obra-1", 5_000, "u1"));
  const r = restaurarSessaoLeitura(5_000 + idade);
  return { idade, antiga: r.antiga, restaurada: r.sessao !== null };
});

// ---------- a máquina de estados, pelo slice real ----------
let relogio = 0;
Date.now = () => relogio;

function novoSlice() {
  let estado = {};
  const avisos = [];
  const set = (parcial) => {
    estado = { ...estado, ...(typeof parcial === "function" ? parcial(estado) : parcial) };
  };
  const get = () => ({ ...estado, user: { id: "u1" }, mostrarToast: (m) => avisos.push(m) });
  estado = criarSessaoLeituraSlice(set, get);
  return { get: () => estado, avisos };
}

const O1 = { id: "o1", name: "Berserk" };
const O2 = { id: "o2", name: "Vagabond" };
const O3 = { id: "o3", name: "Monster", chapter: 29 };
const O4 = { id: "o4", name: "Pluto", chapter: 4 };
const a = (em, acao, arg) => ({ em, acao, ...(arg === undefined ? {} : { arg }) });

const roteiros = [
  {
    nome: "sessão só de cronômetro: 25 min de leitura até o fim",
    passos: [
      a(0, "abrirFoco"),
      a(1_000, "iniciarLimiteLeitura", 25),
      a(11 * MIN, "reconciliarCronometrosSessao"),
      a(1_000 + 25 * MIN, "reconciliarCronometrosSessao"),
      a(26 * MIN, "reconciliarCronometrosSessao"),
    ],
  },
  {
    nome: "pausar a sessão para o limite, e retomar devolve o restante",
    passos: [
      a(0, "abrirFoco"),
      a(0, "iniciarLimiteLeitura", 15),
      a(5 * MIN, "alternarPausaSessao"),
      a(60 * MIN, "reconciliarCronometrosSessao"),
      a(60 * MIN, "alternarPausaSessao"),
      a(70 * MIN, "reconciliarCronometrosSessao"),
    ],
  },
  {
    nome: "o intervalo pausa a leitura, e quando ele termina a sessão fica pausada",
    passos: [
      a(0, "abrirFoco"),
      a(0, "iniciarLimiteLeitura", 25),
      a(10 * MIN, "iniciarCronometroPausa", 5),
      a(15 * MIN + 1, "reconciliarCronometrosSessao"),
      a(16 * MIN, "voltarParaLeitura"),
      a(31 * MIN, "reconciliarCronometrosSessao"),
    ],
  },
  {
    nome: "voltar a ler no meio da pausa cancela a pausa",
    passos: [
      a(0, "abrirFoco"),
      a(0, "iniciarLimiteLeitura", 25),
      a(10 * MIN, "iniciarCronometroPausa", 10),
      a(12 * MIN, "voltarParaLeitura"),
    ],
  },
  {
    nome: "cancelar a pausa deixa a sessão pausada",
    passos: [
      a(0, "abrirFoco"),
      a(0, "iniciarLimiteLeitura", 25),
      a(MIN, "iniciarCronometroPausa", 5),
      a(2 * MIN, "cancelarCronometroPausa"),
      a(3 * MIN, "alternarPausaSessao"),
    ],
  },
  {
    nome: "a pausa também pausa, retoma e ganha +5",
    passos: [
      a(0, "abrirFoco"),
      a(0, "iniciarCronometroPausa", 5),
      a(MIN, "pausarCronometroPausa"),
      a(10 * MIN, "acrescentarCronometroPausa", 5),
      a(11 * MIN, "retomarCronometroPausa"),
      a(20 * MIN, "reconciliarCronometrosSessao"),
    ],
  },
  {
    nome: "o limite pausa, retoma, ganha +5 e é cancelado direto",
    passos: [
      a(0, "abrirFoco"),
      a(0, "iniciarLimiteLeitura", 15),
      a(MIN, "pausarLimiteLeitura"),
      a(5 * MIN, "acrescentarLimiteLeitura", 5),
      a(6 * MIN, "retomarLimiteLeitura"),
      a(7 * MIN, "cancelarLimiteLeitura"),
    ],
  },
  {
    nome: "+5 depois do fim recomeça um limite de 5",
    passos: [
      a(0, "abrirFoco"),
      a(0, "iniciarLimiteLeitura", 1),
      a(2 * MIN, "reconciliarCronometrosSessao"),
      a(3 * MIN, "acrescentarLimiteLeitura", 5),
    ],
  },
  {
    nome: "valores que não iniciam nada",
    passos: [
      a(0, "abrirFoco"),
      a(0, "iniciarLimiteLeitura", 0),
      a(0, "iniciarLimiteLeitura", -5),
      a(0, "iniciarLimiteLeitura", "abc"),
      a(0, "iniciarLimiteLeitura", MAXIMO_MINUTOS_TIMER + 1),
      a(0, "iniciarCronometroPausa", 0),
      a(0, "iniciarLimiteLeitura", "20"),
    ],
  },
  {
    nome: "sem sessão, nenhuma ação inventa uma",
    passos: [
      a(0, "iniciarLimiteLeitura", 25),
      a(0, "alternarPausaSessao"),
      a(0, "voltarParaLeitura"),
      a(0, "definirObraDaSessao", O1),
      a(0, "reconciliarCronometrosSessao"),
    ],
  },
  {
    nome: "abrir pela obra: a mesma obra não pergunta, outra pergunta",
    passos: [
      a(0, "iniciarSessaoLeitura", O1),
      a(0, "iniciarLimiteLeitura", 25),
      a(MIN, "iniciarSessaoLeitura", O1),
      a(2 * MIN, "iniciarSessaoLeitura", O2),
      a(3 * MIN, "cancelarTrocaSessao"),
      a(4 * MIN, "iniciarSessaoLeitura", O2),
      a(5 * MIN, "confirmarTrocaSessao"),
    ],
  },
  {
    nome: "pendurar a obra numa sessão de cronômetro não reinicia o tempo",
    passos: [
      a(0, "abrirFoco"),
      a(0, "iniciarLimiteLeitura", 25),
      a(5 * MIN, "definirObraDaSessao", O1),
      a(6 * MIN, "abrirFoco"),
    ],
  },
  {
    nome: "pausar a sessão durante o intervalo não faz nada",
    passos: [a(0, "abrirFoco"), a(0, "iniciarCronometroPausa", 5), a(MIN, "alternarPausaSessao")],
  },
  {
    nome: "encerrar apaga a sessão",
    passos: [
      a(0, "abrirFoco"),
      a(0, "iniciarLimiteLeitura", 25),
      a(MIN, "encerrarSessaoLeitura"),
      a(2 * MIN, "reconciliarCronometrosSessao"),
    ],
  },
  {
    nome: "o relógio da sessão para na pausa e no intervalo",
    passos: [
      a(0, "abrirFoco"),
      a(10 * MIN, "alternarPausaSessao"),
      a(40 * MIN, "alternarPausaSessao"),
      a(45 * MIN, "iniciarCronometroPausa", 5),
      a(50 * MIN + 1, "reconciliarCronometrosSessao"),
      a(55 * MIN, "voltarParaLeitura"),
      a(60 * MIN, "iniciarCronometroPausa", 5),
      a(61 * MIN, "cancelarCronometroPausa"),
      a(70 * MIN, "iniciarLimiteLeitura", 25),
    ],
  },
  {
    nome: "a meta rápida entra, troca e sai",
    passos: [
      a(0, "definirMetaSessao", 5),
      a(0, "abrirFoco"),
      a(MIN, "definirMetaSessao", 5),
      a(2 * MIN, "definirMetaSessao", 0),
      a(3 * MIN, "definirMetaSessao", "abc"),
      a(4 * MIN, "definirMetaSessao", "10"),
      a(5 * MIN, "definirMetaSessao", null),
    ],
  },
  {
    nome: "a obra com capítulo guarda de onde partiu, e a troca também",
    passos: [
      a(0, "iniciarSessaoLeitura", O3),
      a(MIN, "iniciarSessaoLeitura", O3),
      a(2 * MIN, "iniciarSessaoLeitura", O4),
      a(3 * MIN, "confirmarTrocaSessao"),
      a(4 * MIN, "definirObraDaSessao", O1),
      a(5 * MIN, "definirObraDaSessao", O3),
    ],
  },
  {
    nome: "retomar a sessão de ontem não conta o dia que passou",
    passos: [
      a(0, "abrirFoco"),
      a(20 * MIN, "definirMetaSessao", 5),
      a(30 * H, "aceitarSessaoAntiga"),
      a(30 * H + MIN, "alternarPausaSessao"),
      a(31 * H, "aceitarSessaoAntiga"),
    ],
  },
  {
    nome: "os dois terminam no mesmo instante: a pausa é que conta",
    passos: [
      a(0, "abrirFoco"),
      a(0, "iniciarLimiteLeitura", 10),
      a(0, "iniciarCronometroPausa", 10),
      a(0, "retomarLimiteLeitura"),
      a(10 * MIN, "reconciliarCronometrosSessao"),
    ],
  },
];

const fotografar = (s, retorno, avisos) => ({
  retorno: retorno === undefined ? null : retorno,
  sessao: s.sessaoLeitura,
  troca: s.trocaSessaoPendente?.id ?? null,
  evento: s.eventoSessaoFinalizado,
  aviso: avisos.at(-1) ?? null,
});

const maquinas = roteiros.map((r) => {
  const { get, avisos } = novoSlice();
  const rastro = r.passos.map((p) => {
    relogio = p.em;
    avisos.length = 0;
    const acao = get()[p.acao];
    const retorno = p.acao === "reconciliarCronometrosSessao" ? acao(p.em) : acao(p.arg);
    return fotografar(get(), retorno, avisos);
  });
  return { ...r, rastro };
});

const saida = {
  gerado_de: "app-react/src/lib/sessaoLeitura.js + app-react/src/store/sessaoLeituraSlice.js",
  gerado_em: new Date().toISOString().slice(0, 10),
  constantes: { MAXIMO_MINUTOS_TIMER, SESSAO_ANTIGA_MS, SESSAO_DESCARTAVEL_MS, MAXIMO_META_SESSAO },
  formatacao,
  criacoes,
  linhas,
  validacoes,
  idades,
  maquinas,
  decorridos,
  estados,
  estadosSemPausa,
  ausencias,
  penduradas,
  metas,
};
writeFileSync(new URL("./cronometro.json", import.meta.url), JSON.stringify(saida, null, 2) + "\n");
console.log(
  `cronometro.json: ${linhas.length} linhas do tempo, ${validacoes.length} validações, ${maquinas.length} roteiros`
);
