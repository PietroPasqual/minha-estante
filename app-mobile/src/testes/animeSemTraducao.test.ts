import { interpretar } from "@/nucleo/assistindo";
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

// O que a Crunchyroll publicou de verdade no Overgeared ep. 11 (print do
// "Ver o que o app publicou", dez/2026): o número no lugar do título, e
// nem a série, nem a temporada, nem o título traduzido.
const T = (n: string) => `android.media.metadata.${n}`;
const OVERGEARED_EP11_REAL = interpretar({
  pacote: "com.crunchyroll.crunchyroid",
  estado: 2,
  posicaoMs: 287_000,
  atualizadoEm: 1000,
  velocidade: 1,
  agora: 1000,
  metadata: {
    [T("DURATION")]: 1_420_044,
    [T("DISPLAY_TITLE")]: "Episódio 11",
    [T("MEDIA_ID")]: "GE00384238PTBR",
    [T("TITLE")]: "Episódio 11",
    "estanty.FILA_ITEM_TITULO": "Episódio 11",
  },
})!;

describe("Crunchyroll com só o número ('Episódio 11'): o próximo de um anime em 'Lendo'", () => {
  it("o núcleo lê o episódio 11, sem série, sem temporada e sem título", () => {
    expect(OVERGEARED_EP11_REAL).toMatchObject({
      streaming: "crunchyroll",
      serie: null,
      temporada: null,
      episodio: 11,
      tituloDoEpisodio: null,
    });
  });

  it("o caso real: sugere o Overgeared, avanço 10 → 11, pedindo confirmação", () => {
    expect(casarPorCatalogo(OVERGEARED_EP11_REAL, [overgeared], catalogo)).toMatchObject({
      situacao: "casou",
      obra: overgeared,
      certeza: "catalogo-provavel",
      avanco: { tipo: "episodio", de: 10, para: 11 },
    });
  });

  it("funciona sem catálogo nenhum (obra do AniList, sem id do TMDB ainda)", () => {
    const doAnilist = obra("Overgeared", { chapter: 10, lastChapter: 12 });
    expect(casarPorCatalogo(OVERGEARED_EP11_REAL, [doAnilist], [])).toMatchObject({
      situacao: "casou",
      obra: doAnilist,
      avanco: { tipo: "episodio", de: 10, para: 11 },
    });
  });

  it("número que não é o próximo (rever o ep. 5): não sugere", () => {
    const ep5 = { ...OVERGEARED_EP11_REAL, episodio: 5 };
    expect(resolverCrunchyroll(ep5, [overgeared], catalogo)).toEqual({
      situacao: "nao-encontrado",
    });
  });

  it("dois animes em 'Lendo' parados no ep. 10: a pessoa escolhe", () => {
    const outro = obra("Outro Anime", { chapter: 10 });
    expect(resolverCrunchyroll(OVERGEARED_EP11_REAL, [overgeared, outro], catalogo)).toMatchObject({
      situacao: "varias",
    });
  });

  it("duração que o catálogo desmente (45 min contra 24): não sugere", () => {
    const longo = { ...OVERGEARED_EP11_REAL, duracaoMs: 45 * 60_000 };
    expect(resolverCrunchyroll(longo, [overgeared], catalogo)).toEqual({
      situacao: "nao-encontrado",
    });
  });

  it("anime já no último episódio, ou só na fila: não sugere", () => {
    const fim = obra("Overgeared", { tmdbId: OVERGEARED, chapter: 12, lastChapter: 12 });
    const naFila = obra("Overgeared", { tmdbId: OVERGEARED, chapter: 10, status: "comecar" });
    expect(resolverCrunchyroll(OVERGEARED_EP11_REAL, [fim], catalogo)).toEqual({
      situacao: "nao-encontrado",
    });
    expect(resolverCrunchyroll(OVERGEARED_EP11_REAL, [naFila], catalogo)).toEqual({
      situacao: "nao-encontrado",
    });
  });

  it("série (não anime) em 'Lendo' no mesmo ponto não entra pela Crunchyroll", () => {
    const serie = obra("Uma Série", { tipo: "serie", chapter: 10 });
    expect(resolverCrunchyroll(OVERGEARED_EP11_REAL, [serie], [])).toEqual({
      situacao: "nao-encontrado",
    });
  });
});

describe("o palpite do próximo episódio não atropela outro anime acompanhado", () => {
  // Caso real (dez/2026): Frieren T2 em pausa no ep. 2, sem catálogo baixado;
  // tocando o ep. 3 ("Algum lugar de que ela gostaria", 24 min) e o app
  // sugeria o ep. 11 do Overgeared, cujo título ainda é o provisório.
  const FRIEREN = "209867";
  const frieren = obra("Frieren: Beyond Journey's End Season 2", {
    tmdbId: FRIEREN,
    status: "em_pausa",
    chapter: 2,
    lastChapter: 10,
    temporada: 2,
  });
  const tocando = crunchyroll({
    tituloDoEpisodio: "Algum lugar de que ela gostaria",
    duracaoMs: 24 * 60_000,
  });

  it("com o Frieren em pausa sem catálogo, não sugere o Overgeared", () => {
    expect(resolverCrunchyroll(tocando, [overgeared, frieren], catalogo)).toEqual({
      situacao: "nao-encontrado",
    });
  });

  it("com um anime em 'Lendo' sem id do catálogo, também não", () => {
    const semId = obra("Anime do AniList", { chapter: 3 });
    expect(resolverCrunchyroll(tocando, [overgeared, semId], catalogo)).toEqual({
      situacao: "nao-encontrado",
    });
  });

  it("com o catálogo do Frieren, acha o ep. 3 dele", () => {
    const comFrieren = [
      ...catalogo,
      ep(FRIEREN, 3, "Algum lugar de que ela gostaria", null, 24, 2),
    ];
    expect(resolverCrunchyroll(tocando, [overgeared, frieren], comFrieren)).toMatchObject({
      situacao: "resolvido",
      obra: frieren,
      temporada: 2,
      episodio: 3,
      certeza: "catalogo-exato",
    });
  });

  it("com todos os acompanhados no catálogo, o palpite do Overgeared continua", () => {
    const comFrieren = [...catalogo, ep(FRIEREN, 3, "A travessia", null, 24, 2)];
    expect(resolverCrunchyroll(crunchyroll(), [overgeared, frieren], comFrieren)).toMatchObject({
      situacao: "resolvido",
      obra: overgeared,
      episodio: 11,
    });
  });
});
