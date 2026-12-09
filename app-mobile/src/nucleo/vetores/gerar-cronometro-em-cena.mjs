// ---------- O gerador dos vetores do cronômetro em cena ----------
// Ver docs/decisoes/0007 e 0085. A sessão tem dois cronômetros
// independentes (o limite de leitura e o de pausa), mas a tela mostra UM
// cartão `[ Foco | Pausa ]`. Qual deles ocupa o cartão é a regra de
// `timerEmCena`, em `features/sessao/derivados.js` da web: no intervalo, a
// pausa que corre; fora dele, o foco que corre; depois, a pausa que corre;
// e, sem nenhum correndo, o que terminou por último. O app porta a regra em
// `src/nucleo/cronometroEmCena.ts`, e as duas telas trocam de cartão nos
// mesmos momentos.
//
//   cd app-react
//   npx esbuild src/features/sessao/derivados.js --bundle --format=esm --platform=node \
//     --outfile=/tmp/claude-0/web/derivados-da-sessao.js
//   node ../app-mobile/src/nucleo/vetores/gerar-cronometro-em-cena.mjs

import { writeFileSync } from "node:fs";

import { timerEmCena } from "/tmp/claude-0/web/derivados-da-sessao.js";

const MIN = 60_000;
const inativo = {
  estado: "inativo",
  duracaoMs: 0,
  startedAt: null,
  pausedAt: null,
  endsAt: null,
  restantePausadoMs: null,
};
const correndo = (fim) => ({
  estado: "em_andamento",
  duracaoMs: 25 * MIN,
  startedAt: fim - 25 * MIN,
  pausedAt: null,
  endsAt: fim,
  restantePausadoMs: null,
});
const parado = (fim) => ({
  estado: "pausado",
  duracaoMs: 25 * MIN,
  startedAt: fim - 25 * MIN,
  pausedAt: fim - 10 * MIN,
  endsAt: null,
  restantePausadoMs: 10 * MIN,
});
const terminado = (fim) => ({
  estado: "finalizado",
  duracaoMs: 25 * MIN,
  startedAt: fim - 25 * MIN,
  pausedAt: null,
  endsAt: fim,
  restantePausadoMs: null,
});
const cancelado = { ...inativo, estado: "cancelado" };

// [nome, estado da sessão, limiteLeitura (foco), cronometroPausa]
const casos = [
  ["nada ligado", "lendo", inativo, inativo],
  ["foco correndo", "lendo", correndo(30 * MIN), inativo],
  ["foco parado com a sessão pausada", "pausado", parado(30 * MIN), inativo],
  ["no intervalo, a pausa que corre vence o foco parado", "intervalo", parado(30 * MIN), correndo(40 * MIN)],
  ["no intervalo, a pausa parada também", "intervalo", parado(30 * MIN), parado(40 * MIN)],
  ["fora do intervalo, o foco que corre vence a pausa", "lendo", correndo(30 * MIN), correndo(40 * MIN)],
  ["pausa correndo sem intervalo", "lendo", inativo, correndo(40 * MIN)],
  ["no intervalo sem pausa, o foco parado", "intervalo", parado(30 * MIN), inativo],
  ["foco terminado", "lendo", terminado(30 * MIN), inativo],
  ["pausa terminada", "pausado", inativo, terminado(40 * MIN)],
  ["os dois terminados: a pausa acabou depois", "pausado", terminado(30 * MIN), terminado(40 * MIN)],
  ["os dois terminados: o foco acabou depois", "lendo", terminado(50 * MIN), terminado(40 * MIN)],
  ["os dois terminados na mesma hora: o foco", "lendo", terminado(30 * MIN), terminado(30 * MIN)],
  ["os dois terminados sem fim gravado: o foco", "lendo", { ...terminado(0), endsAt: null }, { ...terminado(0), endsAt: null }],
  ["terminado e outro correndo: o que corre", "intervalo", terminado(30 * MIN), correndo(40 * MIN)],
  ["cancelado não entra em cena", "lendo", cancelado, cancelado],
  ["cancelado e terminado: o terminado", "lendo", cancelado, terminado(40 * MIN)],
].map(([nome, estado, limiteLeitura, cronometroPausa]) => {
  const cena = timerEmCena({ estado, limiteLeitura, cronometroPausa });
  return {
    nome,
    sessao: { estado, limiteLeitura, cronometroPausa },
    cena: cena ? { modo: cena.modo, terminou: Boolean(cena.terminou) } : null,
  };
});

const saida = {
  gerado_em: new Date().toISOString().slice(0, 10),
  fonte: "app-react/src/features/sessao/derivados.js (timerEmCena)",
  casos,
};

writeFileSync(
  new URL("./cronometro-em-cena.json", import.meta.url),
  JSON.stringify(saida, null, 2) + "\n"
);
console.log(`cronometro-em-cena.json: ${casos.length} casos`);
