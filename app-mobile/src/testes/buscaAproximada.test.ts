import { type ObraParaCasar, type OQueTocou } from "@/nucleo/casarComEstante";
import { avaliarCandidatosGlobais, type CandidatoGlobal } from "@/nucleo/casarPorCatalogo";
import { normalizar } from "@/nucleo/tipos";
import {
  buscarCandidatosGlobais,
  lerCandidatosGlobais,
  limparCacheDeTemporadasEmMemoria,
} from "@/recursos/assistindo/catalogo";
import type { FonteDaDescoberta } from "@/recursos/descobrir/servico";

// A busca APROXIMADA do índice global (ADR 0076, Fase 6): o título que a
// Netflix e o TMDB traduzem diferente. Só vale com T:E, duração batendo
// e uma série só.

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

function netflix(parcial: Partial<OQueTocou> = {}): OQueTocou {
  return {
    streaming: "netflix",
    tipo: "episodio",
    filme: null,
    serie: null,
    temporada: 1,
    episodio: 4,
    tituloDoEpisodio: "Vidas Duplas",
    idNoStreaming: null,
    duracaoMs: 50 * MIN,
    ...parcial,
  };
}

function parecido(parcial: Partial<CandidatoGlobal> = {}): CandidatoGlobal {
  return {
    tmdbId: "70523",
    serieNomePt: "Dark",
    serieNomeEn: null,
    serieTipo: "serie",
    temporada: 1,
    episodio: 4,
    nomePt: "Vidas Dúplices",
    nomeEn: "Double Lives",
    duracaoMin: 51,
    semelhanca: 0.52,
    ...parcial,
  };
}

describe("avaliarCandidatosGlobais com candidatos parecidos", () => {
  it("série fora da estante: vira o pop-up de adicionar", () => {
    expect(avaliarCandidatosGlobais(netflix(), [parecido()], [])).toEqual({
      situacao: "fora-da-estante",
      nome: "Dark",
      tipos: ["serie"],
    });
  });

  it("série na estante: casa como provável, com o motivo dito", () => {
    const dark = obra("Dark", { tmdbId: "70523", chapter: 3 });
    expect(avaliarCandidatosGlobais(netflix(), [parecido()], [dark])).toMatchObject({
      situacao: "casou",
      obra: dark,
      certeza: "catalogo-provavel",
      avanco: { tipo: "episodio", de: 3, para: 4 },
      motivoCatalogo: "Episódio de título parecido no catálogo global",
    });
  });

  it("sem duração publicada não vale", () => {
    expect(avaliarCandidatosGlobais(netflix({ duracaoMs: null }), [parecido()], []).situacao).toBe(
      "sem-nome"
    );
  });

  it("duração do candidato desconhecida ou fora de ±2 min não vale", () => {
    expect(avaliarCandidatosGlobais(netflix(), [parecido({ duracaoMin: null })], []).situacao).toBe(
      "sem-nome"
    );
    expect(avaliarCandidatosGlobais(netflix(), [parecido({ duracaoMin: 54 })], []).situacao).toBe(
      "sem-nome"
    );
  });

  it("sem temporada ou episódio (Crunchyroll) não vale", () => {
    expect(
      avaliarCandidatosGlobais(netflix({ temporada: null, episodio: null }), [parecido()], [])
        .situacao
    ).toBe("sem-nome");
  });

  it("posição diferente da publicada não vale", () => {
    expect(avaliarCandidatosGlobais(netflix(), [parecido({ episodio: 5 })], []).situacao).toBe(
      "sem-nome"
    );
  });

  it("semelhança abaixo do piso não vale", () => {
    expect(avaliarCandidatosGlobais(netflix(), [parecido({ semelhanca: 0.3 })], []).situacao).toBe(
      "sem-nome"
    );
  });

  it("título genérico nunca vale por semelhança", () => {
    expect(
      avaliarCandidatosGlobais(netflix({ tituloDoEpisodio: "Piloto" }), [parecido()], []).situacao
    ).toBe("sem-nome");
  });

  it("duas séries parecidas: não escolhe", () => {
    const r = avaliarCandidatosGlobais(
      netflix(),
      [parecido(), parecido({ tmdbId: "90669", serieNomePt: "1899", duracaoMin: 49 })],
      []
    );
    expect(r.situacao).toBe("sem-nome");
  });

  it("o exato ganha do parecido", () => {
    const exato = parecido({
      tmdbId: "111",
      serieNomePt: "Outra",
      nomePt: "Vidas Duplas",
      semelhanca: undefined,
    });
    delete (exato as Partial<CandidatoGlobal>).semelhanca;
    expect(avaliarCandidatosGlobais(netflix(), [parecido(), exato], [])).toEqual({
      situacao: "fora-da-estante",
      nome: "Outra",
      tipos: ["serie"],
    });
  });
});

describe("lerCandidatosGlobais lê a semelhança", () => {
  const base = {
    tmdbId: "70523",
    serieNomePt: "Dark",
    temporada: 1,
    episodio: 4,
    nomePt: "Vidas Dúplices",
  };
  it("presente e entre 0 e 1", () => {
    expect(lerCandidatosGlobais({ candidatos: [{ ...base, semelhanca: 0.61 }] })[0]).toMatchObject({
      semelhanca: 0.61,
    });
    expect(lerCandidatosGlobais({ candidatos: [{ ...base, semelhanca: 7 }] })[0]?.semelhanca).toBe(
      1
    );
  });
  it("ausente ou torta: candidato exato", () => {
    expect(lerCandidatosGlobais({ candidatos: [base] })[0]).not.toHaveProperty("semelhanca");
    expect(
      lerCandidatosGlobais({ candidatos: [{ ...base, semelhanca: "x" }] })[0]
    ).not.toHaveProperty("semelhanca");
  });
});

type Roteiro = (fn: string, corpo: Record<string, unknown>) => { data?: unknown; error?: unknown };

function fonteCom(roteiro: Roteiro): FonteDaDescoberta & { chamadas: string[] } {
  const chamadas: string[] = [];
  return {
    chamadas,
    rpc: async () => ({ data: null, error: null }),
    midia: async () => ({ data: null, error: null }),
    midias: async () => ({ data: [], error: null }),
    invocar: async (fn, corpo) => {
      chamadas.push(fn === "buscar-tmdb" ? `${fn}:${String(corpo.modo ?? "temporada")}` : fn);
      const r = roteiro(fn, corpo);
      return { data: r.data ?? null, error: r.error ?? null };
    },
  };
}

const APROXIMADO = {
  origem: "indice-global-aproximado",
  candidatos: [
    {
      tmdbId: "70523",
      serieNomePt: "Dark",
      serieTipo: "serie",
      temporada: 1,
      episodio: 4,
      nomePt: "Vidas Dúplices",
      duracaoMin: 51,
      semelhanca: 0.52,
    },
  ],
};

describe("buscarCandidatosGlobais com o índice só parecido", () => {
  beforeEach(() => limparCacheDeTemporadasEmMemoria());

  it("ainda pergunta ao Trakt, e devolve o parecido junto", async () => {
    const fonte = fonteCom((fn) =>
      fn === "buscar-trakt" ? { data: { candidatos: [] } } : { data: APROXIMADO }
    );
    const r = await buscarCandidatosGlobais(netflix(), fonte);
    expect(fonte.chamadas).toEqual(["buscar-tmdb:reversa", "buscar-trakt"]);
    expect(r.falhou).toBe(false);
    expect(r.candidatos).toHaveLength(1);
    expect(r.candidatos[0]).toMatchObject({ tmdbId: "70523", semelhanca: 0.52 });
  });

  it("Trakt fora do ar: o parecido basta, sem dizer que falhou", async () => {
    const fonte = fonteCom((fn) =>
      fn === "buscar-trakt" ? { error: new Error("rede") } : { data: APROXIMADO }
    );
    const r = await buscarCandidatosGlobais(netflix(), fonte);
    expect(r).toMatchObject({ falhou: false, candidatos: [{ tmdbId: "70523" }] });
  });

  it("o Trakt confirma um exato: ele vem antes do parecido", async () => {
    const fonte = fonteCom((fn, corpo) => {
      if (fn === "buscar-tmdb" && corpo.modo === "reversa") return { data: APROXIMADO };
      if (fn === "buscar-trakt") {
        return {
          data: { candidatos: [{ tmdbId: "111", showTitle: "Outra", season: 1, number: 4 }] },
        };
      }
      return {
        data: {
          serie: { nomePt: "Outra", nomeEn: null, tipo: "serie" },
          episodios: [{ numero: 4, nomePt: "Vidas Duplas", duracaoMin: 50 }],
        },
      };
    });
    const r = await buscarCandidatosGlobais(netflix(), fonte);
    expect(r.candidatos.map((c) => c.tmdbId)).toEqual(["111", "70523"]);
    expect(r.candidatos[0]).not.toHaveProperty("semelhanca");
  });
});
