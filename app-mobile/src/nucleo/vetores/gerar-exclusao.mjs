// ---------- O gerador dos vetores da exclusão de conta ----------
// Ver docs/decisoes/0007.
//
//   cd app-react
//   npx esbuild src/lib/exclusao.js --bundle --format=esm --platform=node \
//     --outdir=/tmp/claude-0/web
//   node ../app-mobile/src/nucleo/vetores/gerar-exclusao.mjs

import { writeFileSync } from "node:fs";

import {
  SO_O_SERVIDOR_CONSERTA,
  mensagemDoQueFaltou,
  nickConfere,
  repetirResolve,
} from "/tmp/claude-0/web/exclusao.js";

// Os passos que a função de exclusão pode deixar pendentes. Vêm do
// `plano.ts`; o que interessa ao app é quais deles repetir resolve.
const faltas = [
  [],
  ["storage"],
  ["capas_anuladas"],
  ["storage", "capas_anuladas"],
  ["denuncias_anonimizadas"],
  ["storage", "denuncias_anonimizadas"],
];

// ---------- o conjunto entra no vetor ----------
// Em 15/09/2026 ele ficou VAZIO, porque o SQL foi rodado e
// `denuncias_anonimizadas` deixou de ser falha permanente. O porte tem de
// concordar com isso — e, mais importante, tem de concordar com o próximo
// dia em que alguém puser algo de volta lá.
const insolucionaveis = [...SO_O_SERVIDOR_CONSERTA].sort();

// Para o vetor exercitar o ramo do suporte mesmo com o conjunto vazio, o
// gerador põe um passo lá dentro, mede, e tira. É o mesmo mecanismo do teste
// da web, e sem ele o vetor só cobriria metade da função.
SO_O_SERVIDOR_CONSERTA.add("passo_de_teste");
const comInsoluvel = [
  {
    faltou: ["passo_de_teste"],
    repetir: repetirResolve(["passo_de_teste"]),
    mensagem: mensagemDoQueFaltou(["passo_de_teste"]),
  },
  {
    faltou: ["storage", "passo_de_teste"],
    repetir: repetirResolve(["storage", "passo_de_teste"]),
    mensagem: mensagemDoQueFaltou(["storage", "passo_de_teste"]),
  },
];
SO_O_SERVIDOR_CONSERTA.delete("passo_de_teste");

const saida = {
  gerado_de: "app-react/src/lib/exclusao.js",
  gerado_em: new Date().toISOString().slice(0, 10),
  insolucionaveis,
  comInsoluvel,

  repetirResolve: faltas.map((faltou) => ({ faltou, saida: repetirResolve(faltou) })),

  mensagemDoQueFaltou: faltas
    .filter((f) => f.length > 0)
    .map((faltou) => ({ faltou, saida: mensagemDoQueFaltou(faltou) })),

  // A confirmação por digitação: a web usa @nick, o app usa e-mail — não há
  // @nick numa conta criada pelo app. A REGRA de comparação é a mesma, e o
  // vetor a fixa.
  confirmacao: [
    ["fulano", "fulano", true],
    ["  fulano  ", "fulano", true],
    ["@fulano", "fulano", true],
    ["FULANO", "fulano", true],
    ["ful ano", "fulano", false],
    ["fulan", "fulano", false],
    ["fulanoo", "fulano", false],
    ["", "fulano", false],
    ["fulano", "", false],
  ].map(([digitado, alvo, esperado]) => ({
    digitado,
    alvo,
    saida: nickConfere(digitado, alvo),
    confere_com_o_esperado: nickConfere(digitado, alvo) === esperado,
  })),
};

const divergentes = saida.confirmacao.filter((c) => !c.confere_com_o_esperado);
if (divergentes.length > 0) {
  throw new Error(`a regra da web não fez o que eu esperava em: ${JSON.stringify(divergentes)}`);
}

writeFileSync(new URL("./exclusao.json", import.meta.url), JSON.stringify(saida, null, 2) + "\n");
console.log(`exclusao.json: ${faltas.length} faltas, ${saida.confirmacao.length} confirmações`);
