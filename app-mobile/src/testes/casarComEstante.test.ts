import type { Assistindo } from "@/nucleo/assistindo";
import {
  casarComEstante,
  episodioNaObra,
  gravacaoDe,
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

  it("Crunchyroll: o título casa com um filme da estante, marcado como palpite", () => {
    const r = casarComEstante(CRUNCHY_FILME, [obra("Jujutsu Kaisen Zero", { tipo: "filme" })]);
    expect(r).toMatchObject({ situacao: "casou", certeza: "titulo-do-crunchyroll" });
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
});

describe("gravacaoDe", () => {
  it("episódio adiante: avança a diferença, e pode pular episódios", () => {
    const um = casarComEstante(DISNEY_EP, [obra("Cavaleiro da Lua", { chapter: 1 })]);
    expect(gravacaoDe(um)).toEqual({
      tipo: "avancar",
      obraId: "Cavaleiro da Lua",
      quanto: 1,
      para: 2,
      rotulo: "Marcar o ep. 2",
    });
    const zero = casarComEstante(DISNEY_EP, [obra("Cavaleiro da Lua")]);
    expect(gravacaoDe(zero)).toMatchObject({
      quanto: 2,
      para: 2,
      rotulo: "Avançar para o ep. 2 (+2)",
    });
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

  it("nada a gravar: já está, sem número, fora da estante, sem nome, várias", () => {
    const casos = [
      casarComEstante(DISNEY_EP, [obra("Cavaleiro da Lua", { chapter: 4 })]),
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

describe("Fase 1", () => {
  it("Crunchyroll: o filme da estante vai para Finalizado", () => {
    const r = casarComEstante(CRUNCHY_FILME, [obra("Jujutsu Kaisen Zero", { tipo: "filme" })]);
    expect(r).toMatchObject({ avanco: { tipo: "filme", jaVisto: false } });
    expect(gravacaoDe(r)).toMatchObject({ tipo: "finalizar" });
  });

  it("série finalizada não oferece o que o + vai recusar", () => {
    const r = casarComEstante(DISNEY_EP, [
      obra("Cavaleiro da Lua", { status: "finalizado", chapter: 1 }),
    ]);
    expect(r).toMatchObject({ avanco: { tipo: "travada", em: 1 } });
    expect(gravacaoDe(r)).toBeNull();
  });

  it.each(["comecar", "em_pausa"])("obra em %s: marcar leva para Lendo", (status) => {
    const r = casarComEstante(DISNEY_EP, [obra("Cavaleiro da Lua", { status, chapter: 1 })]);
    expect(gravacaoDe(r)).toMatchObject({ promoverParaLendo: true });
  });

  it("obra em Lendo não pede promoção", () => {
    const r = casarComEstante(DISNEY_EP, [obra("Cavaleiro da Lua", { chapter: 1 })]);
    expect(gravacaoDe(r)).not.toHaveProperty("promoverParaLendo");
  });

  it.each(["Duna (Versão Estendida)", "Duna [4K]", "Duna (Dublado) (HD)", "Duna (Director's Cut)"])(
    "%s casa com Duna",
    (filme) => {
      const r = casarComEstante({ ...FILME, filme }, [obra("Duna", { tipo: "filme" })]);
      expect(r).toMatchObject({ situacao: "casou" });
    }
  );

  it("o nome exato ganha do nome sem o sufixo", () => {
    const r = casarComEstante({ ...FILME, filme: "Duna (HD)" }, [
      obra("Duna", { tipo: "filme" }),
      obra("Duna (HD)", { tipo: "filme" }),
    ]);
    expect(r).toMatchObject({ obra: { id: "Duna (HD)" } });
  });
});
