import { type ObraParaCasar, type OQueTocou } from "@/nucleo/casarComEstante";
import {
  casarPorCatalogo,
  nomeBaseDaSerie,
  type EpisodioCatalogo,
} from "@/nucleo/casarPorCatalogo";
import { normalizar } from "@/nucleo/tipos";
import { CATALOGO_ANIME_DEZ_2026 } from "@/testes/dados/catalogoAnimeDez2026";

// Validação com dados reais (dez/2026): os animes de uma estante de verdade
// — nomes do AniList, status, ponto e temporada como estão gravados — e os
// episódios que o TMDB devolve para cada série. A Crunchyroll toca o
// próximo episódio de cada anime acompanhado, só com o título em pt-BR e a
// duração (é o que ela publica), e o app tem de achar a obra e o número.
//
// O que os dados mostraram: o TMDB junta as temporadas de anime numa só
// (Frieren: 28 + 10 na T1; Re:ZERO: 25 + 25 + 16 + 19 na T1; Solo Leveling:
// 12 + 13), o AniList as separa em obras, e a busca do TMDB pelo nome com
// "Season 2" volta vazia — o id vem do nome sem a marca.

const catalogo: EpisodioCatalogo[] = CATALOGO_ANIME_DEZ_2026.map(([t, s, e, pt, en, d]) => ({
  tmdbId: t,
  temporada: s,
  episodio: e,
  nomePt: pt,
  nomePtNorm: normalizar(pt),
  nomeEn: en,
  nomeEnNorm: en ? normalizar(en) : null,
  duracaoMin: d,
}));

type Linha = [
  nome: string,
  status: string,
  ep: number,
  total: number,
  temporada: number | null,
  tmdb: string | null,
];

// O TMDB só é resolvido para o que está em "Lendo" ou "Em pausa" (pelo nome
// sem a marca de temporada); o resto fica sem.
const ESTANTE: Linha[] = [
  ["BLEACH: Thousand-Year Blood War - The Calamity", "comecar", 1, 10, null, null],
  ["BLEACH: Thousand-Year Blood War - The Conflict", "comecar", 1, 14, null, null],
  ["BLEACH: Thousand-Year Blood War - The Separation", "comecar", 1, 13, null, null],
  ["Re:ZERO -Starting Life in Another World- Season 4", "em_pausa", 9, 11, 4, "65942"],
  ["Sentenced to Be a Hero", "em_pausa", 3, 12, null, "249907"],
  ["Witch Hat Atelier", "em_pausa", 11, 13, 1, "196950"],
  ["Black Clover", "finalizado", 170, 170, null, null],
  ["Bleach", "finalizado", 366, 366, null, null],
  ["Chainsaw Man", "finalizado", 12, 12, null, null],
  ["Demon Slayer: Kimetsu no Yaiba", "finalizado", 26, 26, null, null],
  ["Frieren: Beyond Journey’s End", "finalizado", 28, 28, 1, null],
  ["Mushoku Tensei: Jobless Reincarnation", "finalizado", 11, 11, null, null],
  ["One-Punch Man", "finalizado", 12, 12, null, null],
  ["Re:ZERO -Starting Life in Another World-", "finalizado", 25, 25, 1, null],
  ["Re:ZERO -Starting Life in Another World- Season 2", "finalizado", 25, 25, 2, null],
  ["Re:ZERO -Starting Life in Another World- Season 3", "finalizado", 16, 16, 3, null],
  ["Solo Leveling", "finalizado", 12, 12, null, null],
  ["Sword Art Online", "finalizado", 25, 25, null, null],
  ["BLEACH: Thousand-Year Blood War", "lendo", 6, 13, null, "30984"],
  ["Frieren: Beyond Journey’s End Season 2", "lendo", 2, 10, 2, "209867"],
  ["Overgeared", "lendo", 10, 12, null, "324502"],
  ["Solo Leveling Season 2 -Arise from the Shadow-", "lendo", 1, 13, null, "127532"],
];

const estante: ObraParaCasar[] = ESTANTE.map(
  ([name, status, chapter, lastChapter, temporada, tmdbId], i) => ({
    id: `obra-${i}`,
    name,
    tipo: "anime",
    status,
    chapter,
    lastChapter,
    temporada,
    volumes: [],
    tmdbId,
    aliases: [],
  })
);

function tocando(tmdbId: string, temporada: number, episodio: number): OQueTocou {
  const ep = catalogo.find(
    (e) => e.tmdbId === tmdbId && e.temporada === temporada && e.episodio === episodio
  );
  if (!ep) throw new Error(`sem ${tmdbId} T${temporada}:E${episodio} no catálogo`);
  return {
    streaming: "crunchyroll",
    tipo: null,
    filme: null,
    serie: null,
    temporada: null,
    episodio: null,
    tituloDoEpisodio: ep.nomePt,
    idNoStreaming: "GR00000000PTBR",
    // A duração real do episódio, uns segundos a menos (a Crunchyroll corta
    // a prévia do próximo).
    duracaoMs: (ep.duracaoMin ?? 24) * 60_000 - 20_000,
  };
}

const obraChamada = (nome: string) => estante.find((o) => o.name === nome)!;

describe("estante real: a Crunchyroll tocando o próximo episódio de cada anime", () => {
  it.each([
    // [obra, episódio do TMDB tocando, ep. esperado na obra]
    ["Frieren: Beyond Journey’s End Season 2", ["209867", 1, 31], 3],
    ["Solo Leveling Season 2 -Arise from the Shadow-", ["127532", 1, 14], 2],
    ["Re:ZERO -Starting Life in Another World- Season 4", ["65942", 1, 76], 10],
    ["Sentenced to Be a Hero", ["249907", 1, 4], 4],
    ["Witch Hat Atelier", ["196950", 1, 12], 12],
    ["BLEACH: Thousand-Year Blood War", ["30984", 2, 7], 7],
  ] as const)("%s", (nome, [t, s, e], esperado) => {
    const r = casarPorCatalogo(tocando(t, s, e), estante, catalogo);
    expect(r).toMatchObject({
      situacao: "casou",
      obra: { name: nome },
      avanco: { tipo: "episodio", de: obraChamada(nome).chapter, para: esperado },
    });
  });

  it("Overgeared, ainda com o título provisório no TMDB: sugere o ep. 11 pedindo confirmação", () => {
    const a = { ...tocando("324502", 1, 11), tituloDoEpisodio: "O Papa Amaldiçoado" };
    expect(casarPorCatalogo(a, estante, catalogo)).toMatchObject({
      situacao: "casou",
      obra: { name: "Overgeared" },
      certeza: "catalogo-provavel",
      avanco: { tipo: "episodio", de: 10, para: 11 },
    });
  });

  it("um episódio já visto de uma temporada anterior cai na temporada certa", () => {
    // Frieren T1:E20 → a T1 (finalizada), e não a T2.
    expect(casarPorCatalogo(tocando("209867", 1, 20), estante, catalogo)).toMatchObject({
      situacao: "casou",
      obra: { name: "Frieren: Beyond Journey’s End" },
    });
    // Re:ZERO T1:E40 → o ep. 15 da Season 2.
    expect(casarPorCatalogo(tocando("65942", 1, 40), estante, catalogo)).toMatchObject({
      situacao: "casou",
      obra: { name: "Re:ZERO -Starting Life in Another World- Season 2" },
    });
  });

  it("anime fora da estante com título desconhecido: no máximo uma sugestão, nunca marcado sozinho", () => {
    // Limite conhecido: com todo anime acompanhado no catálogo e o
    // Overgeared com o próximo título ainda provisório, um título que não
    // bate em nada vira a sugestão do Overgeared — com a pergunta no banner.
    const a = {
      ...tocando("209867", 1, 31),
      tituloDoEpisodio: "Um título que não existe em lugar nenhum",
    };
    const r = casarPorCatalogo(a, estante, catalogo);
    if (r.situacao === "casou") expect(r.certeza).toBe("catalogo-provavel");
  });
});

describe("nomeBaseDaSerie: o nome que a busca do TMDB acha", () => {
  it.each([
    ["Frieren: Beyond Journey’s End Season 2", "Frieren: Beyond Journey’s End"],
    ["Solo Leveling Season 2 -Arise from the Shadow-", "Solo Leveling"],
    [
      "Re:ZERO -Starting Life in Another World- Season 4",
      "Re:ZERO -Starting Life in Another World-",
    ],
    ["Sousou no Frieren 2nd Season", "Sousou no Frieren"],
    ["Kimetsu no Yaiba 3ª Temporada", "Kimetsu no Yaiba"],
    ["Dr. Stone S3", "Dr. Stone"],
    [
      "BLEACH: Thousand-Year Blood War - The Calamity",
      "BLEACH: Thousand-Year Blood War - The Calamity",
    ],
    ["Overgeared", "Overgeared"],
    ["Attack on Titan - Season 3", "Attack on Titan"],
  ])("%s → %s", (nome, base) => {
    expect(nomeBaseDaSerie(nome)).toBe(base);
  });
});
