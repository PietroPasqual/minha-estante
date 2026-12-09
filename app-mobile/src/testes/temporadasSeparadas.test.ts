import { type ObraParaCasar, type OQueTocou } from "@/nucleo/casarComEstante";
import {
  resolverCrunchyroll,
  temporadaDoNome,
  type EpisodioCatalogo,
} from "@/nucleo/casarPorCatalogo";
import { normalizar } from "@/nucleo/tipos";

// O AniList separa cada temporada de anime numa obra; o TMDB, não. Caso
// real (dez/2026): "Solo Leveling" e "Solo Leveling Season 2 -Arise from the
// Shadow-" na estante, as duas ligadas ao TMDB 127532, que publica as duas
// numa temporada só. O episódio da Crunchyroll batia nas duas e o app
// perguntava "2 obras com esse nome na estante".

function obra(name: string, extra: Partial<ObraParaCasar> = {}): ObraParaCasar {
  return {
    id: `obra-${normalizar(name).replace(/\s+/g, "-")}`,
    name,
    tipo: "anime",
    status: "lendo",
    chapter: 0,
    lastChapter: null,
    temporada: null,
    volumes: [],
    tmdbId: null,
    aliases: [],
    ...extra,
  };
}

function ep(
  tmdbId: string,
  temporada: number,
  episodio: number,
  nomePt: string,
  duracaoMin: number | null = 24
): EpisodioCatalogo {
  return {
    tmdbId,
    temporada,
    episodio,
    nomePt,
    nomePtNorm: normalizar(nomePt),
    nomeEn: null,
    nomeEnNorm: null,
    duracaoMin,
  };
}

function crunchyroll(titulo: string, parcial: Partial<OQueTocou> = {}): OQueTocou {
  return {
    streaming: "crunchyroll",
    tipo: null,
    filme: null,
    serie: null,
    temporada: null,
    episodio: null,
    tituloDoEpisodio: titulo,
    idNoStreaming: "GR00000000PTBR",
    duracaoMs: 23 * 60_000 + 40_000,
    ...parcial,
  };
}

describe("temporadaDoNome", () => {
  it.each([
    ["Solo Leveling Season 2 -Arise from the Shadow-", 2],
    ["Sousou no Frieren 2nd Season", 2],
    ["Re:ZERO -Starting Life in Another World- Season 3", 3],
    ["Kimetsu no Yaiba 3ª Temporada", 3],
    ["Spy x Family Temporada 2", 2],
    ["Dr. Stone S3", 3],
  ])("%s → %i", (nome, esperado) => {
    expect(temporadaDoNome(nome)).toBe(esperado);
  });

  it.each([
    "Solo Leveling",
    "BLEACH: Thousand-Year Blood War - The Calamity",
    "Attack on Titan Final Season Part 2",
    "Mob Psycho 100",
  ])("%s → sem temporada", (nome) => {
    expect(temporadaDoNome(nome)).toBeNull();
  });
});

const SOLO = "127532";
const s1 = obra("Solo Leveling", {
  tmdbId: SOLO,
  lastChapter: 12,
  status: "finalizado",
  chapter: 12,
});
const s2 = obra("Solo Leveling Season 2 -Arise from the Shadow-", {
  tmdbId: SOLO,
  lastChapter: 13,
  chapter: 1,
});
// No TMDB, as duas partes numa temporada só: o 13 é o 1º da Season 2.
const catalogoSolo = [
  ep(SOLO, 1, 12, "Levante-se"),
  ep(SOLO, 1, 13, "Você não é um rank E, certo?"),
  ep(SOLO, 1, 14, "Parece que você ainda não percebeu"),
  ep(SOLO, 1, 25, "O último da segunda"),
];

describe("anime com as temporadas separadas na estante", () => {
  it("o T1:E14 do TMDB é o ep. 2 da Season 2 (o caso real)", () => {
    expect(
      resolverCrunchyroll(crunchyroll("Parece que você ainda não percebeu"), [s1, s2], catalogoSolo)
    ).toMatchObject({ situacao: "resolvido", obra: s2, temporada: 1, episodio: 2 });
  });

  it("um episódio da primeira parte fica na primeira", () => {
    expect(resolverCrunchyroll(crunchyroll("Levante-se"), [s1, s2], catalogoSolo)).toMatchObject({
      situacao: "resolvido",
      obra: s1,
      episodio: 12,
    });
  });

  it("o último da segunda parte também (25 = 12 + 13)", () => {
    expect(
      resolverCrunchyroll(crunchyroll("O último da segunda"), [s1, s2], catalogoSolo)
    ).toMatchObject({ situacao: "resolvido", obra: s2, episodio: 13 });
  });

  it("a ordem da estante não importa", () => {
    expect(
      resolverCrunchyroll(crunchyroll("Parece que você ainda não percebeu"), [s2, s1], catalogoSolo)
    ).toMatchObject({ situacao: "resolvido", obra: s2, episodio: 2 });
  });

  it("quando o TMDB separa as temporadas, vale a do TMDB", () => {
    const FRIEREN = "209867";
    const f1 = obra("Sousou no Frieren", { tmdbId: FRIEREN, lastChapter: 28 });
    const f2 = obra("Sousou no Frieren 2nd Season", { tmdbId: FRIEREN, lastChapter: 10 });
    const catalogo = [ep(FRIEREN, 1, 5, "O ladrão"), ep(FRIEREN, 2, 3, "A travessia")];
    expect(resolverCrunchyroll(crunchyroll("A travessia"), [f1, f2], catalogo)).toMatchObject({
      situacao: "resolvido",
      obra: f2,
      episodio: 3,
    });
    expect(resolverCrunchyroll(crunchyroll("O ladrão"), [f1, f2], catalogo)).toMatchObject({
      situacao: "resolvido",
      obra: f1,
      episodio: 5,
    });
  });

  it("partes sem marca de temporada no nome continuam perguntando", () => {
    const BLEACH = "30984";
    const a = obra("BLEACH: Thousand-Year Blood War", { tmdbId: BLEACH, lastChapter: 13 });
    const b = obra("BLEACH: Thousand-Year Blood War - The Separation", {
      tmdbId: BLEACH,
      lastChapter: 13,
    });
    const catalogo = [ep(BLEACH, 2, 15, "O nome")];
    expect(resolverCrunchyroll(crunchyroll("O nome"), [a, b], catalogo)).toMatchObject({
      situacao: "varias",
    });
  });

  it("sem o total da primeira parte, fica como estava", () => {
    const semTotal = { ...s1, lastChapter: null };
    expect(
      resolverCrunchyroll(
        crunchyroll("Parece que você ainda não percebeu"),
        [semTotal, s2],
        catalogoSolo
      )
    ).toMatchObject({ situacao: "resolvido", obra: s2, episodio: 14 });
  });
});
