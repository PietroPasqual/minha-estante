import { interpretar, type SessaoBruta } from "@/nucleo/assistindo";
import { type ObraParaCasar, type OQueTocou } from "@/nucleo/casarComEstante";
import {
  casarPorCatalogo,
  resolverObraPorEpisodio,
  type EpisodioCatalogo,
} from "@/nucleo/casarPorCatalogo";
import { normalizar } from "@/nucleo/tipos";

// A série sem a pessoa dizer (ADR 0076, Fase 6): as fontes que o módulo
// nativo junta à metadata com o prefixo "estanty." e o casamento por
// continuidade quando o título do episódio não bate com o TMDB.

const T = (n: string) => `android.media.metadata.${n}`;
const X = (n: string) => `estanty.${n}`;

function sessao(pacote: string, metadata: SessaoBruta["metadata"]): SessaoBruta {
  return {
    pacote,
    estado: 3,
    posicaoMs: 0,
    atualizadoEm: 1000,
    velocidade: 1,
    agora: 1000,
    metadata,
  };
}

const NETFLIX_PILOTO = {
  [T("TITLE")]: "Piloto",
  [T("DISPLAY_TITLE")]: "Piloto",
  [T("DISPLAY_SUBTITLE")]: "T1:E1 - Piloto",
  [T("DURATION")]: 3_500_000,
};

describe("interpretar: a série pelas fontes fora da metadata", () => {
  it("Netflix: o título da notificação do player é a série", () => {
    const a = interpretar(
      sessao("com.netflix.mediaclient", {
        ...NETFLIX_PILOTO,
        [X("NOTIFICACAO_TITULO")]: "Stranger Things",
        [X("NOTIFICACAO_TEXTO")]: "T1:E1 - Piloto",
      })
    );
    expect(a).toMatchObject({
      serie: "Stranger Things",
      temporada: 1,
      episodio: 1,
      tituloDoEpisodio: "Piloto",
    });
  });

  it("Netflix: notificação com o episódio no título e a série no texto", () => {
    const a = interpretar(
      sessao("com.netflix.mediaclient", {
        ...NETFLIX_PILOTO,
        [X("NOTIFICACAO_TITULO")]: "Piloto",
        [X("NOTIFICACAO_SUBTEXTO")]: "Netflix",
        [X("NOTIFICACAO_TEXTO")]: "Stranger Things",
      })
    );
    expect(a?.serie).toBe("Stranger Things");
  });

  it("a série é o que vem antes da marca do episódio", () => {
    const a = interpretar(
      sessao("com.netflix.mediaclient", {
        ...NETFLIX_PILOTO,
        [X("NOTIFICACAO_TEXTO")]: "Stranger Things: T1:E1 Piloto",
      })
    );
    expect(a).toMatchObject({ serie: "Stranger Things", temporada: 1, episodio: 1 });
  });

  it("Crunchyroll: 'Anime - E1071' dá o anime", () => {
    const a = interpretar(
      sessao("com.crunchyroll.crunchyroid", {
        [T("TITLE")]: "O Grande Confronto",
        [T("DURATION")]: 1_440_000,
        [X("NOTIFICACAO_SUBTEXTO")]: "One Piece - E1071",
      })
    );
    expect(a).toMatchObject({ serie: "One Piece", tituloDoEpisodio: "O Grande Confronto" });
  });

  it("Crunchyroll: o título da fila é o anime, e o TITLE segue sendo o episódio", () => {
    const a = interpretar(
      sessao("com.crunchyroll.crunchyroid", {
        [T("TITLE")]: "Gerente Oji e as coisas fofinhas",
        [T("MEDIA_ID")]: "GE00385447PTBR",
        [T("DURATION")]: 1_440_000,
        [X("FILA_TITULO")]: "Meu Chefe Fofinho",
      })
    );
    expect(a).toMatchObject({
      serie: "Meu Chefe Fofinho",
      tituloDoEpisodio: "Gerente Oji e as coisas fofinhas",
      idNoStreaming: "GE00385447PTBR",
    });
  });

  it("extras da sessão com nome de série entram por último", () => {
    const a = interpretar(
      sessao("com.netflix.mediaclient", {
        ...NETFLIX_PILOTO,
        [X("EXTRA.showTitle")]: "Dark",
      })
    );
    expect(a?.serie).toBe("Dark");
  });

  it("texto de interface, nome do app e o próprio episódio não viram série", () => {
    const a = interpretar(
      sessao("com.netflix.mediaclient", {
        ...NETFLIX_PILOTO,
        [X("NOTIFICACAO_TITULO")]: "Toque para voltar à Netflix",
        [X("NOTIFICACAO_SUBTEXTO")]: "Netflix",
        [X("NOTIFICACAO_TEXTO")]: "Piloto",
        [X("FILA_ITEM_SUBTITULO")]: "Reproduzindo na TV da sala",
      })
    );
    expect(a?.serie).toBeNull();
  });

  it("um texto longo (sinopse) não vira série", () => {
    const a = interpretar(
      sessao("com.netflix.mediaclient", {
        ...NETFLIX_PILOTO,
        [X("NOTIFICACAO_TEXTO")]:
          "Quando um garoto desaparece, a cidade toda participa nas buscas. Mas o que encontram são segredos.",
      })
    );
    expect(a?.serie).toBeNull();
  });

  it("a chave medida ganha da notificação (HBO Max)", () => {
    const a = interpretar(
      sessao("com.wbd.stream", {
        [T("TITLE")]: "Velhos Conhecidos",
        [T("DISPLAY_SUBTITLE")]: "A Glória Eterna",
        [X("NOTIFICACAO_TITULO")]: "Outra Coisa",
      })
    );
    expect(a?.serie).toBe("A Glória Eterna");
  });

  it("filme: as fontes extras não inventam série", () => {
    const a = interpretar(
      sessao("com.netflix.mediaclient", {
        [T("TITLE")]: "Gigantes de aço",
        [T("DURATION")]: 7_000_000,
        [X("NOTIFICACAO_TITULO")]: "Gigantes de aço",
        [X("NOTIFICACAO_TEXTO")]: "Filme",
      })
    );
    expect(a).toMatchObject({ tipo: "filme", filme: "Gigantes de aço", serie: null });
  });
});

function obra(name: string, extra: Partial<ObraParaCasar> = {}): ObraParaCasar {
  return {
    id: `obra-${normalizar(name).replace(/\s+/g, "-")}`,
    name,
    tipo: "serie",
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
  duracaoMin: number | null = null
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

function netflix(parcial: Partial<OQueTocou>): OQueTocou {
  return {
    streaming: "netflix",
    tipo: "episodio",
    filme: null,
    serie: null,
    temporada: 1,
    episodio: 4,
    tituloDoEpisodio: "Um título que o TMDB traduziu diferente",
    idNoStreaming: null,
    duracaoMs: 50 * 60_000,
    ...parcial,
  };
}

describe("continuidade: o próximo episódio de uma série que a pessoa está vendo", () => {
  const dark = obra("Dark", { tmdbId: "70523", chapter: 3 });
  const episodios = [
    ep("70523", 1, 3, "Passado e Presente", 47),
    ep("70523", 1, 4, "Vidas Duplas", 50),
  ];

  it("título divergente, mas é o próximo episódio da única série em 'Lendo'", () => {
    expect(resolverObraPorEpisodio(netflix({}), [dark], episodios)).toMatchObject({
      situacao: "resolvido",
      obra: dark,
      temporada: 1,
      episodio: 4,
      certeza: "catalogo-provavel",
    });
  });

  it("sem título nenhum, a continuidade ainda resolve", () => {
    expect(
      resolverObraPorEpisodio(netflix({ tituloDoEpisodio: null }), [dark], episodios)
    ).toMatchObject({ situacao: "resolvido", obra: dark });
  });

  it("casarPorCatalogo devolve o casamento com o avanço 3 → 4", () => {
    expect(casarPorCatalogo(netflix({}), [dark], episodios)).toMatchObject({
      situacao: "casou",
      obra: dark,
      certeza: "catalogo-provavel",
      avanco: { tipo: "episodio", de: 3, para: 4 },
    });
  });

  it("duas séries no mesmo ponto: não escolhe", () => {
    const outra = obra("1899", { tmdbId: "90669", chapter: 3 });
    const r = resolverObraPorEpisodio(
      netflix({}),
      [dark, outra],
      [...episodios, ep("90669", 1, 4, "O Fogo", 50)]
    );
    expect(r.situacao).toBe("nao-encontrado");
  });

  it("a outra série em 'Lendo' que não está nesse ponto não atrapalha", () => {
    const outra = obra("1899", { tmdbId: "90669", chapter: 7 });
    const r = resolverObraPorEpisodio(
      netflix({}),
      [dark, outra],
      [...episodios, ep("90669", 1, 4, "O Fogo", 50)]
    );
    expect(r).toMatchObject({ situacao: "resolvido", obra: dark });
  });

  it("a duração desmente: não resolve", () => {
    const r = resolverObraPorEpisodio(netflix({ duracaoMs: 22 * 60_000 }), [dark], episodios);
    expect(r.situacao).toBe("nao-encontrado");
  });

  it("um episódio que não é o próximo (pulou ou voltou) não resolve", () => {
    expect(resolverObraPorEpisodio(netflix({ episodio: 6 }), [dark], episodios).situacao).toBe(
      "nao-encontrado"
    );
    expect(resolverObraPorEpisodio(netflix({ episodio: 3 }), [dark], episodios).situacao).toBe(
      "nao-encontrado"
    );
  });

  it("sem o episódio no catálogo, não resolve", () => {
    const r = resolverObraPorEpisodio(netflix({}), [dark], [episodios[0]!]);
    expect(r.situacao).toBe("nao-encontrado");
  });

  it("série na fila (não 'Lendo') não entra pela continuidade", () => {
    const naFila = { ...dark, status: "comecar" };
    expect(resolverObraPorEpisodio(netflix({}), [naFila], episodios).situacao).toBe(
      "nao-encontrado"
    );
  });

  it("temporada 2 numa obra com mapa de temporadas", () => {
    const comMapa = obra("Dark", {
      tmdbId: "70523",
      chapter: 12,
      volumes: [
        { v: 1, de: 1, ate: 10 },
        { v: 2, de: 11, ate: 18 },
      ],
    });
    const r = resolverObraPorEpisodio(
      netflix({ temporada: 2, episodio: 3 }),
      [comMapa],
      [ep("70523", 2, 3, "Ghosts", 50)]
    );
    expect(r).toMatchObject({ situacao: "resolvido", temporada: 2, episodio: 3 });
  });
});
