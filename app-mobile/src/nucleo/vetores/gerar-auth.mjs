// ---------- O gerador dos vetores de entrada e senha ----------
// Ver docs/decisoes/0007.
//
//   cd app-react
//   npx esbuild src/lib/senha.js src/lib/erroAuth.js src/lib/moderacao.js \
//     --bundle --format=esm --platform=node --outdir=/tmp/claude-0/web
//   node ../app-mobile/src/nucleo/vetores/gerar-auth.mjs

import { readFileSync, writeFileSync } from "node:fs";

import { mensagemDeAuth } from "/tmp/claude-0/web/erroAuth.js";
import {
  censurar,
  encontrarEmIdentidade,
  encontrarPalavrao,
  recusaDeIdentidade,
} from "/tmp/claude-0/web/moderacao.js";
import { DICA_SENHA, MINIMO_SENHA, problemaNaSenha } from "/tmp/claude-0/web/senha.js";

// As raízes saem do próprio arquivo, e não da minha memória — foi o erro que
// o gerador de gêneros cometeu e que este evita desde o começo.
const FONTE = readFileSync(
  new URL("../../../../app-react/src/lib/moderacao.js", import.meta.url),
  "utf8"
);
const bloco = FONTE.slice(
  FONTE.indexOf("const RAIZES = ["),
  FONTE.indexOf("];", FONTE.indexOf("const RAIZES = ["))
);
const RAIZES = [...bloco.matchAll(/"([a-z]+)"/g)].map((m) => m[1]);
if (RAIZES.length < 20) throw new Error(`só ${RAIZES.length} raízes lidas — o formato mudou`);

const senhas = [
  "",
  "a",
  "abc",
  "abcde",
  "abcdef",
  "123456",
  "abc123",
  "senha1",
  "senhã1",
  "áéíóú1",
  "áéíóú",
  "ABCDEF1",
  "      ",
  "123456789",
  "sen ha1",
  null,
];

// Erros como o supabase-js os devolve de verdade.
const erros = [
  { nome: "nulo", erro: null },
  { nome: "texto solto", erro: "qualquer coisa" },
  { nome: "senha vazada pelos motivos", erro: { message: "x", reasons: ["pwned"] } },
  { nome: "senha curta pelos motivos", erro: { message: "x", reasons: ["length"] } },
  { nome: "pouca variedade pelos motivos", erro: { message: "x", reasons: ["characters"] } },
  {
    nome: "motivos vazios cai para a frase",
    erro: { message: "Invalid login credentials", reasons: [] },
  },
  { nome: "credenciais", erro: { message: "Invalid login credentials" } },
  { nome: "já cadastrado", erro: { message: "User already registered" } },
  { nome: "email não confirmado", erro: { message: "Email not confirmed" } },
  { nome: "email inválido", erro: { message: "Unable to validate email address" } },
  { nome: "limite de tentativas", erro: { message: "Rate limit exceeded" } },
  { nome: "sem rede", erro: { message: "Failed to fetch" } },
  {
    nome: "senha igual à atual",
    erro: { message: "New password should be different from the old password" },
  },
  { nome: "senha curta pela frase", erro: { message: "Password should be at least 6 characters" } },
  {
    nome: "vazada pela frase",
    erro: { message: "This password is known to be weak and easy to guess" },
  },
  {
    nome: "espera com segundos",
    erro: { message: "For security purposes, you can only request this after 47 seconds." },
  },
  {
    nome: "desconhecido volta como veio",
    erro: { message: "Algo bem específico que ninguém previu" },
  },
  { nome: "sem mensagem cai no padrão", erro: { message: "" } },
];

const identidades = [
  "Pietro",
  "Maria Silva",
  "leitor_42",
  "",
  "   ",
  "euodeiomerda",
  "computador",
  "enviado",
  "cuscuz",
  "assassino",
];

const saida = {
  gerado_de: "app-react/src/lib/{senha,erroAuth,moderacao}.js",
  gerado_em: new Date().toISOString().slice(0, 10),

  senha: {
    MINIMO_SENHA,
    DICA_SENHA,
    casos: senhas.map((entrada) => ({ entrada, saida: problemaNaSenha(entrada) })),
  },

  mensagemDeAuth: erros.map((c) => ({ ...c, saida: mensagemDeAuth(c.erro) })),

  mensagemComPadrao: [
    {
      nome: "nulo com padrão próprio",
      erro: null,
      padrao: "Meu padrão.",
      saida: mensagemDeAuth(null, "Meu padrão."),
    },
  ],

  moderacao: {
    // Quantas raízes existem — o teste exige o mesmo número, para o porte
    // não encolher a lista em silêncio.
    quantasRaizes: RAIZES.length,
    identidade: identidades.map((entrada) => ({
      entrada,
      encontrado: encontrarEmIdentidade(entrada),
      recusa: recusaDeIdentidade("O nome", entrada),
    })),
    // O filtro de TEXTO LIVRE (a resenha, Passo 9c): só com fronteira de
    // palavra, ao contrário do de identidade.
    palavrao: [
      "Uma obra linda, chorei no fim.",
      "que merda de final",
      "Que MÉRDA de final",
      "pörra, que capítulo",
      "o computador do deputado",
      "euodeiomerda",
      "cuscuz no café",
      "",
      null,
      "Desgraçado do vilão",
    ].map((entrada) => {
      const encontrado = encontrarPalavrao(entrada);
      return { entrada, encontrado, censurado: censurar(encontrado) };
    }),
    raizes: RAIZES,
  },
};

writeFileSync(new URL("./auth.json", import.meta.url), JSON.stringify(saida, null, 2) + "\n");
console.log(`auth.json: ${RAIZES.length} raízes, ${erros.length} erros, ${senhas.length} senhas`);
