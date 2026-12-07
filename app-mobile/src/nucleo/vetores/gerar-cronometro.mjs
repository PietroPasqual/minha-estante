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
//   cd app-react
//   npx esbuild src/lib/sessaoLeitura.js --bundle --format=esm --platform=node \
//     --outdir=/tmp/claude-0/web
//   npx esbuild src/store/sessaoLeituraSlice.js --bundle --format=esm --platform=node \
//     --outfile=/tmp/claude-0/web/sessaoLeituraSlice.js
//   node ../app-mobile/src/nucleo/vetores/gerar-cronometro.mjs

import { writeFileSync } from "node:fs";

import {
  MAXIMO_MINUTOS_TIMER,
  SESSAO_ANTIGA_MS,
  SESSAO_DESCARTAVEL_MS,
  acrescentarAoTimer,
  cancelarTimer,
  criarSessaoLeitura,
  criarTimer,
  formatarDuracao,
  pausarTimer,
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
].map(([nome, valor, agora]) => ({
  nome,
  valor: valor ?? null,
  agora,
  resultado: validarSessaoLeitura(valor, agora),
}));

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
  constantes: { MAXIMO_MINUTOS_TIMER, SESSAO_ANTIGA_MS, SESSAO_DESCARTAVEL_MS },
  formatacao,
  criacoes,
  linhas,
  validacoes,
  idades,
  maquinas,
};
writeFileSync(new URL("./cronometro.json", import.meta.url), JSON.stringify(saida, null, 2) + "\n");
console.log(
  `cronometro.json: ${linhas.length} linhas do tempo, ${validacoes.length} validações, ${maquinas.length} roteiros`
);
