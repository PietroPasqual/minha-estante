// ---------- O gerador dos vetores do AniList, do MangaDex e da mescla ----------
// Ver docs/decisoes/0007.
//
//   cd app-react
//   npx esbuild src/lib/sugestoes.js src/lib/catalogo.js \
//     --bundle --format=esm --platform=node --outdir=/tmp/claude-0/web
//   node ../app-mobile/src/nucleo/vetores/gerar-fontes.mjs

import { writeFileSync } from "node:fs";

import { doAniList, idDeLink, idExterno } from "/tmp/claude-0/web/catalogo.js";
import { capaQueCarrega, chavesDe, mesclarSugestoes } from "/tmp/claude-0/web/sugestoes.js";

const media = {
  id: 105398,
  idMal: 121496,
  title: {
    english: "Solo Leveling",
    romaji: "Ore dake Level Up na Ken",
    native: "나 혼자만 레벨업",
  },
  synonyms: ["Only I Level Up", "Solo Leveling"],
  description: "Dez anos atrás ~!o protagonista morre!~ apareceram os portais.<br>Fim.",
  genres: ["Action", "Adventure", "Fantasy"],
  seasonYear: 2018,
  startDate: { year: 2016 },
  season: "SUMMER",
  isAdult: false,
  coverImage: { large: "https://s4.anilist.co/file/anilistcdn/media/manga/cover/large/x.jpg" },
  status: "FINISHED",
  chapters: 201,
  episodes: null,
  averageScore: 84,
};

const semTitulo = { id: 1, title: {}, status: "RELEASING" };
const adulta = { ...media, id: 2, isAdult: true };

const sugestao = (p) => ({
  id: "x",
  titulo: "",
  total: 0,
  pub: "lancamento",
  capa: null,
  ano: null,
  sinopse: "",
  generos: [],
  altTitles: [],
  adulto: false,
  ids: {},
  ...p,
});

const doMangaDex = sugestao({
  id: "md-1",
  titulo: "Solo Leveling",
  total: 0,
  capa: "https://uploads.mangadex.org/covers/a/b.jpg",
  generos: ["Ação"],
  ids: { mangadex: "md-1", anilist: "105398" },
});
const doAni = sugestao({
  id: "105398",
  titulo: "Ore dake Level Up na Ken",
  total: 201,
  ano: 2018,
  capa: "https://s4.anilist.co/x.jpg",
  sinopse: "Dez anos atrás.",
  generos: ["Ação", "Aventura", "Fantasia"],
  ids: { anilist: "105398", mal: "121496" },
});
const daOpenLibrary = sugestao({
  id: "OL1W",
  titulo: "Solo Leveling",
  total: 0,
  ids: { openlibrary: "OL1W" },
});
const outra = sugestao({ id: "z", titulo: "Berserk", ids: { mangadex: "z" } });
const semIdNenhum = sugestao({ titulo: "Duna" });
const soEmCoreano = sugestao({ titulo: "나 혼자만" });

const saida = {
  gerado_de: "app-react/src/lib/{sugestoes,catalogo}.js",
  gerado_em: new Date().toISOString().slice(0, 10),

  idExterno: [null, undefined, 0, "0", " 30002 ", 30002, "", {}, [], NaN, "uuid-abc"].map((e) => ({
    entrada: e === undefined ? null : Number.isNaN(e) ? "NaN" : e,
    saida: idExterno(e),
  })),

  idDeLink: [
    "30002",
    "https://www.mangaupdates.com/series.html?id=abc",
    "https://www.mangaupdates.com/series/xyz/nome",
    "https://exemplo.com/",
    "não é url",
  ].map((e) => ({ entrada: e, saida: idDeLink(e) })),

  doAniList: [
    { nome: "completo", entrada: media, saida: doAniList(media) },
    { nome: "sem título", entrada: semTitulo, saida: doAniList(semTitulo) },
    { nome: "adulta", entrada: adulta, saida: doAniList(adulta) },
    { nome: "nulo", entrada: null, saida: doAniList(null) },
  ],

  capaQueCarrega: [
    "https://uploads.mangadex.org/covers/a/b.jpg",
    "https://UPLOADS.MANGADEX.ORG/x.jpg",
    "https://s4.anilist.co/x.jpg",
    "",
    "   ",
    null,
  ].map((e) => ({ entrada: e, saida: capaQueCarrega(e) })),

  chavesDe: [
    { nome: "com ids", porTitulo: false, entrada: doMangaDex, saida: chavesDe(doMangaDex, false) },
    {
      nome: "com ids e porTitulo",
      porTitulo: true,
      entrada: doMangaDex,
      saida: chavesDe(doMangaDex, true),
    },
    { nome: "sem id", porTitulo: false, entrada: semIdNenhum, saida: chavesDe(semIdNenhum, false) },
    {
      nome: "título só em coreano",
      porTitulo: false,
      entrada: soEmCoreano,
      saida: chavesDe(soEmCoreano, false),
    },
  ],

  mesclarSugestoes: [
    {
      nome: "mangá: MangaDex primeiro, AniList completa",
      porTitulo: false,
      limite: 5,
      listas: [[doMangaDex], [doAni]],
      saida: mesclarSugestoes([[doMangaDex], [doAni]], 5, false),
    },
    {
      nome: "livro: sem id em comum, junta por título",
      porTitulo: true,
      limite: 5,
      listas: [[daOpenLibrary], [{ ...doAni, titulo: "Solo Leveling", total: 0 }]],
      saida: mesclarSugestoes(
        [[daOpenLibrary], [{ ...doAni, titulo: "Solo Leveling", total: 0 }]],
        5,
        true
      ),
    },
    {
      nome: "sem porTitulo os dois ficam separados",
      porTitulo: false,
      limite: 5,
      listas: [[daOpenLibrary], [{ ...doAni, titulo: "Solo Leveling" }]],
      saida: mesclarSugestoes([[daOpenLibrary], [{ ...doAni, titulo: "Solo Leveling" }]], 5, false),
    },
    {
      nome: "obras diferentes não se fundem",
      porTitulo: false,
      limite: 5,
      listas: [[doMangaDex], [outra]],
      saida: mesclarSugestoes([[doMangaDex], [outra]], 5, false),
    },
    {
      nome: "o limite corta",
      porTitulo: false,
      limite: 1,
      listas: [[doMangaDex], [outra]],
      saida: mesclarSugestoes([[doMangaDex], [outra]], 1, false),
    },
    {
      nome: "lista vazia e nula não estouram",
      porTitulo: false,
      limite: 5,
      listas: [[], null],
      saida: mesclarSugestoes([[], null], 5, false),
    },
    {
      nome: "sugestão sem título é descartada",
      porTitulo: false,
      limite: 5,
      listas: [[sugestao({ titulo: "" })]],
      saida: mesclarSugestoes([[sugestao({ titulo: "" })]], 5, false),
    },
  ],
};

writeFileSync(new URL("./fontes.json", import.meta.url), JSON.stringify(saida, null, 2) + "\n");
console.log("fontes.json gerado");
