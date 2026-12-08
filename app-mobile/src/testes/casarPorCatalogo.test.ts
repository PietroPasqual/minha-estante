import type { ObraParaCasar, OQueTocou } from "@/nucleo/casarComEstante";
import {
  casarPorCatalogo,
  temporadasParaCache,
  type EpisodioCatalogo,
} from "@/nucleo/casarPorCatalogo";
import { normalizar } from "@/nucleo/tipos";
import { sincronizarCatalogoLocal } from "@/recursos/assistindo/catalogo";
import { criarRepositorioDeAssistindo, TTL_CATALOGO_MS } from "@/recursos/assistindo/repositorio";
import type { FonteDaDescoberta } from "@/recursos/descobrir/servico";
import type { Obra } from "@/recursos/estante/repositorio";
import { bancoDeTeste } from "@/testes/banco-de-teste";
import { uuidDeTeste } from "@/testes/uuid-de-teste";

const MIN = 60_000;

function obra(id: string, name: string, extra: Partial<ObraParaCasar> = {}): ObraParaCasar {
  return {
    id,
    name,
    tipo: "serie",
    status: "lendo",
    chapter: 0,
    lastChapter: null,
    temporada: null,
    volumes: [],
    midiaId: null,
    tmdbId: null,
    aliases: [],
    ...extra,
  };
}

function ep(
  tmdbId: string,
  temporada: number,
  episodio: number,
  nome: string,
  duracaoMin: number | null = 45
): EpisodioCatalogo {
  return { tmdbId, temporada, episodio, nome, nomeNorm: normalizar(nome), duracaoMin };
}

function tocou(extra: Partial<OQueTocou>): OQueTocou {
  return {
    streaming: "netflix",
    tipo: "episodio",
    filme: null,
    serie: null,
    temporada: null,
    episodio: null,
    tituloDoEpisodio: null,
    idNoStreaming: null,
    duracaoMs: 45 * MIN,
    ...extra,
  };
}

describe("casarPorCatalogo", () => {
  it("HBO Max: resolve temporada e episódio pelo título do episódio no catálogo local", () => {
    const gloria = obra("g1", "A Glória Eterna", { chapter: 2, tmdbId: "12345" });
    const episodios = [
      ep("12345", 1, 2, "O Chamado", 30),
      ep("12345", 1, 3, "Velhos Conhecidos", 30),
    ];
    const max = tocou({
      streaming: "max",
      serie: "A Glória Eterna",
      tituloDoEpisodio: "Velhos Conhecidos",
      duracaoMs: 30 * MIN,
    });

    const r = casarPorCatalogo(max, [gloria], episodios);
    expect(r).toMatchObject({
      situacao: "casou",
      obra: { id: "g1" },
      certeza: "catalogo-episodio",
      avanco: { tipo: "episodio", de: 2, para: 3 },
    });
  });

  it("HBO Max: casa por alias (Moon Knight vs Cavaleiro da Lua) e resolve episódio pelo catálogo", () => {
    const mk = obra("mk", "Cavaleiro da Lua", {
      chapter: 1,
      tmdbId: "92749",
      aliases: ["Moon Knight"],
    });
    const episodios = [ep("92749", 1, 2, "Invoque o Traje", 53)];
    const max = tocou({
      streaming: "max",
      serie: "Moon Knight",
      tituloDoEpisodio: "Invoque o Traje",
      duracaoMs: 53 * MIN,
    });

    const r = casarPorCatalogo(max, [mk], episodios);
    expect(r).toMatchObject({
      situacao: "casou",
      obra: { id: "mk" },
      certeza: "catalogo-episodio",
      avanco: { tipo: "episodio", de: 1, para: 2 },
    });
  });

  it("Netflix: encontra a série em 'lendo' por T/E + título do episódio, e faz fallback para Fila", () => {
    const sLendo = obra("s1", "Breaking Bad", { status: "lendo", chapter: 0, tmdbId: "1396" });
    const sFila = obra("s2", "Dark", { status: "comecar", chapter: 0, tmdbId: "70523" });
    const episodios = [ep("1396", 1, 1, "Piloto", 58), ep("70523", 1, 1, "Segredos", 51)];

    const rLendo = casarPorCatalogo(
      tocou({ temporada: 1, episodio: 1, tituloDoEpisodio: "Piloto", duracaoMs: 58 * MIN }),
      [sLendo, sFila],
      episodios
    );
    expect(rLendo).toMatchObject({
      situacao: "casou",
      obra: { id: "s1" },
      certeza: "catalogo-episodio",
      avanco: { tipo: "episodio", de: 0, para: 1 },
    });

    const rFila = casarPorCatalogo(
      tocou({ temporada: 1, episodio: 1, tituloDoEpisodio: "Segredos", duracaoMs: 51 * MIN }),
      [sLendo, sFila],
      episodios
    );
    expect(rFila).toMatchObject({
      situacao: "casou",
      obra: { id: "s2" },
      certeza: "catalogo-episodio",
      avanco: { tipo: "episodio", de: 0, para: 1 },
    });
  });

  it("Netflix: título genérico ('Piloto') desempata por duração (±3 min) ou devolve 'varias'", () => {
    const bb = obra("bb", "Breaking Bad", { status: "lendo", tmdbId: "1396" });
    const lost = obra("lost", "Lost", { status: "lendo", tmdbId: "4607" });
    const episodios = [ep("1396", 1, 1, "Piloto", 58), ep("4607", 1, 1, "Piloto", 42)];

    const desempatou = casarPorCatalogo(
      tocou({ temporada: 1, episodio: 1, tituloDoEpisodio: "Piloto", duracaoMs: 57 * MIN }),
      [bb, lost],
      episodios
    );
    expect(desempatou).toMatchObject({
      situacao: "casou",
      obra: { id: "bb" },
      certeza: "catalogo-episodio",
    });

    const ambiguo = casarPorCatalogo(
      tocou({ temporada: 1, episodio: 1, tituloDoEpisodio: "Piloto", duracaoMs: null }),
      [bb, lost],
      episodios
    );
    expect(ambiguo).toMatchObject({ situacao: "varias" });
  });

  it("Crunchyroll: prioriza vínculo por idNoStreaming e depois casa por catálogo com validação de duração (±3 min)", () => {
    const anime = obra("an1", "Frieren", {
      tipo: "anime",
      status: "lendo",
      chapter: 1,
      tmdbId: "209867",
    });
    const episodios = [ep("209867", 1, 2, "Não Precisava Ser Magia", 24)];

    const crunchy = tocou({
      streaming: "crunchyroll",
      tipo: null,
      tituloDoEpisodio: "Não Precisava Ser Magia",
      idNoStreaming: "GE999",
      duracaoMs: 24 * MIN,
    });

    // Pelo catálogo com duração compatível (24 min vs 24 min)
    const rCatalogo = casarPorCatalogo(crunchy, [anime], episodios);
    expect(rCatalogo).toMatchObject({
      situacao: "casou",
      obra: { id: "an1" },
      certeza: "catalogo-episodio",
      avanco: { tipo: "episodio", de: 1, para: 2 },
    });

    // Duração incompatível (40 min vs 24 min) não casa falso positivo
    const rDuracaoDiferente = casarPorCatalogo(
      { ...crunchy, duracaoMs: 40 * MIN },
      [anime],
      episodios
    );
    expect(rDuracaoDiferente).toMatchObject({ situacao: "sem-nome" });

    // Vínculo manual salvo por idNoStreaming prevalece
    const rVinculo = casarPorCatalogo(crunchy, [anime], [], {
      vinculos: [
        {
          streaming: "crunchyroll",
          chaveRemota: "id:GE999",
          obraId: "an1",
          temporada: null,
          atualizadoEm: 1_000,
        },
      ],
    });
    expect(rVinculo).toMatchObject({ situacao: "casou", obra: { id: "an1" }, certeza: "vinculo" });
  });
});

describe("temporadasParaCache", () => {
  it("usa a temporada da obra quando definida, ou o mapa de volumes (com próxima perto do fim)", () => {
    expect(temporadasParaCache({ temporada: 3, volumes: [], chapter: 2 })).toEqual([3]);
    expect(temporadasParaCache({ temporada: null, volumes: [], chapter: 5 })).toEqual([1]);
    const volumes = [
      { v: 1, de: 1, ate: 12 },
      { v: 2, de: 13, ate: 24 },
    ];
    expect(temporadasParaCache({ temporada: null, volumes, chapter: 5 })).toEqual([1]);
    expect(temporadasParaCache({ temporada: null, volumes, chapter: 11 })).toEqual([1, 2]);
  });
});

describe("sincronizarCatalogoLocal", () => {
  it("baixa aliases e episódios só de obras 'lendo' com tmdbId e respeita TTL de 7 dias", async () => {
    const banco = bancoDeTeste();
    const agora = Date.parse("2026-12-07T12:00:00.000Z");
    const repo = criarRepositorioDeAssistindo(banco, () => agora);
    await repo.preparar();

    const m1 = uuidDeTeste(1);
    const m2 = uuidDeTeste(2);

    const obras: Obra[] = [
      {
        id: "o1",
        name: "Cavaleiro da Lua",
        chapter: 1,
        lastChapter: 6,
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
        temporada: 1,
        midiaId: m1,
        pubStatus: null,
        link: null,
        atualizadaEm: 1_000,
      },
      {
        id: "o2",
        name: "Berserk",
        chapter: 100,
        lastChapter: 375,
        status: "lendo",
        tipo: "manga",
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
        midiaId: m2,
        pubStatus: null,
        link: null,
        atualizadaEm: 1_000,
      },
    ];

    const midiasMock = jest.fn(async () => ({
      data: [
        {
          id: m1,
          titulo: "Cavaleiro da Lua",
          titulo_alt: ["Moon Knight"],
          ids_externos: { tmdb: "92749" },
        },
        {
          id: m2,
          titulo: "Berserk",
          titulo_alt: [],
          ids_externos: { anilist: "30002" },
        },
      ],
      error: null,
    }));
    const invocarMock = jest.fn(async () => ({
      data: {
        tmdbId: "92749",
        temporada: 1,
        episodios: [
          { numero: 1, nome: "O Problema do Peixinho Dourado", duracaoMin: 47 },
          { numero: 2, nome: "Invoque o Traje", duracaoMin: 53 },
        ],
      },
      error: null,
    }));

    const fonte: FonteDaDescoberta = {
      rpc: jest.fn(),
      midia: jest.fn(),
      midias: midiasMock,
      invocar: invocarMock,
    };

    const r1 = await sincronizarCatalogoLocal(obras, repo, fonte, () => agora);
    expect(r1.atualizouEpisodios).toBe(true);
    expect(r1.aliases.get(m1)).toMatchObject({
      tmdbId: "92749",
      aliases: ["Cavaleiro da Lua", "Moon Knight"],
    });
    expect(invocarMock).toHaveBeenCalledTimes(1);
    expect(invocarMock).toHaveBeenCalledWith("buscar-tmdb", { tmdbId: "92749", temporada: 1 });

    const eps = await repo.lerEpisodiosCatalogo();
    expect(eps).toHaveLength(2);
    expect(eps[1]).toMatchObject({
      tmdbId: "92749",
      temporada: 1,
      episodio: 2,
      nomeNorm: "invoque o traje",
      duracaoMin: 53,
    });

    // Dentro dos 7 dias de TTL, não refaz nenhuma requisição de rede.
    const r2 = await sincronizarCatalogoLocal(obras, repo, fonte, () => agora + 24 * 3_600_000);
    expect(r2.atualizouEpisodios).toBe(false);
    expect(midiasMock).toHaveBeenCalledTimes(1);
    expect(invocarMock).toHaveBeenCalledTimes(1);

    // Depois de 7 dias, atualiza novamente.
    const r3 = await sincronizarCatalogoLocal(
      obras,
      repo,
      fonte,
      () => agora + TTL_CATALOGO_MS + 1
    );
    expect(r3.atualizouEpisodios).toBe(true);
    expect(invocarMock).toHaveBeenCalledTimes(2);

    banco.fechar();
  });
});
