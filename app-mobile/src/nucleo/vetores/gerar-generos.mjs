// ---------- O gerador da tabela de gêneros ----------
// Ver docs/decisoes/0007. Aqui o que é gerado não são casos de teste: é a
// TABELA. `lib/generos.js` tem uma lista fechada de gêneros com o nome em
// português, e transcrevê-la à mão seria copiar oitenta linhas e errar uma.
//
// O app importa este JSON e faz só a busca; a lista é da web.
//
//   cd app-react
//   npx esbuild src/lib/generos.js --bundle --format=esm --platform=node \
//     --outdir=/tmp/claude-0/web
//   node ../app-mobile/src/nucleo/vetores/gerar-generos.mjs

import { readFileSync, writeFileSync } from "node:fs";

import { aOferecer, chaveDeGenero, nomeDeGenero } from "/tmp/claude-0/web/generos.js";

// A web monta o canônico a partir de um MAPA que não é exportado.
// Perguntar só pelas formas que EU lembrasse daria uma tabela do tamanho
// da minha memória — a primeira versão deste gerador fazia isso e deixava
// de fora tudo que eu não tivesse escrito. Aqui as chaves saem do próprio
// arquivo, e o valor de cada uma vem pela porta da frente, do
// `nomeDeGenero`. Assim a tabela é completa E continua sendo da web.
const FONTE = readFileSync(
  new URL("../../../../app-react/src/lib/generos.js", import.meta.url),
  "utf8"
);

const bloco = FONTE.slice(
  FONTE.indexOf("const MAPA = {"),
  FONTE.indexOf("\n};", FONTE.indexOf("const MAPA = {"))
);
const FORMAS = [];
for (const linha of bloco.split("\n")) {
  const m = /^\s*(?:"([^"]+)"|([a-z0-9_$-]+))\s*:\s*"([^"]+)"/.exec(linha);
  if (m) FORMAS.push(m[1] ?? m[2], m[3]);
}
if (FORMAS.length < 40)
  throw new Error(`só ${FORMAS.length} formas lidas do MAPA — o formato mudou`);

const tabela = {};
for (const forma of FORMAS) {
  const nome = nomeDeGenero(forma);
  if (nome) tabela[chaveDeGenero(forma)] = nome;
  // o canônico também tem de se resolver em si mesmo
  if (nome) tabela[chaveDeGenero(nome)] = nome;
}

const naoReconhecidas = FORMAS.filter((f) => !nomeDeGenero(f));

const saida = {
  gerado_de: "app-react/src/lib/generos.js",
  gerado_em: new Date().toISOString().slice(0, 10),
  // Toda forma lida do MAPA que o `nomeDeGenero` NÃO reconhece fica
  // registrada. A lista tem de vir vazia: se não vier, o arquivo mudou de
  // formato e o gerador está lendo errado.
  nao_reconhecidas: naoReconhecidas,
  canonico: Object.fromEntries(Object.entries(tabela).sort(([a], [b]) => (a < b ? -1 : 1))),
  // Casos que o teste do app usa para conferir a normalização.
  chaves: ["Ação", "ação", "  AÇÃO  ", "acao", "AcAo", "", null].map((entrada) => ({
    entrada,
    saida: chaveDeGenero(entrada),
  })),
  // Formas que NÃO são gênero: rótulo pessoal não pode virar gênero.
  recusadas: ["reler depois", "_arquivada", "Accessible book", "Protected DAISY", "", null].map(
    (entrada) => ({ entrada, saida: nomeDeGenero(entrada) })
  ),
};

// ---------- os gêneros do catálogo oferecidos como tag (Passo 9h) ----------
// O que o formulário de editar mostra em "Do catálogo:", dado o que a fonte
// devolveu e as tags que a pessoa já tem.
saida.oferecer = [
  { generos: ["Action", "Drama", "Slice of Life"], tags: ["ação", "seinen"] },
  { generos: ["Action", "Ação", "action"], tags: [] },
  { generos: ["Fantasia", "Mistério"], tags: [" FANTASIA ", "misterio"] },
  { generos: ["Dark Fantasy", "Isekai"], tags: [] },
  { generos: ["", null, "Romance"], tags: [null, ""] },
  { generos: [], tags: ["x"] },
  { generos: null, tags: null },
].map((c) => ({ ...c, oferecidos: aOferecer(c.generos, c.tags) }));

writeFileSync(new URL("./generos.json", import.meta.url), JSON.stringify(saida, null, 2) + "\n");
console.log(
  `generos.json: ${Object.keys(saida.canonico).length} formas, ${naoReconhecidas.length} não reconhecidas`
);
