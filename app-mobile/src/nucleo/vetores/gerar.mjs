// ---------- O gerador dos vetores da fila ----------
// Ver docs/decisoes/0007. Ele IMPORTA as funções puras do `fila.js` da web
// e registra o que elas devolvem — o vetor nasce verdadeiro, em vez de
// nascer com o erro de quem transcreveria.
//
// Rodar da raiz do repositório, com o app-react instalado:
//
//   cd app-react
//   npx esbuild src/lib/fila.js --bundle --format=esm --platform=node \
//     --outfile=/tmp/fila-empacotada.mjs
//   node ../app-mobile/src/nucleo/vetores/gerar.mjs
//
// O `esbuild` é necessário porque o `fila.js` importa sem extensão, o que
// o Vite resolve e o Node ESM não.
//
// Depois de gerar, rode as duas suítes: a da web confere que ela ainda faz
// o que o vetor diz, e a do app confere que o porte concorda.

import { writeFileSync } from "node:fs";
import { classeDoErro, ehDuplicata } from "/tmp/fila-empacotada.mjs";

// Os casos vêm dos códigos que o cabeçalho do fila.js nomeia, mais os
// formatos de erro que o Supabase devolve de verdade.
const casosDeClasse = [
  { nome: "nulo", erro: null },
  { nome: "rls por código", erro: { code: "42501", message: "permission denied" } },
  { nome: "rls por mensagem", erro: { message: "new row violates row-level security policy" } },
  {
    nome: "chave estrangeira",
    erro: { code: "23503", message: "violates foreign key constraint" },
  },
  { nome: "check", erro: { code: "23514", message: "violates check constraint" } },
  { nome: "tipo inválido", erro: { code: "22P02", message: "invalid input syntax" } },
  { nome: "not null", erro: { code: "23502", message: "null value in column" } },
  { nome: "coluna ausente", erro: { code: "42703", message: "column does not exist" } },
  { nome: "tabela ausente", erro: { code: "42P01", message: "relation does not exist" } },
  { nome: "PostgREST 204", erro: { code: "PGRST204", message: "Could not find the column" } },
  { nome: "PostgREST 202", erro: { code: "PGRST202", message: "Could not find the function" } },
  { nome: "timeout por código", erro: { code: "57014", message: "canceling statement" } },
  { nome: "timeout por mensagem", erro: { message: "request timed out" } },
  { nome: "rede: Failed to fetch", erro: { message: "Failed to fetch" } },
  { nome: "rede: NetworkError", erro: { message: "NetworkError when attempting to fetch" } },
  { nome: "rede: Load failed", erro: { message: "Load failed" } },
  { nome: "duplicata", erro: { code: "23505", message: "duplicate key value" } },
  { nome: "desconhecido", erro: { code: "99999", message: "algo novo" } },
  { nome: "string solta", erro: "deu ruim" },
];

const classes = casosDeClasse.map((c) => ({
  nome: c.nome,
  erro: c.erro,
  classe: classeDoErro(c.erro),
  duplicata: ehDuplicata(c.erro),
}));

// O backoff é interno ao fila.js. As constantes estão no cabeçalho dele e
// são reproduzidas aqui; o teste da WEB confere que a implementação real
// bate com estes números, para o vetor não virar ficção.
const BASE = 30_000,
  TETO = 30 * 60_000,
  MAX = 7;
const backoff = [];
for (let t = 1; t <= MAX + 1; t += 1) {
  backoff.push({
    tentativas: t,
    esperaMs: Math.min(BASE * 2 ** Math.max(0, t - 1), TETO),
    quarentenaPorTeto: t >= MAX,
  });
}

const saida = {
  gerado_de: "app-react/src/lib/fila.js",
  gerado_em: new Date().toISOString().slice(0, 10),
  constantes: { TENTATIVAS_MAX: MAX, ESPERA_BASE_MS: BASE, ESPERA_TETO_MS: TETO },
  permanentes: ["rls", "validacao", "fk"],
  classes,
  backoff,
};
writeFileSync(new URL("./fila.json", import.meta.url), JSON.stringify(saida, null, 2) + "\n");
console.log("classes:", classes.length, "| backoff:", backoff.length);
console.log("amostra:", JSON.stringify(classes.slice(1, 4).map((c) => [c.nome, c.classe])));
