// ---------- O gerador dos vetores de "exportar todos os meus dados" ----------
// Ver docs/decisoes/0007 e 0044. `lib/exportacao.js` é o MANIFESTO da web:
// de que tabela sai cada parte do arquivo e como cada uma é filtrada pela
// pessoa, mais a montagem do arquivo (o aviso de que não é restaurável, o
// `completo`, o `incompleto`, a contagem e as referências ao que ela
// enviou ao Storage). O app porta em `src/nucleo/exportacao.ts`: o arquivo
// que sai do celular é o mesmo que sai do navegador.
//
//   cd app-react
//   npx esbuild src/lib/exportacao.js --bundle --format=esm --platform=node \
//     --outdir=/tmp/claude-0/web-exportacao
//   node ../app-mobile/src/nucleo/vetores/gerar-exportacao.mjs

import { writeFileSync } from "node:fs";

import {
  FONTES,
  VERSAO_COMPLETA,
  arquivosEnviados,
  montarCompleto,
  nomeDoArquivo,
} from "/tmp/claude-0/web-exportacao/exportacao.js";

const STORAGE = "https://exemplo.supabase.co/storage/v1/object/public";

const enviados = [
  {},
  { perfil: null, obras: null, comentarios: null },
  {
    perfil: [{ avatar_url: `${STORAGE}/avatars/a.png` }],
    obras: [
      { cover_url: `${STORAGE}/capas/1.jpg` },
      { cover_url: "https://s4.anilist.co/capa.jpg" },
      { cover_url: null },
      { cover_url: `${STORAGE}/capas/1.jpg` },
      null,
      { cover_url: 42 },
    ],
    comentarios: [{ imagem_url: `${STORAGE}/capas/c.webp` }, {}],
  },
  { obras: [{ cover_url: `${STORAGE}/capas/so.jpg` }], mensagens: [{ texto: "x" }] },
].map((dados) => ({ dados, urls: arquivosEnviados(dados) }));

const QUANDO = new Date("2026-10-03T23:30:00.000Z");
const montagens = [
  { dados: {}, erros: [] },
  {
    dados: {
      perfil: [{ user_id: "u", avatar_url: `${STORAGE}/avatars/a.png` }],
      obras: [{ id: "o1" }, { id: "o2" }],
      mensagens: [],
      grupos: "não é lista",
    },
    erros: [],
  },
  {
    dados: { obras: [{ id: "o1" }], mensagens: [] },
    erros: [{ o_que: "mensagens", motivo: "o servidor recusou a gravação" }],
  },
].map((entrada) => ({ entrada, arquivo: montarCompleto({ ...entrada, quando: QUANDO }) }));

const nomes = [
  "2026-10-03T23:30:00.000Z",
  "2026-10-04T02:59:59.000Z",
  "2026-01-01T00:00:00.000Z",
].map((q) => ({ quando: q, nome: nomeDoArquivo(new Date(q)) }));

const saida = {
  gerado_de: "app-react/src/lib/exportacao.js",
  FONTES,
  VERSAO_COMPLETA,
  enviados,
  quando: QUANDO.toISOString(),
  montagens,
  nomes,
};

writeFileSync(new URL("./exportacao.json", import.meta.url), JSON.stringify(saida, null, 2) + "\n");
console.log(`exportacao.json: ${FONTES.length} fontes, ${montagens.length} montagens`);
