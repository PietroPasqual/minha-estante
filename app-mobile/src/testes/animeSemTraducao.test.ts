import { type ObraParaCasar, type OQueTocou } from "@/nucleo/casarComEstante";
import {
  casarPorCatalogo,
  resolverCrunchyroll,
  resolverEpisodioDaObra,
  type EpisodioCatalogo,
} from "@/nucleo/casarPorCatalogo";
import { normalizar } from "@/nucleo/tipos";

// Anime em lançamento na Crunchyroll: o episódio da semana já tem título
// traduzido no app e, no TMDB, ainda o provisório ("Episódio 11"). Caso real
// (dez/2026): Overgeared no ep. 10, tocando o 11, "Cursed Pope" em inglês e
// "Episódio 11" em pt-BR no catálogo.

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
  episodio: number,
  nomePt: string,
  nomeEn: string | null = null,
  duracaoMin: number | null = 24,
  temporada = 1
): EpisodioCatalogo {
  return {
    tmdbId,
    temporada,
    episodio,
    nomePt,
    nomePtNorm: normalizar(nomePt),
    nomeEn,
    nomeEnNorm: nomeEn ? normalizar(nomeEn) : null,
    duracaoMin,
  };
}

function crunchyroll(parcial: Partial<OQueTocou> = {}): OQueTocou {
  return {
    streaming: "crunchyroll",
    tipo: null,
    filme: null,
    serie: null,
    temporada: null,
    episodio: null,
    tituloDoEpisodio: "O Papa Amaldiçoado",
    idNoStreaming: "GE00999999PTBR",
    duracaoMs: 23 * 60_000 + 40_000,
    ...parcial,
  };
}

const OVERGEARED = "324502";
const overgeared = obra("Overgeared", { tmdbId: OVERGEARED, chapter: 10, lastChapter: 12 });
const catalogo = [
  ep(OVERGEARED, 9, "Companheiros de Guilda", "Comrades in the Guild"),
  ep(OVERGEARED, 10, "Metal Perfeito", "Perfect Metal"),
  ep(OVERGEARED, 11, "Episódio 11", "Cursed Pope"),
  ep(OVERGEARED, 12, "Episódio 12", "Episode 12"),
];

describe("Crunchyroll sem a série: o próximo episódio com título provisório", () => {
  it("sugere o ep. 11 do único anime em 'Lendo' (o caso real do Overgeared)", () => {
    expect(resolverCrunchyroll(crunchyroll(), [overgeared], catalogo)).toMatchObject({
      situacao: "resolvido",
      obra: overgeared,
      temporada: 1,
      episodio: 11,
      certeza: "catalogo-provavel",
    });
  });

  it("casarPorCatalogo pede a confirmação com o avanço 10 → 11", () => {
    expect(casarPorCatalogo(crunchyroll(), [overgeared], catalogo)).toMatchObject({
      situacao: "casou",
      obra: overgeared,
      certeza: "catalogo-provavel",
      avanco: { tipo: "episodio", de: 10, para: 11 },
    });
  });

  it("o título exato de outro episódio continua ganhando", () => {
    expect(
      resolverCrunchyroll(
        crunchyroll({ tituloDoEpisodio: "Metal Perfeito" }),
        [overgeared],
        catalogo
      )
    ).toMatchObject({ situacao: "resolvido", episodio: 10, certeza: "catalogo-exato" });
  });

  it("não sugere quando o próximo já tem título traduzido (e ele não bateu)", () => {
    const traduzido = [
      ...catalogo.filter((e) => e.episodio !== 11),
      ep(OVERGEARED, 11, "O Papa da Maldição Eterna", "Cursed Pope"),
    ];
    expect(
      resolverCrunchyroll(
        crunchyroll({ tituloDoEpisodio: "Uma Coisa Completamente Diferente" }),
        [overgeared],
        traduzido
      )
    ).toEqual({ situacao: "nao-encontrado" });
  });

  it("não sugere com duração que não bate (um filme, um especial de 45 min)", () => {
    expect(
      resolverCrunchyroll(crunchyroll({ duracaoMs: 45 * 60_000 }), [overgeared], catalogo)
    ).toEqual({ situacao: "nao-encontrado" });
  });

  it("não sugere sem duração", () => {
    expect(resolverCrunchyroll(crunchyroll({ duracaoMs: null }), [overgeared], catalogo)).toEqual({
      situacao: "nao-encontrado",
    });
  });

  it("dois animes em 'Lendo' com o próximo provisório: não escolhe", () => {
    const outro = obra("Outro Anime", { tmdbId: "999", chapter: 4 });
    const eps = [...catalogo, ep("999", 5, "Episódio 5", null)];
    expect(resolverCrunchyroll(crunchyroll(), [overgeared, outro], eps)).toEqual({
      situacao: "nao-encontrado",
    });
  });

  it("anime terminado (no último episódio) não recebe sugestão", () => {
    const fim = obra("Overgeared", { tmdbId: OVERGEARED, chapter: 12, lastChapter: 12 });
    expect(resolverCrunchyroll(crunchyroll(), [fim], catalogo)).toEqual({
      situacao: "nao-encontrado",
    });
  });

  it("anime só na fila não entra pela continuidade", () => {
    const naFila = obra("Overgeared", { tmdbId: OVERGEARED, chapter: 10, status: "comecar" });
    expect(resolverCrunchyroll(crunchyroll(), [naFila], catalogo)).toEqual({
      situacao: "nao-encontrado",
    });
  });
});

describe("Com a série (notificação) e sem número: o próximo com título provisório", () => {
  it("todo episódio tem 24 min, mas o esperado ainda não foi traduzido: sugere", () => {
    expect(
      resolverEpisodioDaObra(crunchyroll({ serie: "Overgeared" }), overgeared, catalogo)
    ).toMatchObject({
      situacao: "resolvido",
      episodio: 11,
      certeza: "catalogo-provavel",
    });
  });

  it("esperado já traduzido e título que não bate: não inventa", () => {
    const traduzido = [
      ...catalogo.filter((e) => e.episodio !== 11),
      ep(OVERGEARED, 11, "O Papa da Maldição Eterna", "Cursed Pope"),
    ];
    expect(
      resolverEpisodioDaObra(
        crunchyroll({ serie: "Overgeared", tituloDoEpisodio: "Nada a Ver" }),
        overgeared,
        traduzido
      )
    ).toEqual({ situacao: "nao-encontrado" });
  });
});
