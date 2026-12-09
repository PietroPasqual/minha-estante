import { casarComEstante, type ObraParaCasar, type OQueTocou } from "@/nucleo/casarComEstante";
import {
  casarPorCatalogo,
  resolverCrunchyroll,
  resolverEpisodioDaObra,
  resolverObraPorEpisodio,
  temporadasParaCache,
  type EpisodioCatalogo,
} from "@/nucleo/casarPorCatalogo";
import { normalizar } from "@/nucleo/tipos";
import { buscarCatalogoSobDemanda, sincronizarCatalogoLocal } from "@/recursos/assistindo/catalogo";
import { criarRepositorioDeAssistindo } from "@/recursos/assistindo/repositorio";
import type { FonteDaDescoberta } from "@/recursos/descobrir/servico";
import type { Obra } from "@/recursos/estante/repositorio";
import { bancoDeTeste } from "@/testes/banco-de-teste";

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
    streaming: "max",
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

describe("casarPorCatalogo — bateria obrigatória (Seção 6.1)", () => {
  test("1. HBO Max — match exato em PT-BR resolve T1:E4 com catalogo-exato", () => {
    const serie = obra("A Glória Eterna", { tmdbId: "501", chapter: 2 });
    const episodios = [ep("501", 1, 3, "O Começo", 30), ep("501", 1, 4, "Velhos Conhecidos", 30)];
    const r = casarPorCatalogo(
      toque({
        streaming: "max",
        serie: "A Glória Eterna",
        tituloDoEpisodio: "Velhos Conhecidos",
        duracaoMs: 30 * 60_000,
      }),
      [serie],
      episodios
    );
    expect(r).toMatchObject({
      situacao: "casou",
      obra: serie,
      certeza: "catalogo-exato",
      avanco: { tipo: "episodio", de: 2, para: 4 },
    });
  });

  test("2. HBO Max — match exato em EN-US resolve quando TMDB só tem título em inglês", () => {
    const serie = obra("Moon Knight", { tmdbId: "92749", chapter: 1 });
    const episodios = [
      ep("92749", 1, 1, "Episódio 1", 47, "The Goldfish Problem"),
      ep("92749", 1, 2, "Episódio 2", 53, "Summon the Suit"),
    ];
    const r = casarPorCatalogo(
      toque({
        streaming: "max",
        serie: "Moon Knight",
        tituloDoEpisodio: "Summon the Suit",
        duracaoMs: 53 * 60_000,
      }),
      [serie],
      episodios
    );
    expect(r).toMatchObject({
      situacao: "casou",
      obra: serie,
      certeza: "catalogo-exato",
      avanco: { tipo: "episodio", de: 1, para: 2 },
    });
  });

  test("3. HBO Max — tradução levemente diferente + duração resolve como catalogo-provavel", () => {
    const serie = obra("A Glória Eterna", { tmdbId: "501", chapter: 3 });
    const episodios = [ep("501", 1, 3, "Outro Caminho", 45), ep("501", 1, 4, "Velhos Amigos", 30)];
    const r = casarPorCatalogo(
      toque({
        streaming: "max",
        serie: "A Glória Eterna",
        tituloDoEpisodio: "Velhos Conhecidos",
        duracaoMs: 30 * 60_000,
      }),
      [serie],
      episodios
    );
    expect(r).toMatchObject({
      situacao: "casou",
      obra: serie,
      certeza: "catalogo-provavel",
      avanco: { tipo: "episodio", de: 3, para: 4 },
    });
  });

  test("4. HBO Max — episódio genérico 'Episódio 1' em série multi-temporada usa temporada atual como catalogo-provavel", () => {
    const serie = obra("The Last of Us", {
      tmdbId: "100088",
      chapter: 9,
      volumes: [
        { v: 1, de: 1, ate: 9 },
        { v: 2, de: 10, ate: 16 },
      ],
    });
    const episodios = [ep("100088", 2, 1, "Dias Futuros", 59)];
    const r = casarPorCatalogo(
      toque({
        streaming: "max",
        serie: "The Last of Us",
        episodio: 1,
        tituloDoEpisodio: "Episódio 1",
        duracaoMs: 60 * 60_000,
      }),
      [serie],
      episodios
    );
    expect(r).toMatchObject({
      situacao: "casou",
      obra: serie,
      certeza: "catalogo-provavel",
      avanco: { tipo: "episodio", de: 9, para: 10 },
    });
  });

  test("5. Netflix — match único entre séries em 'lendo' encontra a série certa com catalogo-exato", () => {
    const s1 = obra("Blue Box", { tmdbId: "801", status: "lendo", chapter: 1 });
    const s2 = obra("Dark", { tmdbId: "802", status: "lendo", chapter: 1 });
    const episodios = [
      ep("801", 1, 2, "Arremessador Secundário", 24),
      ep("802", 1, 2, "Mentiras", 45),
    ];
    const r = casarPorCatalogo(
      toque({
        streaming: "netflix",
        temporada: 1,
        episodio: 2,
        tituloDoEpisodio: "Arremessador Secundário",
        duracaoMs: 24 * 60_000,
      }),
      [s1, s2],
      episodios
    );
    expect(r).toMatchObject({
      situacao: "casou",
      obra: s1,
      certeza: "catalogo-exato",
      avanco: { tipo: "episodio", de: 1, para: 2 },
    });
  });

  test("6. Netflix — empate de 'Piloto' desempatado por duração (±3 min) com catalogo-exato", () => {
    const curta = obra("Comédia Curta", { tmdbId: "901", status: "lendo" });
    const longa = obra("Drama Longo", { tmdbId: "902", status: "lendo" });
    const episodios = [ep("901", 1, 1, "Piloto", 24), ep("902", 1, 1, "Piloto", 55)];
    const r = casarPorCatalogo(
      toque({
        streaming: "netflix",
        temporada: 1,
        episodio: 1,
        tituloDoEpisodio: "Piloto",
        duracaoMs: 56 * 60_000,
      }),
      [curta, longa],
      episodios
    );
    expect(r).toMatchObject({
      situacao: "casou",
      obra: longa,
      certeza: "catalogo-exato",
      avanco: { tipo: "episodio", de: 0, para: 1 },
    });
  });

  test("7. Netflix — empate de 'Piloto' com mesma duração devolve situacao: 'varias'", () => {
    const a = obra("Série A", { tmdbId: "911", status: "lendo" });
    const b = obra("Série B", { tmdbId: "912", status: "lendo" });
    const episodios = [ep("911", 1, 1, "Piloto", 45), ep("912", 1, 1, "Piloto", 46)];
    const r = casarPorCatalogo(
      toque({
        streaming: "netflix",
        temporada: 1,
        episodio: 1,
        tituloDoEpisodio: "Piloto",
        duracaoMs: 45 * 60_000,
      }),
      [a, b],
      episodios
    );
    expect(r.situacao).toBe("varias");
    if (r.situacao === "varias") {
      expect(r.obras.map((o) => o.id)).toEqual([a.id, b.id]);
    }
  });

  test("8. Netflix — ignora obras em 'finalizado' e 'dropado' (sem poluir nem empatar)", () => {
    const finalizada = obra("Série Finalizada", { tmdbId: "921", status: "finalizado" });
    const dropada = obra("Série Dropada", { tmdbId: "922", status: "dropado" });
    const lendo = obra("Série Ativa", { tmdbId: "923", status: "lendo" });
    const episodios = [
      ep("921", 1, 1, "Piloto", 45),
      ep("922", 1, 1, "Piloto", 45),
      ep("923", 1, 1, "Piloto", 45),
    ];
    const r = casarPorCatalogo(
      toque({
        streaming: "netflix",
        temporada: 1,
        episodio: 1,
        tituloDoEpisodio: "Piloto",
        duracaoMs: 45 * 60_000,
      }),
      [finalizada, dropada, lendo],
      episodios
    );
    expect(r).toMatchObject({
      situacao: "casou",
      obra: lendo,
      certeza: "catalogo-exato",
    });
  });

  test("9. Crunchyroll — anime com título em inglês no TMDB + duração compatível resolve anime e episódio", () => {
    const anime = obra("Frieren", {
      tipo: "anime",
      tmdbId: "209867",
      status: "lendo",
      chapter: 0,
    });
    const episodios = [
      ep("209867", 1, 1, "O Fim da Jornada", 28, "The Journey's End"),
      ep("209867", 1, 2, "Não Precisava Ser Magia", 24, "It Didn't Have to Be Magic"),
    ];
    const r = casarPorCatalogo(
      toque({
        streaming: "crunchyroll",
        tipo: null,
        tituloDoEpisodio: "The Journey's End",
        idNoStreaming: "GRMG8Z2ZR",
        duracaoMs: 28 * 60_000,
      }),
      [anime],
      episodios
    );
    expect(r).toMatchObject({
      situacao: "casou",
      obra: anime,
      certeza: "catalogo-exato",
      avanco: { tipo: "episodio", de: 0, para: 1 },
    });
  });

  test("10. Crunchyroll — vínculo salvo por idNoStreaming resolve imediatamente com vinculo-salvo", () => {
    const anime = obra("Jujutsu Kaisen", { tipo: "anime", status: "lendo", chapter: 4 });
    const res = resolverCrunchyroll(
      toque({
        streaming: "crunchyroll",
        tipo: null,
        tituloDoEpisodio: "Qualquer Título",
        idNoStreaming: "GYQ4MW246",
      }),
      [anime],
      [],
      [
        {
          streaming: "crunchyroll",
          chaveRemota: "id:GYQ4MW246",
          obraId: anime.id,
          temporada: 1,
          episodio: 5,
          atualizadoEm: 1_000,
        },
      ]
    );
    expect(res).toMatchObject({
      situacao: "resolvido",
      obra: anime,
      temporada: 1,
      episodio: 5,
      certeza: "vinculo-salvo",
    });
  });

  test("11. Disney+ / geral — alias de idioma (titulo_alt) casa no casarComEstante sem chamar catálogo", () => {
    const serie = obra("Moon Knight", {
      aliases: ["Cavaleiro da Lua"],
      chapter: 0,
    });
    const r = casarComEstante(
      toque({
        streaming: "disney",
        serie: "Cavaleiro da Lua",
        temporada: 1,
        episodio: 2,
        tituloDoEpisodio: "Invoque o Traje",
      }),
      [serie]
    );
    expect(r).toMatchObject({
      situacao: "casou",
      obra: serie,
      certeza: "nome",
      avanco: { tipo: "episodio", de: 0, para: 2 },
    });
  });
});

describe("casarPorCatalogo — níveis auxiliares e temporadas", () => {
  test("Nível 3b — próximo episódio esperado com duração única resolve como catalogo-provavel", () => {
    const serie = obra("Série Rara", { tmdbId: "777", chapter: 2 });
    const episodios = [
      ep("777", 1, 1, "Ep 1", 40),
      ep("777", 1, 2, "Ep 2", 42),
      ep("777", 1, 3, "Ep 3", 58),
    ];
    const r = resolverEpisodioDaObra(
      toque({
        streaming: "max",
        serie: "Série Rara",
        tituloDoEpisodio: "Título Completamente Diferente",
        duracaoMs: 58 * 60_000,
      }),
      serie,
      episodios
    );
    expect(r).toMatchObject({
      situacao: "resolvido",
      temporada: 1,
      episodio: 3,
      certeza: "catalogo-provavel",
    });
  });

  test("Netflix — tradução divergente em 'lendo' usa fallback aproximado + duração como catalogo-provavel", () => {
    const serie = obra("Dark", { tmdbId: "802", status: "lendo" });
    const episodios = [ep("802", 1, 2, "Segredos Sombrios", 45)];
    const r = resolverObraPorEpisodio(
      toque({
        streaming: "netflix",
        temporada: 1,
        episodio: 2,
        tituloDoEpisodio: "Segredos Ocultos",
        duracaoMs: 46 * 60_000,
      }),
      [serie],
      episodios
    );
    expect(r).toMatchObject({
      situacao: "resolvido",
      obra: serie,
      certeza: "catalogo-provavel",
    });
  });

  test("temporadasParaCache escolhe temporada atual e inclui a próxima perto do fim", () => {
    expect(temporadasParaCache({ temporada: 3, volumes: [], chapter: 2 })).toEqual([3]);
    expect(
      temporadasParaCache({
        temporada: null,
        volumes: [
          { v: 1, de: 1, ate: 10 },
          { v: 2, de: 11, ate: 20 },
        ],
        chapter: 4,
      })
    ).toEqual([1]);
    expect(
      temporadasParaCache({
        temporada: null,
        volumes: [
          { v: 1, de: 1, ate: 10 },
          { v: 2, de: 11, ate: 20 },
        ],
        chapter: 9,
      })
    ).toEqual([1, 2]);
  });
});

describe("sincronizarCatalogoLocal e buscarCatalogoSobDemanda", () => {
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

  test("resolve tmdbId de anime sem midiaId via buscar-tmdb uma única vez e baixa pt-BR + en-US", async () => {
    const banco = bancoDeTeste();
    const repo = criarRepositorioDeAssistindo(banco, () => 10_000);
    await repo.preparar();

    const chamadas: Record<string, unknown>[] = [];
    const fonte: FonteDaDescoberta = {
      rpc: async () => ({ data: null, error: null }),
      midia: async () => ({ data: null, error: null }),
      midias: async () => ({ data: [], error: null }),
      invocar: async (_fn, corpo) => {
        chamadas.push(corpo);
        if ("nome" in corpo) {
          return {
            data: {
              id: 209867,
              name: "Frieren e a Jornada para o Além",
              original_name: "葬送のフリーレン",
            },
            error: null,
          };
        }
        return {
          data: {
            tmdbId: "209867",
            temporada: 1,
            episodios: [
              {
                numero: 1,
                nomePt: "O Fim da Jornada",
                nomeEn: "The Journey's End",
                duracaoMin: 28,
              },
            ],
          },
          error: null,
        };
      },
    };

    const anime = obraCompleta({ id: "a1", name: "Frieren", tipo: "anime", status: "lendo" });
    const r1 = await sincronizarCatalogoLocal("u1", [anime], repo, fonte, () => 10_000);
    expect(r1.atualizouEpisodios).toBe(true);
    expect(r1.tmdbObras.get("a1")?.tmdbId).toBe("209867");

    const eps = await repo.lerEpisodiosCatalogo();
    expect(eps).toHaveLength(1);
    expect(eps[0]).toMatchObject({
      tmdbId: "209867",
      nomePt: "O Fim da Jornada",
      nomeEn: "The Journey's End",
      nomeEnNorm: "the journey s end",
      duracaoMin: 28,
    });

    // Segunda chamada dentro do TTL não chama rede novamente.
    chamadas.length = 0;
    const r2 = await sincronizarCatalogoLocal("u1", [anime], repo, fonte, () => 20_000);
    expect(r2.atualizouEpisodios).toBe(false);
    expect(chamadas).toHaveLength(0);
  });

  test("baixa também o catálogo da série em pausa (Frieren T2, dez/2026)", async () => {
    const banco = bancoDeTeste();
    const repo = criarRepositorioDeAssistindo(banco, () => 10_000);
    await repo.preparar();
    const pedidos: Record<string, unknown>[] = [];
    const fonte: FonteDaDescoberta = {
      rpc: async () => ({ data: null, error: null }),
      midia: async () => ({ data: null, error: null }),
      midias: async () => ({ data: [], error: null }),
      invocar: async (_fn, corpo) => {
        pedidos.push(corpo);
        if ("nome" in corpo) return { data: { id: 209867, name: "Frieren" }, error: null };
        return {
          data: {
            tmdbId: "209867",
            temporada: corpo.temporada,
            episodios: [{ numero: 3, nomePt: "Algum lugar de que ela gostaria", duracaoMin: 24 }],
          },
          error: null,
        };
      },
    };
    const pausada = obraCompleta({
      id: "f2",
      name: "Frieren: Beyond Journey's End Season 2",
      tipo: "anime",
      status: "em_pausa",
      chapter: 2,
      temporada: 2,
    });
    const naFila = obraCompleta({ id: "c1", name: "Outro", tipo: "anime", status: "comecar" });
    const r = await sincronizarCatalogoLocal("u1", [pausada, naFila], repo, fonte, () => 10_000);
    expect(r.tmdbObras.get("f2")?.tmdbId).toBe("209867");
    expect(r.tmdbObras.has("c1")).toBe(false);
    expect(pedidos).toContainEqual({ tmdbId: "209867", temporada: 2 });
    expect(await repo.lerEpisodiosCatalogo()).toContainEqual(
      expect.objectContaining({ temporada: 2, episodio: 3 })
    );
  });

  // O caso real de dez/2026: o app antigo pesquisou "Frieren: Beyond
  // Journey’s End Season 2", não achou e guardou o "não achei". O app novo
  // pesquisa sem o "Season 2" — e o "não achei" antigo não pode valer.
  test("Frieren T2 na Crunchyroll, com o 'não achei' do app antigo guardado", async () => {
    const banco = bancoDeTeste();
    const agora = 50 * 3_600_000;
    const repo = criarRepositorioDeAssistindo(banco, () => agora);
    await repo.preparar();
    // Gravado uma hora antes, sem o termo (a coluna não existia).
    await repo.salvarTmdbObras(
      "u1",
      [{ obraId: "f2", tmdbId: null, aliases: [] }],
      agora - 3_600_000
    );

    const pesquisados: unknown[] = [];
    const fonte: FonteDaDescoberta = {
      rpc: async () => ({ data: { candidatos: [] }, error: null }),
      midia: async () => ({ data: null, error: null }),
      midias: async () => ({ data: [], error: null }),
      invocar: async (_fn, corpo) => {
        if ("nome" in corpo) {
          pesquisados.push(corpo.nome);
          return corpo.nome === "Frieren: Beyond Journey’s End"
            ? { data: { id: 209867, name: "Frieren e a Jornada para o Além" }, error: null }
            : { data: { vazio: true }, error: null };
        }
        if (corpo.tmdbId === "209867" && corpo.temporada === 1) {
          return {
            data: {
              tmdbId: "209867",
              temporada: 1,
              episodios: [
                { numero: 28, nomePt: "O fim da aventura", duracaoMin: 24 },
                { numero: 31, nomePt: "Algum lugar de que ela gostaria", duracaoMin: 23 },
              ],
            },
            error: null,
          };
        }
        return {
          data: { tmdbId: corpo.tmdbId, temporada: corpo.temporada, episodios: [] },
          error: null,
        };
      },
    };

    const t1 = obraCompleta({
      id: "f1",
      name: "Frieren: Beyond Journey’s End",
      tipo: "anime",
      status: "finalizado",
      chapter: 28,
      lastChapter: 28,
      temporada: 1,
    });
    const t2 = obraCompleta({
      id: "f2",
      name: "Frieren: Beyond Journey’s End Season 2",
      tipo: "anime",
      status: "lendo",
      chapter: 2,
      lastChapter: 10,
      temporada: 2,
    });
    const obras = [t1, t2];
    const a: OQueTocou = {
      streaming: "crunchyroll",
      tipo: null,
      filme: null,
      serie: null,
      temporada: null,
      episodio: null,
      tituloDoEpisodio: "Algum lugar de que ela gostaria",
      idNoStreaming: "GR00000000PTBR",
      duracaoMs: 24 * 60_000,
    };
    const base = casarComEstante(a, obras);
    const res = await buscarCatalogoSobDemanda("u1", a, obras, base, repo, fonte, () => agora);

    expect(pesquisados).toEqual(["Frieren: Beyond Journey’s End"]);
    expect(res.tmdbObras.get("f2")?.tmdbId).toBe("209867");

    // O que a tela casa depois, com a estante inteira e o catálogo baixado.
    const enriquecidas = obras.map((o) => ({
      ...o,
      tmdbId: res.tmdbObras.get(o.id)?.tmdbId ?? null,
    }));
    expect(casarPorCatalogo(a, enriquecidas, await repo.lerEpisodiosCatalogo())).toMatchObject({
      situacao: "casou",
      obra: { id: "f2" },
      avanco: { tipo: "episodio", de: 2, para: 3 },
    });

    // O "não achei" com o termo de hoje vale: não pesquisa de novo.
    await repo.salvarTmdbObras(
      "u1",
      [{ obraId: "x", tmdbId: null, aliases: [], termo: "Sem Catálogo" }],
      agora - 3_600_000
    );
    pesquisados.length = 0;
    await sincronizarCatalogoLocal(
      "u1",
      [obraCompleta({ id: "x", name: "Sem Catálogo", tipo: "anime", status: "lendo" })],
      repo,
      fonte,
      () => agora
    );
    expect(pesquisados).toEqual([]);
  });

  test("buscarCatalogoSobDemanda expande para a próxima temporada na HBO Max e para assim que acha", async () => {
    const banco = bancoDeTeste();
    const repo = criarRepositorioDeAssistindo(banco, () => 10_000);
    await repo.preparar();
    await repo.salvarTmdbObras("u1", [{ obraId: "s1", tmdbId: "501", aliases: [] }], 10_000);

    const temporadasChamadas: number[] = [];
    const fonte: FonteDaDescoberta = {
      rpc: async () => ({ data: null, error: null }),
      midia: async () => ({ data: null, error: null }),
      midias: async () => ({ data: [], error: null }),
      invocar: async (_fn, corpo) => {
        const t = Number(corpo.temporada);
        temporadasChamadas.push(t);
        if (t === 1) {
          return {
            data: { episodios: [{ numero: 1, nomePt: "Início", duracaoMin: 40 }] },
            error: null,
          };
        }
        return {
          data: { episodios: [{ numero: 2, nomePt: "O Retorno", duracaoMin: 42 }] },
          error: null,
        };
      },
    };

    const serie = obraCompleta({
      id: "s1",
      name: "Série Multi",
      volumes: [
        { v: 1, de: 1, ate: 10 },
        { v: 2, de: 11, ate: 20 },
        { v: 3, de: 21, ate: 30 },
      ],
      chapter: 2,
    });
    const leitura = toque({
      streaming: "max",
      serie: "Série Multi",
      tituloDoEpisodio: "O Retorno",
      duracaoMs: 42 * 60_000,
    });
    const base = casarComEstante(leitura, [serie]);
    expect(base.situacao).toBe("casou");

    const res = await buscarCatalogoSobDemanda(
      "u1",
      leitura,
      [serie],
      base,
      repo,
      fonte,
      () => 10_000
    );
    expect(res.atualizouEpisodios).toBe(true);
    // Buscou T1, não achou, buscou T2, achou e parou antes de T3!
    expect(temporadasChamadas).toEqual([1, 2]);
  });

  test("temporadasParaCache não pede temporada além do mapa e ignora temporada fixa em obra multi-temporada", () => {
    const mapa7 = Array.from({ length: 7 }, (_, i) => ({
      v: i + 1,
      de: i * 20 + 1,
      ate: (i + 1) * 20,
    }));
    // Na última temporada (T7 ep. 139), não pede T8 inexistente
    expect(temporadasParaCache({ temporada: null, volumes: mapa7, chapter: 139 })).toEqual([7]);
    // Com temporada: 1 por engano mas mapa de 7 temporadas e ep. 105 (T6), busca T6
    expect(temporadasParaCache({ temporada: 1, volumes: mapa7, chapter: 105 })).toEqual([6]);
  });

  test("economia HBO Max: não chama TMDB sem título/duração, nem em conflito de temporada fixa, e limita varredura a 2 temporadas", async () => {
    const { limparCacheDeTemporadasEmMemoria, podeBuscarEpisodioNoCatalogo } = jest.requireActual<
      typeof import("@/recursos/assistindo/catalogo")
    >("@/recursos/assistindo/catalogo");
    limparCacheDeTemporadasEmMemoria();

    const banco = bancoDeTeste();
    const repo = criarRepositorioDeAssistindo(banco, () => 10_000);
    await repo.preparar();
    await repo.salvarTmdbObras("u1", [{ obraId: "s1", tmdbId: "888", aliases: [] }], 10_000);

    const chamadas: number[] = [];
    const fonte: FonteDaDescoberta = {
      rpc: async () => ({ data: null, error: null }),
      midia: async () => ({ data: null, error: null }),
      midias: async () => ({ data: [], error: null }),
      invocar: async (_fn, corpo) => {
        chamadas.push(Number(corpo.temporada));
        return { data: { episodios: [] }, error: null };
      },
    };

    const serieLonga = obraCompleta({
      id: "s1",
      name: "Série Longa",
      chapter: 5,
      volumes: Array.from({ length: 12 }, (_, i) => ({
        v: i + 1,
        de: i * 10 + 1,
        ate: (i + 1) * 10,
      })),
    });

    // 1) Sem título nem duração (trailer/preview na HBO Max): 0 chamadas
    const trailer = toque({
      streaming: "max",
      serie: "Série Longa",
      tituloDoEpisodio: null,
      duracaoMs: null,
    });
    const baseTrailer = casarComEstante(trailer, [serieLonga]);
    expect(podeBuscarEpisodioNoCatalogo(trailer, baseTrailer)).toBe(false);
    await buscarCatalogoSobDemanda(
      "u1",
      trailer,
      [serieLonga],
      baseTrailer,
      repo,
      fonte,
      () => 10_000
    );
    expect(chamadas).toEqual([]);

    // 2) Conflito de temporada fixa (obra T1 sem mapa, streaming T2E1): 0 chamadas
    const obraT1 = obraCompleta({ id: "s2", name: "Obra T1", temporada: 1, volumes: [] });
    const t2 = toque({ streaming: "disney", serie: "Obra T1", temporada: 2, episodio: 1 });
    const baseT1 = casarComEstante(t2, [obraT1]);
    expect(podeBuscarEpisodioNoCatalogo(t2, baseT1)).toBe(false);
    await buscarCatalogoSobDemanda("u1", t2, [obraT1], baseT1, repo, fonte, () => 10_000);
    expect(chamadas).toEqual([]);

    // 3) HBO Max com título que não bate: limita a 2 temporadas (e cacheia resposta vazia)
    const especial = toque({
      streaming: "max",
      serie: "Série Longa",
      tituloDoEpisodio: "Especial de Natal",
    });
    const baseEspecial = casarComEstante(especial, [serieLonga]);
    await buscarCatalogoSobDemanda(
      "u1",
      especial,
      [serieLonga],
      baseEspecial,
      repo,
      fonte,
      () => 10_000
    );
    expect(chamadas).toEqual([1, 2]);

    // 4) Segunda tentativa logo depois: T1 e T2 estão no cache negativo de 24h → 0 chamadas ao TMDB
    chamadas.length = 0;
    await buscarCatalogoSobDemanda(
      "u1",
      especial,
      [serieLonga],
      baseEspecial,
      repo,
      fonte,
      () => 20_000
    );
    expect(chamadas).toEqual([]);
  });
});
