// ---------- O gerador dos vetores do catálogo ----------
// Ver docs/decisoes/0007. Importa os LEITORES da web — os arquivos que só
// interpretam a resposta, sem fazer requisição — e registra o que eles
// devolvem para respostas de verdade.
//
// Rodar da raiz do repositório, com o app-react instalado:
//
//   cd app-react
//   npx esbuild src/lib/tmdb.js src/lib/openlibrary.js src/lib/limite.js \
//     src/lib/sinopse.js src/lib/volumes.js \
//     --bundle --format=esm --platform=node --outdir=/tmp/claude-0/web
//   node ../app-mobile/src/nucleo/vetores/gerar-catalogo.mjs
//
// As respostas de exemplo aqui são MONTADAS, e não capturadas: capturar
// exigiria chave do TMDB no repositório. O que elas precisam ter é a FORMA
// real — e a forma veio do que o próprio tmdb.js registra sobre os campos
// (season_number 0 é "Especiais", imdb_id solto em filme e dentro de
// external_ids em série, poster_path com a barra na frente).

import { writeFileSync } from "node:fs";

import { criarPorteiro, segundosDeRetry } from "/tmp/claude-0/web/limite.js";
import { lerBuscaOpenLibrary } from "/tmp/claude-0/web/openlibrary.js";
import { limpar } from "/tmp/claude-0/web/sinopse.js";
import {
  capaDe,
  estadoDe,
  lerFilme,
  lerLista,
  lerSerie,
  mapaDeTemporadas,
} from "/tmp/claude-0/web/tmdb.js";

const serie = {
  id: 1396,
  name: "Breaking Bad",
  original_name: "Breaking Bad",
  status: "Ended",
  poster_path: "/ggFHVNu6YYI5L9pCfOacjizRGt.jpg",
  first_air_date: "2008-01-20",
  overview: "Walter White, um professor <b>de química</b>, descobre que tem câncer.",
  adult: false,
  genres: ["Drama", "Crime"],
  number_of_episodes: 62,
  external_ids: { imdb_id: "tt0903747" },
  seasons: [
    { season_number: 0, episode_count: 8 },
    { season_number: 1, episode_count: 7 },
    { season_number: 2, episode_count: 13 },
    { season_number: 3, episode_count: 0 },
  ],
};

const serieSemOficial = { ...serie, number_of_episodes: 0 };
const filme = {
  id: 27205,
  title: "A Origem",
  original_title: "Inception",
  status: "Released",
  runtime: 148,
  poster_path: "/abc.jpg",
  release_date: "2010-07-15",
  overview: "Um ladrão que rouba segredos.",
  adult: false,
  genres: ["Ação"],
  imdb_id: "tt1375666",
};

const lista = {
  resultados: [
    {
      id: 1396,
      name: "Breaking Bad",
      poster_path: "/a.jpg",
      first_air_date: "2008-01-20",
      overview: "x",
      adult: false,
    },
    {
      id: 2,
      original_name: "Só o original",
      poster_path: null,
      first_air_date: "abcd",
      overview: "",
      adult: true,
    },
    { id: 3, overview: "sem título nenhum" },
  ],
};

const listaDeFilme = {
  resultados: [
    {
      id: 27205,
      title: "A Origem",
      poster_path: "/b.jpg",
      release_date: "2010-07-15",
      overview: "y",
      adult: false,
    },
  ],
};

const openLibrary = {
  docs: [
    {
      key: "/works/OL27448W",
      title: "O Senhor dos Anéis",
      author_name: ["J. R. R. Tolkien"],
      first_publish_year: 1954,
      cover_i: 8231851,
      number_of_pages_median: 1216,
      subject: ["Fantasy", "Adventure"],
    },
    { key: "/works/OL2", title: "Sem capa nem páginas" },
    { key: "/works/OL3" },
  ],
};

const sinopses = [
  "",
  "Texto simples.",
  "Antes ~!o vilão morre no fim!~ depois",
  "Linha um\n---\nlinks e créditos de scan",
  "Um<br>dois</p>três",
  "&lt;script&gt;alerta&lt;/script&gt;",
  "&amp; &quot; &#39; &nbsp;fim",
];

const cabecalhos = [
  null,
  "",
  "30",
  "0",
  "-5",
  "5.5",
  "Wed, 21 Oct 2015 07:28:00 GMT",
  "texto qualquer",
];

const AGORA = Date.parse("2015-10-21T07:27:30Z");

const porteiro = criarPorteiro({ padrao: 60, teto: 300 });
const passos = [];
passos.push({ o: "espera inicial", valor: porteiro.espera(AGORA) });
passos.push({ o: "barrado inicial", valor: porteiro.barrado(AGORA) });
passos.push({ o: "barrar sem cabeçalho", valor: porteiro.barrar(null, AGORA) });
passos.push({ o: "espera depois", valor: porteiro.espera(AGORA) });
passos.push({ o: "barrado depois", valor: porteiro.barrado(AGORA) });
passos.push({ o: "barrar com 30", valor: porteiro.barrar("30", AGORA + 60_000) });
passos.push({ o: "barrar acima do teto", valor: porteiro.barrar("86400", AGORA + 200_000) });

const saida = {
  gerado_de: "app-react/src/lib/{tmdb,openlibrary,limite,sinopse}.js",
  gerado_em: new Date().toISOString().slice(0, 10),

  estadoDe: [
    "Ended",
    "Canceled",
    "Cancelled",
    "Returning Series",
    "In Production",
    "Planned",
    "Pilot",
    "Released",
    "Post Production",
    "Rumored",
    "ENDED",
    " ended ",
    "",
    null,
    "nada disso",
  ].map((entrada) => ({ entrada, saida: estadoDe(entrada) })),

  capaDe: ["/abc.jpg", "  /x.jpg  ", "", null, 42].map((entrada) => ({
    entrada,
    saida: capaDe(entrada),
  })),

  mapaDeTemporadas: [
    {
      nome: "com especiais e temporada vazia",
      entrada: serie.seasons,
      saida: mapaDeTemporadas(serie.seasons),
    },
    {
      nome: "fora de ordem",
      entrada: [
        { season_number: 2, episode_count: 10 },
        { season_number: 1, episode_count: 5 },
      ],
      saida: mapaDeTemporadas([
        { season_number: 2, episode_count: 10 },
        { season_number: 1, episode_count: 5 },
      ]),
    },
    { nome: "nada", entrada: null, saida: mapaDeTemporadas(null) },
  ],

  lerSerie: [
    { nome: "com total oficial", entrada: serie, saida: lerSerie(serie) },
    {
      nome: "sem total oficial, somado das temporadas",
      entrada: serieSemOficial,
      saida: lerSerie(serieSemOficial),
    },
    { nome: "sem título", entrada: { id: 9 }, saida: lerSerie({ id: 9 }) },
    { nome: "nulo", entrada: null, saida: lerSerie(null) },
  ],

  lerFilme: [
    { nome: "normal", entrada: filme, saida: lerFilme(filme) },
    {
      nome: "sem duração",
      entrada: { ...filme, runtime: 0 },
      saida: lerFilme({ ...filme, runtime: 0 }),
    },
    { nome: "sem título", entrada: { id: 9 }, saida: lerFilme({ id: 9 }) },
  ],

  lerLista: [
    { nome: "série", tipo: "serie", entrada: lista, saida: lerLista(lista, "serie") },
    { nome: "filme", tipo: "filme", entrada: listaDeFilme, saida: lerLista(listaDeFilme, "filme") },
    { nome: "resposta sem resultados", tipo: "serie", entrada: {}, saida: lerLista({}, "serie") },
  ],

  lerBuscaOpenLibrary: [
    {
      nome: "três documentos",
      limite: 5,
      entrada: openLibrary,
      saida: lerBuscaOpenLibrary(openLibrary, 5),
    },
    {
      nome: "limite corta",
      limite: 1,
      entrada: openLibrary,
      saida: lerBuscaOpenLibrary(openLibrary, 1),
    },
    { nome: "vazio", limite: 5, entrada: {}, saida: lerBuscaOpenLibrary({}, 5) },
  ],

  limpar: sinopses.map((entrada) => ({ entrada, saida: limpar(entrada) })),

  segundosDeRetry: cabecalhos.map((entrada) => ({
    entrada,
    saida: segundosDeRetry(entrada, AGORA),
  })),

  porteiro: { agora: AGORA, passos },
};

writeFileSync(new URL("./catalogo.json", import.meta.url), JSON.stringify(saida, null, 2) + "\n");
console.log("catalogo.json gerado");
