import { casarComEstante, type ObraParaCasar, type OQueTocou } from "@/nucleo/casarComEstante";
import {
  avaliarCandidatosGlobais,
  casarPorCatalogo,
  ehTituloGenerico,
  filtrarCandidatosExternos,
  resolverCrunchyroll,
  type CandidatoExterno,
  type CandidatoGlobal,
  type EpisodioCatalogo,
} from "@/nucleo/casarPorCatalogo";
import { normalizar } from "@/nucleo/tipos";
import {
  buscarCandidatosGlobais,
  buscarCatalogoSobDemanda,
  lerCandidatosExternos,
  lerCandidatosGlobais,
  limparCacheDeTemporadasEmMemoria,
} from "@/recursos/assistindo/catalogo";
import { criarRepositorioDeAssistindo } from "@/recursos/assistindo/repositorio";
import type { FonteDaDescoberta } from "@/recursos/descobrir/servico";
import type { Obra } from "@/recursos/estante/repositorio";
import { bancoDeTeste } from "@/testes/banco-de-teste";

const MIN = 60_000;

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
  duracaoMin: number | null = null,
  nomeEn: string | null = null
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

function toque(parcial: Partial<OQueTocou>): OQueTocou {
  return {
    streaming: "netflix",
    tipo: "episodio",
    filme: null,
    serie: null,
    temporada: null,
    episodio: null,
    tituloDoEpisodio: null,
    idNoStreaming: null,
    duracaoMs: null,
    ...parcial,
  };
}

function global(parcial: Partial<CandidatoGlobal> = {}): CandidatoGlobal {
  return {
    tmdbId: "94997",
    serieNomePt: "A Casa do Dragão",
    serieNomeEn: "House of the Dragon",
    serieTipo: "serie",
    temporada: 1,
    episodio: 3,
    nomePt: "Segundo de Seu Nome",
    nomeEn: "Second of His Name",
    duracaoMin: 64,
    ...parcial,
  };
}

describe("Crunchyroll — prioridades 3 (fila/pausa) e 4 (aproximado)", () => {
  test("prioridade 3: título exato em anime na fila, quando nenhum em 'lendo' bate", () => {
    const lendo = obra("Outro Anime", { tipo: "anime", tmdbId: "1" });
    const naFila = obra("Frieren", { tipo: "anime", tmdbId: "2", status: "comecar" });
    const r = resolverCrunchyroll(
      toque({
        streaming: "crunchyroll",
        tituloDoEpisodio: "O Fim da Jornada",
        duracaoMs: 24 * MIN,
      }),
      [lendo, naFila],
      [ep("1", 1, 1, "Nada a Ver", 24), ep("2", 1, 1, "O Fim da Jornada", 24)]
    );
    expect(r).toMatchObject({ situacao: "resolvido", obra: naFila, certeza: "catalogo-exato" });
  });

  test("prioridade 3 também vale para anime em pausa, e 'lendo' continua tendo precedência", () => {
    const lendo = obra("Lendo", { tipo: "anime", tmdbId: "1" });
    const pausa = obra("Pausa", { tipo: "anime", tmdbId: "2", status: "em_pausa" });
    const eps = [ep("1", 1, 4, "Mesmo Título", 24), ep("2", 1, 4, "Mesmo Título", 24)];
    const a = toque({ streaming: "crunchyroll", tituloDoEpisodio: "Mesmo Título" });
    expect(resolverCrunchyroll(a, [lendo, pausa], eps)).toMatchObject({ obra: lendo });
    expect(resolverCrunchyroll(a, [pausa], eps)).toMatchObject({ obra: pausa });
  });

  test("prioridade 4 (exemplo 3): tradução levemente diferente + duração ±2 min vira catalogo-provavel", () => {
    const anime = obra("Jornada", { tipo: "anime", tmdbId: "9", chapter: 0 });
    const casamento = casarPorCatalogo(
      toque({
        streaming: "crunchyroll",
        tituloDoEpisodio: "O Início da Jornada",
        idNoStreaming: "G99123",
        duracaoMs: 24 * MIN,
      }),
      [anime],
      [ep("9", 1, 1, "Início da Jornada", 24), ep("9", 1, 2, "Outra Coisa", 24)]
    );
    expect(casamento).toMatchObject({
      situacao: "casou",
      obra: anime,
      certeza: "catalogo-provavel",
      avanco: { tipo: "episodio", de: 0, para: 1 },
    });
  });

  test("prioridade 4 exige duração, duração compatível e um único par", () => {
    const anime = obra("Jornada", { tipo: "anime", tmdbId: "9" });
    const eps = [ep("9", 1, 1, "Início da Jornada", 24)];
    const base = { streaming: "crunchyroll" as const, tituloDoEpisodio: "O Início da Jornada" };
    expect(resolverCrunchyroll(toque(base), [anime], eps).situacao).toBe("nao-encontrado");
    expect(
      resolverCrunchyroll(toque({ ...base, duracaoMs: 30 * MIN }), [anime], eps).situacao
    ).toBe("nao-encontrado");
    const ambiguos = [...eps, ep("9", 2, 1, "A Jornada do Início", 24)];
    expect(
      resolverCrunchyroll(toque({ ...base, duracaoMs: 24 * MIN }), [anime], ambiguos).situacao
    ).toBe("nao-encontrado");
  });

  test("prioridade 4 nunca olha a fila, e respeita a temporada fixa", () => {
    const naFila = obra("Jornada", { tipo: "anime", tmdbId: "9", status: "comecar" });
    const fixaT2 = obra("Jornada T2", { tipo: "anime", tmdbId: "9", temporada: 2 });
    const eps = [ep("9", 1, 1, "Início da Jornada", 24)];
    const a = toque({
      streaming: "crunchyroll",
      tituloDoEpisodio: "O Início da Jornada",
      duracaoMs: 24 * MIN,
    });
    expect(resolverCrunchyroll(a, [naFila], eps).situacao).toBe("nao-encontrado");
    expect(resolverCrunchyroll(a, [fixaT2], eps).situacao).toBe("nao-encontrado");
  });

  test("sem tmdbId em nenhum anime não resolve", () => {
    const r = resolverCrunchyroll(
      toque({ streaming: "crunchyroll", tituloDoEpisodio: "X", duracaoMs: 24 * MIN }),
      [obra("Sem Id", { tipo: "anime" })],
      [ep("1", 1, 1, "X", 24)]
    );
    expect(r.situacao).toBe("nao-encontrado");
  });
});

describe("ehTituloGenerico e filtrarCandidatosExternos", () => {
  test.each([
    ["piloto", true],
    ["pilot", true],
    ["episodio 1", true],
    ["episode 12", true],
    ["capitulo 3", true],
    ["parte 1", true],
    ["7", true],
    ["segundo de seu nome", false],
    ["o piloto automatico", false],
  ])("%s -> %s", (titulo, esperado) => {
    expect(ehTituloGenerico(titulo)).toBe(esperado);
  });

  test("filtra por T:E quando publicados e por duração ±3 min quando conhecida", () => {
    const c = (season: number, number: number, runtime: number | null): CandidatoExterno => ({
      tmdbId: `${season}${number}${runtime}`,
      showTitle: "S",
      showYear: null,
      season,
      number,
      episodeTitle: "E",
      runtime,
    });
    const lista = [c(1, 3, 64), c(2, 3, 64), c(1, 4, 64), c(1, 3, 40), c(1, 3, null)];
    expect(
      filtrarCandidatosExternos(
        toque({ temporada: 1, episodio: 3, duracaoMs: 65 * MIN }),
        lista
      ).map((x) => x.tmdbId)
    ).toEqual(["1364", "13null"]);
    expect(filtrarCandidatosExternos(toque({}), lista)).toHaveLength(5);
  });
});

describe("avaliarCandidatosGlobais", () => {
  const netflix = toque({
    temporada: 1,
    episodio: 3,
    tituloDoEpisodio: "Segundo de Seu Nome",
    duracaoMs: 64 * MIN,
  });

  test("exemplo 2: série única fora da estante aciona o pop-up 'fora-da-estante'", () => {
    expect(avaliarCandidatosGlobais(netflix, [global()], [obra("Outra Série")])).toEqual({
      situacao: "fora-da-estante",
      nome: "A Casa do Dragão",
      tipos: ["serie"],
    });
  });

  test("série na estante pelo tmdbId: casou como catalogo-provavel, com o avanço certo", () => {
    const serie = obra("House of the Dragon", { tmdbId: "94997", chapter: 2 });
    expect(avaliarCandidatosGlobais(netflix, [global()], [serie])).toMatchObject({
      situacao: "casou",
      obra: serie,
      certeza: "catalogo-provavel",
      avanco: { tipo: "episodio", de: 2, para: 3 },
    });
  });

  test("série na estante sem tmdbId casa pelo nome (pt, en ou alias); outro tmdbId não casa", () => {
    const peloNome = obra("A Casa do Dragão");
    expect(avaliarCandidatosGlobais(netflix, [global()], [peloNome])).toMatchObject({
      situacao: "casou",
      obra: peloNome,
    });
    const peloAlias = obra("HotD", { aliases: ["House of the Dragon"] });
    expect(avaliarCandidatosGlobais(netflix, [global()], [peloAlias])).toMatchObject({
      obra: peloAlias,
    });
    const remake = obra("A Casa do Dragão", { tmdbId: "1" });
    expect(avaliarCandidatosGlobais(netflix, [global()], [remake]).situacao).toBe(
      "fora-da-estante"
    );
    const livro = obra("A Casa do Dragão", { tipo: "livro" });
    expect(avaliarCandidatosGlobais(netflix, [global()], [livro]).situacao).toBe("fora-da-estante");
  });

  test("duas obras da estante da mesma série: 'varias', a pessoa escolhe", () => {
    const a = obra("A Casa do Dragão", { id: "a" });
    const b = obra("House of the Dragon", { id: "b", tmdbId: "94997" });
    expect(avaliarCandidatosGlobais(netflix, [global()], [a, b])).toMatchObject({
      situacao: "varias",
    });
  });

  test("duas séries diferentes empatadas: não chuta", () => {
    expect(
      avaliarCandidatosGlobais(netflix, [global(), global({ tmdbId: "1" })], []).situacao
    ).toBe("sem-nome");
  });

  test("a duração descarta candidato incompatível e deixa passar o sem duração", () => {
    const longe = global({ tmdbId: "1", duracaoMin: 30 });
    expect(avaliarCandidatosGlobais(netflix, [global(), longe], []).situacao).toBe(
      "fora-da-estante"
    );
    const semDuracao = global({ duracaoMin: null });
    expect(avaliarCandidatosGlobais(netflix, [semDuracao], []).situacao).toBe("fora-da-estante");
  });

  test("candidato de outro T:E ou de outro título é ignorado; vazio ou sem título é sem-nome", () => {
    expect(avaliarCandidatosGlobais(netflix, [global({ episodio: 4 })], []).situacao).toBe(
      "sem-nome"
    );
    expect(avaliarCandidatosGlobais(netflix, [global({ temporada: 2 })], []).situacao).toBe(
      "sem-nome"
    );
    expect(
      avaliarCandidatosGlobais(netflix, [global({ nomePt: "Outro", nomeEn: null })], []).situacao
    ).toBe("sem-nome");
    // O título em inglês do TMDB também vale.
    const emIngles = { ...netflix, tituloDoEpisodio: "Second of His Name" };
    expect(avaliarCandidatosGlobais(emIngles, [global({ nomePt: "Outro" })], []).situacao).toBe(
      "fora-da-estante"
    );
    expect(avaliarCandidatosGlobais(netflix, [], []).situacao).toBe("sem-nome");
    expect(
      avaliarCandidatosGlobais(toque({ tituloDoEpisodio: "!!" }), [global()], []).situacao
    ).toBe("sem-nome");
  });

  test("exemplo 4: 'Piloto' com 2 séries dentro de ±2 min não chuta", () => {
    const piloto = toque({
      temporada: 1,
      episodio: 1,
      tituloDoEpisodio: "Piloto",
      duracaoMs: 45 * MIN,
    });
    const cands = [
      global({ tmdbId: "1", temporada: 1, episodio: 1, nomePt: "Piloto", duracaoMin: 44 }),
      global({ tmdbId: "2", temporada: 1, episodio: 1, nomePt: "Piloto", duracaoMin: 46 }),
      global({ tmdbId: "3", temporada: 1, episodio: 1, nomePt: "Piloto", duracaoMin: 60 }),
      global({ tmdbId: "4", temporada: 1, episodio: 1, nomePt: "Piloto", duracaoMin: 22 }),
    ];
    expect(avaliarCandidatosGlobais(piloto, cands, []).situacao).toBe("sem-nome");
    // Com uma só dentro de ±2 min, T:E e duração confirmam.
    expect(avaliarCandidatosGlobais(piloto, [cands[0]!, cands[2]!], [])).toMatchObject({
      situacao: "fora-da-estante",
    });
  });

  test("título genérico sem T:E, sem duração ou com duração desconhecida no candidato: recusa", () => {
    const c = global({ temporada: 1, episodio: 1, nomePt: "Pilot", duracaoMin: 45 });
    const base = { tituloDoEpisodio: "Pilot", duracaoMs: 45 * MIN };
    expect(avaliarCandidatosGlobais(toque(base), [c], []).situacao).toBe("sem-nome");
    expect(
      avaliarCandidatosGlobais(
        toque({ ...base, temporada: 1, episodio: 1, duracaoMs: null }),
        [c],
        []
      ).situacao
    ).toBe("sem-nome");
    expect(
      avaliarCandidatosGlobais(
        toque({ ...base, temporada: 1, episodio: 1 }),
        [{ ...c, duracaoMin: null }],
        []
      ).situacao
    ).toBe("sem-nome");
  });

  test("Crunchyroll: dois episódios da mesma série com o título deixam o número em aberto", () => {
    const anime = obra("Frieren", { tipo: "anime", tmdbId: "209867", chapter: 3 });
    const cr = toque({ streaming: "crunchyroll", tituloDoEpisodio: "Recomeço" });
    const doAnime = (temporada: number, episodio: number) =>
      global({
        tmdbId: "209867",
        serieNomePt: "Frieren",
        serieTipo: "anime",
        temporada,
        episodio,
        nomePt: "Recomeço",
        nomeEn: null,
      });
    expect(avaliarCandidatosGlobais(cr, [doAnime(1, 5), doAnime(2, 1)], [anime])).toMatchObject({
      situacao: "casou",
      avanco: { tipo: "sem-numero" },
    });
    expect(avaliarCandidatosGlobais(cr, [doAnime(1, 5)], [anime])).toMatchObject({
      situacao: "casou",
      avanco: { tipo: "episodio", de: 3, para: 5 },
    });
    expect(avaliarCandidatosGlobais(cr, [doAnime(1, 5)], [])).toEqual({
      situacao: "fora-da-estante",
      nome: "Frieren",
      tipos: ["anime"],
    });
  });
});

describe("leitura das respostas das Edge Functions", () => {
  test("lerCandidatosGlobais aceita só linha completa", () => {
    expect(
      lerCandidatosGlobais({
        origem: "indice-global",
        candidatos: [
          {
            tmdbId: 94997,
            serieNomePt: " A Casa do Dragão ",
            serieNomeEn: "",
            serieTipo: "outro",
            temporada: "1",
            episodio: 3,
            nomePt: "Segundo de Seu Nome",
            nomeEn: null,
            duracaoMin: 0,
          },
          { tmdbId: "x", serieNomePt: "S", temporada: 1, episodio: 1, nomePt: "E" },
          { tmdbId: "1", serieNomePt: "S", temporada: 0, episodio: 1, nomePt: "E" },
          null,
        ],
      })
    ).toEqual([
      {
        tmdbId: "94997",
        serieNomePt: "A Casa do Dragão",
        serieNomeEn: null,
        serieTipo: "serie",
        temporada: 1,
        episodio: 3,
        nomePt: "Segundo de Seu Nome",
        nomeEn: null,
        duracaoMin: null,
      },
    ]);
    expect(lerCandidatosGlobais(null)).toEqual([]);
    expect(lerCandidatosGlobais({ candidatos: "x" })).toEqual([]);
  });

  test("lerCandidatosExternos aceita só candidato com tmdb, temporada e número", () => {
    expect(
      lerCandidatosExternos({
        candidatos: [
          {
            tmdbId: "1396",
            showTitle: "Breaking Bad",
            showYear: 2008,
            season: 1,
            number: 1,
            episodeTitle: "Pilot",
            runtime: 58,
          },
          { tmdbId: "1", season: 1 },
          { tmdbId: "1", season: 1, number: 2, showYear: "abc" },
        ],
      })
    ).toEqual([
      {
        tmdbId: "1396",
        showTitle: "Breaking Bad",
        showYear: 2008,
        season: 1,
        number: 1,
        episodeTitle: "Pilot",
        runtime: 58,
      },
      {
        tmdbId: "1",
        showTitle: null,
        showYear: null,
        season: 1,
        number: 2,
        episodeTitle: null,
        runtime: null,
      },
    ]);
    expect(lerCandidatosExternos(undefined)).toEqual([]);
    expect(lerCandidatosExternos({})).toEqual([]);
  });
});

// ---------- a orquestração: Camada 1 -> 2 -> 3 ----------
type Chamada = { fn: string; corpo: Record<string, unknown> };
type Roteiro = (fn: string, corpo: Record<string, unknown>) => { data?: unknown; error?: unknown };

function fonteCom(roteiro: Roteiro): FonteDaDescoberta & { chamadas: Chamada[] } {
  const chamadas: Chamada[] = [];
  return {
    chamadas,
    rpc: async () => ({ data: null, error: null }),
    midia: async () => ({ data: null, error: null }),
    midias: async () => ({ data: [], error: null }),
    invocar: async (fn, corpo) => {
      chamadas.push({ fn, corpo });
      const r = roteiro(fn, corpo);
      return { data: r.data ?? null, error: r.error ?? null };
    },
  };
}

function obraCompleta(parcial: Partial<Obra> & { id: string; name: string }): Obra {
  return {
    chapter: 0,
    lastChapter: null,
    status: "lendo",
    tipo: "serie",
    coverUrl: null,
    favorite: false,
    rating: null,
    tags: [],
    serie: null,
    primeiroCapitulo: null,
    releituras: [],
    finalizacoes: [],
    criadaEm: null,
    resenha: null,
    resenhaSpoiler: false,
    nota: null,
    notaPublica: false,
    volumes: [],
    temporada: null,
    midiaId: null,
    pubStatus: null,
    link: null,
    atualizadaEm: 1_000,
    ...parcial,
  };
}

async function repoPronto() {
  const repo = criarRepositorioDeAssistindo(bancoDeTeste(), () => 10_000);
  await repo.preparar();
  return repo;
}

const DO_INDICE = {
  origem: "indice-global",
  candidatos: [
    {
      tmdbId: "94997",
      serieNomePt: "A Casa do Dragão",
      serieNomeEn: "House of the Dragon",
      serieTipo: "serie",
      temporada: 1,
      episodio: 3,
      nomePt: "Segundo de Seu Nome",
      nomeEn: "Second of His Name",
      duracaoMin: 64,
    },
  ],
};

describe("buscarCandidatosGlobais", () => {
  beforeEach(() => limparCacheDeTemporadasEmMemoria());

  const netflix = toque({
    temporada: 1,
    episodio: 3,
    tituloDoEpisodio: "Segundo de Seu Nome",
    duracaoMs: 64 * MIN,
  });

  test("Camada 2 responde: não chega ao Trakt", async () => {
    const fonte = fonteCom(() => ({ data: DO_INDICE }));
    const r = await buscarCandidatosGlobais(netflix, fonte);
    expect(r.falhou).toBe(false);
    expect(r.candidatos).toHaveLength(1);
    expect(fonte.chamadas).toEqual([
      {
        fn: "buscar-tmdb",
        corpo: {
          modo: "reversa",
          titulo: "Segundo de Seu Nome",
          temporada: 1,
          episodio: 3,
          duracaoMin: 64,
        },
      },
    ]);
  });

  test("Camada 3: Trakt sugere, o TMDB confirma o título e dá o nome em pt-BR", async () => {
    const fonte = fonteCom((fn, corpo) => {
      if (fn === "buscar-tmdb" && corpo.modo === "reversa") return { data: { candidatos: [] } };
      if (fn === "buscar-trakt") {
        return {
          data: {
            candidatos: [
              {
                tmdbId: "94997",
                showTitle: "House of the Dragon",
                season: 1,
                number: 3,
                runtime: 64,
              },
              { tmdbId: "5", showTitle: "Outra", season: 1, number: 3, runtime: 20 },
              { tmdbId: "6", showTitle: "Outra T2", season: 2, number: 3, runtime: 64 },
            ],
          },
        };
      }
      return {
        data: {
          tmdbId: "94997",
          temporada: 1,
          serie: { nomePt: "A Casa do Dragão", nomeEn: "House of the Dragon", tipo: "serie" },
          episodios: [
            { numero: 2, nomePt: "O Príncipe Rebelde", duracaoMin: 54 },
            {
              numero: 3,
              nomePt: "Segundo de Seu Nome",
              nomeEn: "Second of His Name",
              duracaoMin: 64,
            },
          ],
        },
      };
    });
    const r = await buscarCandidatosGlobais(netflix, fonte);
    expect(r).toEqual({
      falhou: false,
      candidatos: [
        {
          tmdbId: "94997",
          serieNomePt: "A Casa do Dragão",
          serieNomeEn: "House of the Dragon",
          serieTipo: "serie",
          temporada: 1,
          episodio: 3,
          nomePt: "Segundo de Seu Nome",
          nomeEn: "Second of His Name",
          duracaoMin: 64,
        },
      ],
    });
    expect(fonte.chamadas.map((c) => c.fn)).toEqual(["buscar-tmdb", "buscar-trakt", "buscar-tmdb"]);
    expect(fonte.chamadas[1]!.corpo).toEqual({
      modo: "episodio",
      titulo: "Segundo de Seu Nome",
      temporada: 1,
      episodio: 3,
    });
    expect(fonte.chamadas[2]!.corpo).toEqual({ tmdbId: "94997", temporada: 1 });
  });

  test("Camada 3 sem o campo `serie` (função antiga) usa o nome do Trakt; título que não confirma cai", async () => {
    const fonte = fonteCom((fn, corpo) => {
      if (corpo.modo === "reversa") return { data: { candidatos: [] } };
      if (fn === "buscar-trakt") {
        return {
          data: {
            candidatos: [
              { tmdbId: "1", showTitle: "Show Um", season: 1, number: 1 },
              { tmdbId: "2", showTitle: null, season: 1, number: 1 },
              { tmdbId: "3", showTitle: "Show Três", season: 1, number: 1 },
            ],
          },
        };
      }
      if (corpo.tmdbId === "3") return { error: new Error("offline") };
      return { data: { episodios: [{ numero: 1, nomePt: "A Volta", duracaoMin: 30 }] } };
    });
    const cr = toque({ streaming: "crunchyroll", tituloDoEpisodio: "A Volta" });
    const r = await buscarCandidatosGlobais(cr, fonte);
    expect(r.falhou).toBe(false);
    expect(r.candidatos).toEqual([
      expect.objectContaining({
        tmdbId: "1",
        serieNomePt: "Show Um",
        serieNomeEn: "Show Um",
        serieTipo: "serie",
      }),
    ]);
    expect(fonte.chamadas.filter((c) => c.fn === "buscar-trakt")[0]!.corpo).toEqual({
      modo: "episodio",
      titulo: "A Volta",
    });
  });

  test("sem chave no TMDB não pergunta ao Trakt; título curto não pergunta a ninguém", async () => {
    const semChave = fonteCom(() => ({ data: { semChave: true } }));
    expect(await buscarCandidatosGlobais(netflix, semChave)).toEqual({
      candidatos: [],
      falhou: false,
    });
    expect(semChave.chamadas).toHaveLength(1);

    const curta = fonteCom(() => ({ data: DO_INDICE }));
    await buscarCandidatosGlobais(toque({ tituloDoEpisodio: "!" }), curta);
    await buscarCandidatosGlobais(toque({ tituloDoEpisodio: null }), curta);
    expect(curta.chamadas).toHaveLength(0);
  });

  test("rede caída na reversa, no Trakt ou em todas as confirmações: falhou", async () => {
    const reversa = fonteCom(() => ({ error: new Error("offline") }));
    expect((await buscarCandidatosGlobais(netflix, reversa)).falhou).toBe(true);

    const trakt = fonteCom((fn) =>
      fn === "buscar-trakt" ? { error: new Error("offline") } : { data: { candidatos: [] } }
    );
    expect((await buscarCandidatosGlobais(netflix, trakt)).falhou).toBe(true);

    const confirmacao = fonteCom((fn, corpo) => {
      if (corpo.modo === "reversa") return { data: { candidatos: [] } };
      if (fn === "buscar-trakt") {
        return { data: { candidatos: [{ tmdbId: "1", season: 1, number: 3 }] } };
      }
      return { error: new Error("offline") };
    });
    expect(await buscarCandidatosGlobais(netflix, confirmacao)).toEqual({
      candidatos: [],
      falhou: true,
    });
  });
});

describe("buscarCatalogoSobDemanda — da estante ao índice global", () => {
  beforeEach(() => limparCacheDeTemporadasEmMemoria());

  test("exemplo 2 (Netflix): estante não conhece o episódio -> candidatos globais", async () => {
    const repo = await repoPronto();
    await repo.salvarTmdbObras("u1", [{ obraId: "s1", tmdbId: "100", aliases: [] }], 10_000);
    const fonte = fonteCom((_fn, corpo) => {
      if (corpo.modo === "reversa") return { data: DO_INDICE };
      return { data: { episodios: [{ numero: 3, nomePt: "Outro Episódio", duracaoMin: 50 }] } };
    });
    const leitura = toque({
      temporada: 1,
      episodio: 3,
      tituloDoEpisodio: "Segundo de Seu Nome",
      duracaoMs: 64 * MIN,
    });
    const estante = [obraCompleta({ id: "s1", name: "Outra Série" })];
    const base = casarComEstante(leitura, estante);
    const r = await buscarCatalogoSobDemanda(
      "u1",
      leitura,
      estante,
      base,
      repo,
      fonte,
      () => 10_000
    );
    expect(r.atualizouEpisodios).toBe(true);
    expect(r.falhou).toBe(false);
    expect(r.candidatosGlobais).toHaveLength(1);
    expect(avaliarCandidatosGlobais(leitura, r.candidatosGlobais!, estante)).toMatchObject({
      situacao: "fora-da-estante",
      nome: "A Casa do Dragão",
    });
  });

  test("Netflix resolvida na estante não consulta o índice global", async () => {
    const repo = await repoPronto();
    await repo.salvarTmdbObras("u1", [{ obraId: "s1", tmdbId: "100", aliases: [] }], 10_000);
    const fonte = fonteCom(() => ({
      data: { episodios: [{ numero: 4, nomePt: "A Queda", duracaoMin: 52 }] },
    }));
    const leitura = toque({ temporada: 2, episodio: 4, tituloDoEpisodio: "A Queda" });
    const estante = [obraCompleta({ id: "s1", name: "Minha Série" })];
    const r = await buscarCatalogoSobDemanda(
      "u1",
      leitura,
      estante,
      casarComEstante(leitura, estante),
      repo,
      fonte,
      () => 10_000
    );
    expect(r.candidatosGlobais).toBeNull();
    expect(fonte.chamadas.some((c) => c.corpo.modo === "reversa")).toBe(false);
  });

  test("Crunchyroll: anime na fila resolve depois do 'lendo' falhar, sem índice global", async () => {
    const repo = await repoPronto();
    await repo.salvarTmdbObras(
      "u1",
      [
        { obraId: "a1", tmdbId: "1", aliases: [] },
        { obraId: "a2", tmdbId: "2", aliases: [] },
      ],
      10_000
    );
    const fonte = fonteCom((_fn, corpo) => ({
      data: {
        episodios: [
          {
            numero: 1,
            nomePt: corpo.tmdbId === "2" ? "O Fim da Jornada" : "Nada",
            duracaoMin: 24,
          },
        ],
      },
    }));
    const leitura = toque({
      streaming: "crunchyroll",
      tituloDoEpisodio: "O Fim da Jornada",
      duracaoMs: 24 * MIN,
    });
    const estante = [
      obraCompleta({ id: "a1", name: "Lendo", tipo: "anime" }),
      obraCompleta({ id: "a2", name: "Na Fila", tipo: "anime", status: "comecar" }),
    ];
    const r = await buscarCatalogoSobDemanda(
      "u1",
      leitura,
      estante,
      casarComEstante(leitura, estante),
      repo,
      fonte,
      () => 10_000
    );
    expect(fonte.chamadas.map((c) => c.corpo.tmdbId)).toEqual(["1", "2"]);
    expect(r.candidatosGlobais).toBeNull();
    const eps = await repo.lerEpisodiosPorTmdb(["2"]);
    expect(eps.map((e) => e.tmdbId)).toEqual(["2"]);
  });

  test("Crunchyroll sem nenhum anime na estante vai direto ao índice; erro de rede marca falhou", async () => {
    const repo = await repoPronto();
    const fonte = fonteCom(() => ({ error: new Error("offline") }));
    const leitura = toque({ streaming: "crunchyroll", tituloDoEpisodio: "A Volta" });
    const r = await buscarCatalogoSobDemanda(
      "u1",
      leitura,
      [],
      casarComEstante(leitura, []),
      repo,
      fonte,
      () => 10_000
    );
    expect(r).toMatchObject({ candidatosGlobais: [], falhou: true });
  });

  test("temporada da estante com erro de rede marca falhou", async () => {
    const repo = await repoPronto();
    await repo.salvarTmdbObras("u1", [{ obraId: "s1", tmdbId: "100", aliases: [] }], 10_000);
    const fonte = fonteCom((_fn, corpo) =>
      corpo.modo === "reversa" ? { data: DO_INDICE } : { error: new Error("offline") }
    );
    const leitura = toque({ temporada: 1, episodio: 3, tituloDoEpisodio: "Segundo de Seu Nome" });
    const estante = [obraCompleta({ id: "s1", name: "Outra Série" })];
    const r = await buscarCatalogoSobDemanda(
      "u1",
      leitura,
      estante,
      casarComEstante(leitura, estante),
      repo,
      fonte,
      () => 10_000
    );
    expect(r.falhou).toBe(true);
    expect(r.candidatosGlobais).toHaveLength(1);
  });

  test("lerEpisodiosPorTmdb lê só os ids pedidos, e nada com lista vazia", async () => {
    const repo = await repoPronto();
    await repo.salvarEpisodiosTemporada(
      "1",
      1,
      [{ numero: 1, nomePt: "A", duracaoMin: 1 }],
      10_000
    );
    await repo.salvarEpisodiosTemporada(
      "2",
      1,
      [{ numero: 1, nomePt: "B", duracaoMin: 1 }],
      10_000
    );
    expect((await repo.lerEpisodiosPorTmdb(["2", "2", ""])).map((e) => e.nomePt)).toEqual(["B"]);
    expect(await repo.lerEpisodiosPorTmdb([])).toEqual([]);
    expect(await repo.lerEpisodiosCatalogo()).toHaveLength(2);
  });
});
