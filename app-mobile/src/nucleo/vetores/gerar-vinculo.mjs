// ---------- O gerador dos vetores da descoberta ----------
// Ver docs/decisoes/0007 e 0031. A tela Descobrir faz, antes de desenhar
// qualquer botão, a pergunta "esta mídia já está na minha estante, e em
// qual obra?" — `lib/vinculoCatalogo.js` (por `midia_id`, ou por nome
// junto com o tipo). Ao escolher uma sugestão, o que vai para a Edge
// Function `catalogo-verificado` são os ids externos limpos do
// `paraMidia` de `lib/catalogo.js` (o `p_ids`; o título só decide se dá
// para vincular). A ficha da mídia usa o selo de `lib/comunidade.js`, a
// situação de `lib/publicacao.js`, o `resumo` de `lib/sinopse.js` e o
// `emPortugues` de `lib/generos.js`. O app porta tudo isso em
// `src/nucleo/vinculo.ts`.
//
//   cd app-react
//   npx esbuild src/lib/vinculoCatalogo.js src/lib/catalogo.js src/lib/comunidade.js \
//     src/lib/publicacao.js src/lib/sinopse.js src/lib/generos.js \
//     --bundle --format=esm --platform=node --outdir=/tmp/claude-0/web
//   node ../app-mobile/src/nucleo/vetores/gerar-vinculo.mjs

import { writeFileSync } from "node:fs";

import { paraMidia } from "/tmp/claude-0/web/catalogo.js";
import { seloDaComunidade } from "/tmp/claude-0/web/comunidade.js";
import { emPortugues } from "/tmp/claude-0/web/generos.js";
import { PUB } from "/tmp/claude-0/web/publicacao.js";
import { cortar, resumo } from "/tmp/claude-0/web/sinopse.js";
import { chaveDaMidia, indiceDaEstante } from "/tmp/claude-0/web/vinculoCatalogo.js";

// ---------- a estante, e as mídias que se perguntam sobre ela ----------
const estante = [
  { id: "a", name: "Vinland Saga", tipo: "manga", midia_id: null },
  { id: "b", name: "Vinland Saga", tipo: "anime", midia_id: "m-anime" },
  { id: "c", name: "Berserk", tipo: "manga", midia_id: "m-berserk" },
  // a cópia repetida: a primeira vence, nos dois mapas
  { id: "d", name: "Berserk", tipo: "manga", midia_id: "m-berserk" },
  { id: "e", name: "Solo Leveling!", tipo: null, midia_id: null },
  { id: "f", name: "", tipo: "manga", midia_id: null },
  { id: "g", name: "Kingdom", tipo: "desconhecido", midia_id: null },
  { id: "h", name: "Outro Título", tipo: "serie", midia_id: "m-dark" },
];

const perguntas = [
  { titulo: "Berserk", tipo: "manga", midia_id: "m-berserk" },
  { titulo: "Nome diferente", tipo: "manga", midia_id: "m-berserk" },
  { titulo: "Vinland Saga", tipo: "manga", midia_id: "m-x" },
  { titulo: "Vinland Saga", tipo: "anime", midia_id: null },
  { titulo: "VINLAND saga", tipo: "anime" },
  { titulo: "Vinland Saga", tipo: "serie" },
  { titulo: "solo leveling", tipo: "manga" },
  { titulo: "Solo Leveling", tipo: null },
  { titulo: "Kingdom", tipo: "manga" },
  { titulo: "Dark", tipo: "serie", midia_id: "m-dark" },
  { titulo: "", tipo: "manga" },
  { name: "Berserk", tipo: "manga" },
  { titulo: "Inexistente", tipo: "manga", midia_id: "m-nada" },
  null,
];

const indice = indiceDaEstante(estante);
const vinculos = perguntas.map((midia) => {
  const obra = indice.obraDe(midia);
  return { midia, obra: obra ? obra.id : null, chave: chaveDaMidia(midia) };
});

// ---------- o que sobe para vincular ----------
const sugestoes = [
  { titulo: "Berserk", ids: { anilist: 30002, mangadex: "801513ba", mal: "2" } },
  { titulo: "  Dark  ", ids: { tmdb: 70523, imdb: "tt5753856" } },
  { titulo: "Sem ids", ids: {} },
  { titulo: "", ids: { anilist: 1 } },
  { titulo: "Lixo", ids: { anilist: 0, mangadex: "  ", mal: {}, tmdb: " 0 ", outro: "9" } },
  { titulo: "Só MU", ids: { mangaupdates: " abc " } },
  { titulo: "Sem campo de ids" },
  null,
];
const vincular = sugestoes.map((sugestao) => {
  const p = paraMidia(sugestao, "manga");
  return { sugestao, ids: p ? p.p_ids : null };
});

// ---------- o selo da comunidade ----------
const notas = [
  { media: 7.4, n: 12 },
  { media: "8.0", n: "3" },
  { media: 10, n: 1 },
  { media: 0, n: 5 },
  { media: "x", n: 5 },
  { media: 7, n: 0 },
  null,
].map((nota) => ({ nota, selo: seloDaComunidade(nota) }));

// ---------- a sinopse curta ----------
const longa =
  "Guts, um mercenário solitário, carrega uma espada enorme. <br>Ele foi marcado por um sacrifício e caça demônios desde então.";
const sinopses = [
  { texto: longa, max: 60 },
  { texto: longa, max: 6 },
  { texto: "Curta.", max: 160 },
  { texto: "", max: 160 },
  { texto: null, max: 160 },
  { texto: "Palavraenormesemespaconenhumquepassadolimite", max: 10 },
  { texto: "Termina exatamente aqui", max: 23 },
  { texto: "Corta, logo depois da vírgula, e mais", max: 6 },
  // o corte cai bem no fim de uma palavra, e o espaço anterior está longe
  // do começo: a palavra inteira fica
  { texto: "Um dois tres quatro", max: 12 },
].map((c) => ({ ...c, resumo: resumo(c.texto, c.max), cortar: cortar(c.texto, c.max) }));

// ---------- os gêneros, como o catálogo de produção os guarda ----------
// A lista de nomes distintos de `midias.generos` em 01/10 (31), mais
// casos de borda.
const generosDoCatalogo = [
  "Action",
  "Drama",
  "Fantasy",
  "Adventure",
  "Comedy",
  "Supernatural",
  "Romance",
  "Slice of Life",
  "Psychological",
  "Sci-Fi",
  "Mystery",
  "Thriller",
  "Horror",
  "Tragedy",
  "Philosophical",
  "Sports",
  "Isekai",
  "Music",
  "Action & Adventure",
  "Sci-Fi & Fantasy",
  "Crime",
  "Historical",
  "Ecchi",
  "Superhero",
  "Animação",
  "Comédia",
  "Boys' Love",
  "Mecha",
  "Ficção científica",
  "Girls' Love",
  "Ação",
];
const generos = [...generosDoCatalogo, "  action  ", "SCI-FI", "Desconhecido", "", null].map(
  (g) => ({ g, pt: emPortugues(g) })
);

const saida = {
  gerado_de:
    "app-react/src/lib/vinculoCatalogo.js + paraMidia (catalogo.js) + comunidade.js + publicacao.js + resumo/cortar (sinopse.js) + emPortugues (generos.js)",
  gerado_em: new Date().toISOString().slice(0, 10),
  estante,
  vinculos,
  vincular,
  notas,
  pub: PUB,
  sinopses,
  generos,
};

writeFileSync(new URL("./vinculo.json", import.meta.url), JSON.stringify(saida, null, 2) + "\n");
console.log(
  `vinculo.json: ${vinculos.length} vínculos, ${vincular.length} sugestões, ${notas.length} notas, ${sinopses.length} sinopses, ${generos.length} gêneros`
);
