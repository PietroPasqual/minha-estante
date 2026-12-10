import type { Assistindo } from "@/nucleo/assistindo";
import {
  avancoDe,
  casarComEstante,
  episodioNaObra,
  gravacaoDe,
  normalizarTituloStreaming,
  type ObraParaCasar,
} from "@/nucleo/casarComEstante";

function obra(name: string, extra: Partial<ObraParaCasar> = {}): ObraParaCasar {
  return {
    id: name,
    name,
    tipo: "serie",
    status: "lendo",
    chapter: 0,
    lastChapter: null,
    temporada: null,
    volumes: [],
    ...extra,
  };
}

function tocando(extra: Partial<Assistindo>): Assistindo {
  return {
    streaming: "disney",
    estado: "tocando",
    tipo: "episodio",
    filme: null,
    serie: null,
    temporada: null,
    episodio: null,
    tituloDoEpisodio: null,
    posicaoMs: 0,
    duracaoMs: 3_000_000,
    fracao: 0,
    idNoStreaming: null,
    velocidade: 1,
    agoraMs: 0,
    arteUri: null,
    ...extra,
  };
}

// Como os apps publicaram de verdade (ver assistindo.test.ts).
const DISNEY_EP = tocando({
  serie: "Cavaleiro da Lua",
  temporada: 1,
  episodio: 2,
  tituloDoEpisodio: "Invoque o Traje",
});
const MAX_EP = tocando({
  streaming: "max",
  serie: "A Glória Eterna",
  tituloDoEpisodio: "Velhos Conhecidos",
});
const NETFLIX_EP = tocando({
  streaming: "netflix",
  temporada: 1,
  episodio: 1,
  tituloDoEpisodio: "Piloto",
});
const FILME = tocando({ streaming: "max", tipo: "filme", filme: "Duna" });
const CRUNCHY_EP = tocando({
  streaming: "crunchyroll",
  tipo: null,
  tituloDoEpisodio: "Gerente Oji e as coisas fofinhas",
});
const CRUNCHY_FILME = tocando({
  streaming: "crunchyroll",
  tipo: null,
  tituloDoEpisodio: "JUJUTSU KAISEN ZERO",
});

describe("casarComEstante", () => {
  it("episódio com a série: casa pelo nome, sem acento nem caixa", () => {
    const r = casarComEstante(DISNEY_EP, [obra("cavaleiro da lua", { chapter: 1 })]);
    expect(r).toMatchObject({
      situacao: "casou",
      certeza: "nome",
      avanco: { tipo: "episodio", de: 1, para: 2 },
    });
  });

  it("o mesmo nome em outro tipo não casa (o mangá não é o anime)", () => {
    const r = casarComEstante(DISNEY_EP, [obra("Cavaleiro da Lua", { tipo: "manga" })]);
    expect(r).toMatchObject({ situacao: "fora-da-estante", nome: "Cavaleiro da Lua" });
  });

  it("já está no episódio ou depois: nada muda", () => {
    const r = casarComEstante(DISNEY_EP, [obra("Cavaleiro da Lua", { chapter: 4 })]);
    expect(r).toMatchObject({ situacao: "casou", avanco: { tipo: "ja-esta", em: 4 } });
  });

  it("série com status finalizado fica travada e não gera botão de avançar", () => {
    const r = casarComEstante(DISNEY_EP, [
      obra("Cavaleiro da Lua", { chapter: 1, status: "finalizado" }),
    ]);
    expect(r).toMatchObject({
      situacao: "casou",
      avanco: { tipo: "travada", em: 1 },
    });
    expect(gravacaoDe(r)).toBeNull();
  });

  it("HBO Max: casa a série, mas sem número não diz o episódio", () => {
    const r = casarComEstante(MAX_EP, [obra("A Glória Eterna")]);
    expect(r).toMatchObject({ situacao: "casou", avanco: { tipo: "sem-numero" } });
  });

  it("Netflix sem a série: não casa, fica para o catálogo", () => {
    const r = casarComEstante(NETFLIX_EP, [obra("Piloto")]);
    expect(r).toEqual({ situacao: "sem-nome", motivo: "a Netflix não publica o nome da série" });
  });

  it("filme: casa entre os filmes e diz se já foi visto", () => {
    expect(casarComEstante(FILME, [obra("Duna", { tipo: "filme" })])).toMatchObject({
      situacao: "casou",
      avanco: { tipo: "filme", jaVisto: false },
    });
    expect(
      casarComEstante(FILME, [obra("Duna", { tipo: "filme", status: "finalizado" })])
    ).toMatchObject({ avanco: { tipo: "filme", jaVisto: true } });
    expect(casarComEstante(FILME, [obra("Duna", { tipo: "serie" })])).toMatchObject({
      situacao: "fora-da-estante",
      tipos: ["filme"],
    });
  });

  it("título com sufixos de catálogo ('Duna (Versão Estendida)', Dublado, 4K) casa com 'Duna'", () => {
    expect(normalizarTituloStreaming("Duna (Versão Estendida)")).toBe("duna");
    expect(normalizarTituloStreaming("Blade Runner (Director's Cut) [4K]")).toBe("blade runner");
    expect(normalizarTituloStreaming("Naruto (Dublado)")).toBe("naruto");
    expect(normalizarTituloStreaming("Evangelion (1995)")).toBe("evangelion 1995");

    const estendido = tocando({
      streaming: "max",
      tipo: "filme",
      filme: "Duna (Versão Estendida)",
    });
    expect(casarComEstante(estendido, [obra("Duna", { tipo: "filme" })])).toMatchObject({
      situacao: "casou",
      avanco: { tipo: "filme", jaVisto: false },
    });
  });

  it("Crunchyroll: o título casa com um filme da estante e permite finalizar", () => {
    const r = casarComEstante(CRUNCHY_FILME, [obra("Jujutsu Kaisen Zero", { tipo: "filme" })]);
    expect(r).toMatchObject({
      situacao: "casou",
      certeza: "titulo-do-crunchyroll",
      avanco: { tipo: "filme", jaVisto: false },
    });
    expect(gravacaoDe(r)).toEqual({
      tipo: "finalizar",
      obraId: "Jujutsu Kaisen Zero",
      rotulo: "Marcar como visto",
    });
  });

  it("Crunchyroll: o título de um episódio não vira 'fora da estante'", () => {
    expect(casarComEstante(CRUNCHY_EP, [])).toEqual({
      situacao: "sem-nome",
      motivo: "o Crunchyroll não publica o nome do anime",
    });
  });

  it("duas entradas do mesmo nome: a da temporada que toca ganha", () => {
    const t1 = obra("Cavaleiro da Lua", { id: "t1", temporada: 1 });
    const t2 = obra("Cavaleiro da Lua", { id: "t2", temporada: 2 });
    const r = casarComEstante(DISNEY_EP, [t2, t1]);
    expect(r).toMatchObject({ situacao: "casou", obra: { id: "t1" } });
  });

  it("duas entradas sem como escolher: devolve as duas", () => {
    const r = casarComEstante(DISNEY_EP, [
      obra("Cavaleiro da Lua", { id: "a" }),
      obra("Cavaleiro da Lua", { id: "b", tipo: "anime" }),
    ]);
    expect(r).toMatchObject({ situacao: "varias" });
  });
});

describe("episodioNaObra", () => {
  it("obra que é uma temporada conta de 1", () => {
    expect(episodioNaObra({ temporada: 2, volumes: [] }, 2, 3)).toBe(3);
    expect(episodioNaObra({ temporada: 2, volumes: [] }, 1, 3)).toBeNull();
  });

  it("obra corrida usa o mapa das temporadas", () => {
    const volumes = [
      { v: 1, de: 1, ate: 12 },
      { v: 2, de: 13, ate: 24 },
    ];
    expect(episodioNaObra({ temporada: null, volumes }, 2, 3)).toBe(15);
    expect(episodioNaObra({ temporada: null, volumes }, 1, 3)).toBe(3);
    expect(episodioNaObra({ temporada: null, volumes: [] }, 2, 3)).toBeNull();
    expect(episodioNaObra({ temporada: null, volumes: [] }, null, 7)).toBe(7);
  });

  it("mapa multi-temporada prevalece sobre temporada fixa preenchida por engano (inclusive T11+)", () => {
    const dozeTemporadas = Array.from({ length: 12 }, (_, i) => ({
      v: i + 1,
      de: i * 10 + 1,
      ate: (i + 1) * 10,
    }));
    expect(episodioNaObra({ temporada: 1, volumes: dozeTemporadas }, 2, 3)).toBe(13);
    expect(episodioNaObra({ temporada: 1, volumes: dozeTemporadas }, 12, 5)).toBe(115);

    const avancoT2 = avancoDe(
      tocando({ serie: "Série Longa", temporada: 2, episodio: 3 }),
      obra("Série Longa", { temporada: 1, chapter: 8, volumes: dozeTemporadas })
    );
    expect(avancoT2).toEqual({ tipo: "episodio", de: 8, para: 13 });

    const bloqueioFixa = avancoDe(
      tocando({ serie: "Série Curta", temporada: 2, episodio: 1 }),
      obra("Série Curta", { temporada: 1, chapter: 8, volumes: [] })
    );
    expect(bloqueioFixa).toMatchObject({ tipo: "sem-numero", razao: "temporada-fixa" });

    const bloqueioSemMapa = avancoDe(
      tocando({ serie: "Série Sem Mapa", temporada: 2, episodio: 1 }),
      obra("Série Sem Mapa", { temporada: null, chapter: 8, volumes: [] })
    );
    expect(bloqueioSemMapa).toMatchObject({ tipo: "sem-numero", razao: "sem-mapa" });
  });
});

describe("gravacaoDe", () => {
  it("episódio adiante: avança a diferença e explicita quando pula episódios", () => {
    const um = casarComEstante(DISNEY_EP, [obra("Cavaleiro da Lua", { chapter: 1 })]);
    expect(gravacaoDe(um)).toEqual({
      tipo: "avancar",
      obraId: "Cavaleiro da Lua",
      quanto: 1,
      para: 2,
      rotulo: "Marcar o ep. 2",
    });
    const zero = casarComEstante(DISNEY_EP, [obra("Cavaleiro da Lua")]);
    expect(gravacaoDe(zero)).toEqual({
      tipo: "avancar",
      obraId: "Cavaleiro da Lua",
      quanto: 2,
      para: 2,
      rotulo: "Avançar para o ep. 2 (+2)",
    });
  });

  it("série em Fila ou Em pausa promove status para Lendo ao marcar", () => {
    const naFila = casarComEstante(DISNEY_EP, [
      obra("Cavaleiro da Lua", { chapter: 1, status: "comecar" }),
    ]);
    expect(gravacaoDe(naFila)).toEqual({
      tipo: "avancar",
      obraId: "Cavaleiro da Lua",
      quanto: 1,
      para: 2,
      rotulo: "Marcar o ep. 2",
      promoverParaLendo: true,
    });

    const pausada = casarComEstante(DISNEY_EP, [
      obra("Cavaleiro da Lua", { chapter: 1, status: "em_pausa" }),
    ]);
    expect(gravacaoDe(pausada)).toMatchObject({ promoverParaLendo: true });
  });

  it("filme não visto vai para Finalizado; o já visto não grava", () => {
    expect(gravacaoDe(casarComEstante(FILME, [obra("Duna", { tipo: "filme" })]))).toEqual({
      tipo: "finalizar",
      obraId: "Duna",
      rotulo: "Marcar como visto",
    });
    const visto = casarComEstante(FILME, [obra("Duna", { tipo: "filme", status: "finalizado" })]);
    expect(gravacaoDe(visto)).toBeNull();
  });

  it("nada a gravar: já está, travada, sem número, fora da estante, sem nome, várias", () => {
    const casos = [
      casarComEstante(DISNEY_EP, [obra("Cavaleiro da Lua", { chapter: 4 })]),
      casarComEstante(DISNEY_EP, [obra("Cavaleiro da Lua", { chapter: 1, status: "finalizado" })]),
      casarComEstante(MAX_EP, [obra("A Glória Eterna")]),
      casarComEstante(DISNEY_EP, []),
      casarComEstante(NETFLIX_EP, []),
      casarComEstante(DISNEY_EP, [
        obra("Cavaleiro da Lua", { id: "a" }),
        obra("Cavaleiro da Lua", { id: "b", tipo: "anime" }),
      ]),
    ];
    for (const c of casos) expect(gravacaoDe(c)).toBeNull();
  });
});

describe("vínculos manuais, sessão anterior e aliases", () => {
  it("casa por alias quando o streaming publica o título em outro idioma", () => {
    const moonKnight = tocando({
      serie: "Moon Knight",
      temporada: 1,
      episodio: 2,
    });
    const r = casarComEstante(moonKnight, [
      obra("Cavaleiro da Lua", { chapter: 1, aliases: ["Moon Knight"] }),
    ]);
    expect(r).toMatchObject({
      situacao: "casou",
      certeza: "nome",
      avanco: { tipo: "episodio", de: 1, para: 2 },
    });
  });

  it("casa por vínculo salvo (Netflix/Crunchyroll) e pré-sugere episódio seguinte em até 60 min", () => {
    const { chaveDeSequencia, chaveRemotaDe } = jest.requireActual<
      typeof import("@/nucleo/casarComEstante")
    >("@/nucleo/casarComEstante");

    expect(chaveRemotaDe(NETFLIX_EP)).toBe("ep:T1:E1:piloto");
    expect(chaveRemotaDe({ ...CRUNCHY_EP, idNoStreaming: "GE1" })).toBe("id:GE1");
    expect(chaveRemotaDe(CRUNCHY_EP)).toBe("titulo:gerente oji e as coisas fofinhas");
    expect(chaveRemotaDe(FILME)).toBe("filme:duna");
    expect(chaveRemotaDe(DISNEY_EP)).toBe("serie:cavaleiro da lua");
    expect(
      chaveRemotaDe(
        tocando({ streaming: "netflix", temporada: 1, episodio: 3, tituloDoEpisodio: null })
      )
    ).toBe("te:T1:E3");
    expect(
      chaveRemotaDe(
        tocando({ streaming: "netflix", temporada: null, episodio: null, tituloDoEpisodio: null })
      )
    ).toBeNull();

    const round6 = obra("Round 6", { id: "r6", chapter: 0 });
    const t0 = 1_000_000;
    const vinculos = [
      {
        streaming: "netflix" as const,
        chaveRemota: chaveRemotaDe(NETFLIX_EP)!,
        obraId: "r6",
        temporada: 1,
        atualizadoEm: t0,
      },
      {
        streaming: "netflix" as const,
        chaveRemota: chaveDeSequencia(1, 1),
        obraId: "r6",
        temporada: 1,
        atualizadoEm: t0,
      },
    ];

    const rDireto = casarComEstante(NETFLIX_EP, [round6], { vinculos, agora: t0 });
    expect(rDireto).toMatchObject({
      situacao: "casou",
      certeza: "vinculo",
      avanco: { tipo: "episodio", de: 0, para: 1 },
    });

    const ep2 = tocando({
      streaming: "netflix",
      temporada: 1,
      episodio: 2,
      tituloDoEpisodio: "Inferno",
    });
    const rSeq = casarComEstante(ep2, [{ ...round6, chapter: 1 }], {
      vinculos,
      agora: t0 + 45 * 60_000,
    });
    expect(rSeq).toMatchObject({
      situacao: "casou",
      certeza: "sessao-anterior",
      avanco: { tipo: "episodio", de: 1, para: 2 },
    });

    // Passados mais de 60 minutos, não sugere a sessão antiga.
    const rExpirado = casarComEstante(ep2, [{ ...round6, chapter: 1 }], {
      vinculos,
      agora: t0 + 61 * 60_000,
    });
    expect(rExpirado).toMatchObject({ situacao: "sem-nome" });
  });
});
