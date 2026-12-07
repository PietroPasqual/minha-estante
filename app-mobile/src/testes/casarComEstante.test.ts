import type { Assistindo } from "@/nucleo/assistindo";
import {
  candidatosDoEpisodio,
  casarCom,
  casarComEstante,
  chaveDoEpisodio,
  conferirEpisodio,
  episodioNaObra,
  episodioSemSerie,
  gravacaoDe,
  resolverEpisodio,
  temporadaParaConferir,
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
    expect(gravacaoDe(zero)).toMatchObject({ quanto: 2, para: 2 });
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

// ---------- o episódio sem a série (Netflix, Crunchyroll) ----------
const STRANGER = obra("Stranger Things", { id: "st", chapter: 2 });
const DARK = obra("Dark", { id: "dark", chapter: 0 });
const PAUSADA = obra("The Crown", { id: "crown", status: "pausado", chapter: 3 });
const MANGA = obra("Frieren", { id: "frieren-manga", tipo: "manga", chapter: 50 });
const NETFLIX_T1E3 = tocando({
  streaming: "netflix",
  temporada: 1,
  episodio: 3,
  tituloDoEpisodio: "Capítulo Três: O Sapinho",
});
const LISTA_ST = [
  { numero: 1, nomes: ["Capítulo Um: O Desaparecimento de Will Byers"] },
  { numero: 2, nomes: ["Capítulo Dois: A Estranha da Rua Maple"] },
  { numero: 3, nomes: ["Capítulo Três: O Sapinho", "Chapter Three: Holly, Jolly"] },
];

describe("episodioSemSerie", () => {
  it("Netflix: o título, a temporada e o número", () => {
    expect(episodioSemSerie(NETFLIX_T1E3)).toEqual({
      titulo: "Capítulo Três: O Sapinho",
      temporada: 1,
      episodio: 3,
    });
  });
  it("Crunchyroll: só o título", () => {
    expect(episodioSemSerie(CRUNCHY_EP)).toMatchObject({ temporada: null, episodio: null });
  });
  it("com a série, filme ou sem título não há o que procurar", () => {
    expect(episodioSemSerie(DISNEY_EP)).toBeNull();
    expect(episodioSemSerie(FILME)).toBeNull();
    expect(episodioSemSerie(tocando({ streaming: "netflix", episodio: 2 }))).toBeNull();
  });
});

describe("temporadaParaConferir", () => {
  const p = { titulo: "x", temporada: null, episodio: null };
  it("a do app manda", () => {
    expect(temporadaParaConferir(STRANGER, { ...p, temporada: 2 })).toBe(2);
  });
  it("sem ela: a da obra, a do próximo episódio no mapa, ou a primeira", () => {
    expect(temporadaParaConferir(obra("A", { temporada: 3 }), p)).toBe(3);
    const mapa = [
      { v: 1, de: 1, ate: 8 },
      { v: 2, de: 9, ate: 17 },
    ];
    expect(temporadaParaConferir(obra("A", { chapter: 8, volumes: mapa }), p)).toBe(2);
    expect(temporadaParaConferir(obra("A", { chapter: 4 }), p)).toBe(1);
  });
});

describe("candidatosDoEpisodio", () => {
  const p = episodioSemSerie(NETFLIX_T1E3)!;
  it("só série, anime e dorama que você está vendo", () => {
    const ids = candidatosDoEpisodio(p, [STRANGER, DARK, PAUSADA, MANGA], []).map((o) => o.id);
    expect(ids).toEqual(["st", "dark"]);
  });
  it("as lembradas primeiro, depois a que está no episódio de antes", () => {
    const outra = obra("Outra", { id: "outra" });
    const ids = candidatosDoEpisodio(p, [outra, DARK, STRANGER, PAUSADA], ["crown"]).map(
      (o) => o.id
    );
    // The Crown está pausada, mas foi escolhida antes: é conferida primeiro.
    expect(ids).toEqual(["crown", "st", "outra", "dark"]);
  });
  it("respeita o limite", () => {
    const muitas = Array.from({ length: 20 }, (_, i) => obra(`S${i}`, { id: `s${i}` }));
    expect(candidatosDoEpisodio(p, muitas, [], 8)).toHaveLength(8);
  });
});

describe("conferirEpisodio", () => {
  const p = episodioSemSerie(NETFLIX_T1E3)!;
  it("o número e o título batendo juntos (sem acento nem caixa, em qualquer idioma)", () => {
    expect(conferirEpisodio(LISTA_ST, p)).toEqual({ tipo: "bate", episodio: 3 });
    expect(conferirEpisodio(LISTA_ST, { ...p, titulo: "chapter three - holly jolly" })).toEqual({
      tipo: "bate",
      episodio: 3,
    });
  });
  it("o título certo no número errado não bate", () => {
    expect(conferirEpisodio(LISTA_ST, { ...p, episodio: 2 })).toEqual({ tipo: "nao-bate" });
  });
  it("sem o número, o título aponta o episódio — se for um só", () => {
    const semNumero = { ...p, temporada: null, episodio: null };
    expect(conferirEpisodio(LISTA_ST, semNumero)).toEqual({ tipo: "bate", episodio: 3 });
    const repetido = [...LISTA_ST, { numero: 9, nomes: ["Capítulo Três: O Sapinho"] }];
    expect(conferirEpisodio(repetido, semNumero)).toEqual({ tipo: "nao-bate" });
  });
  it("sem a lista não há como saber; a temporada que não existe não é esta", () => {
    expect(conferirEpisodio(null, p)).toEqual({ tipo: "sem-como-saber" });
    expect(conferirEpisodio([], p)).toEqual({ tipo: "nao-bate" });
  });
});

describe("casarCom", () => {
  it("o número achado no catálogo entra no lugar do que o app não publicou", () => {
    const c = casarCom(
      CRUNCHY_EP,
      obra("Frieren", { tipo: "anime", chapter: 4 }),
      "titulo-do-episodio",
      {
        temporada: 1,
        episodio: 6,
      }
    );
    expect(c).toMatchObject({
      situacao: "casou",
      certeza: "titulo-do-episodio",
      avanco: { tipo: "episodio", de: 4, para: 6 },
    });
  });
});

describe("resolverEpisodio", () => {
  const obras = [STRANGER, DARK, PAUSADA];
  it("com a série publicada, é o casamento de sempre", () => {
    const r = resolverEpisodio(DISNEY_EP, obras, {});
    expect(r.etapa).toBe("pronto");
    expect(r.procurado).toBeNull();
  });
  it("enquanto o catálogo confere: procurando", () => {
    expect(resolverEpisodio(NETFLIX_T1E3, obras, {}).etapa).toBe("procurando");
    expect(resolverEpisodio(NETFLIX_T1E3, obras, { procura: { tipo: "procurando" } }).etapa).toBe(
      "procurando"
    );
  });
  it("o catálogo achou: casa pelo título do episódio, e o Marcar aparece", () => {
    const r = resolverEpisodio(NETFLIX_T1E3, obras, {
      procura: { tipo: "achou", obraId: "st", temporada: 1, episodio: 3 },
    });
    expect(r.casamento).toMatchObject({
      situacao: "casou",
      obra: { id: "st" },
      certeza: "titulo-do-episodio",
    });
    expect(gravacaoDe(r.casamento)).toMatchObject({ tipo: "avancar", quanto: 1, para: 3 });
  });
  it("nada achado e nada lembrado: pergunta", () => {
    const r = resolverEpisodio(NETFLIX_T1E3, obras, {
      procura: { tipo: "nenhuma", refutadas: ["st", "dark"] },
    });
    expect(r.etapa).toBe("perguntar");
  });
  it("a lembrada casa quando o catálogo não a desmentiu", () => {
    const r = resolverEpisodio(NETFLIX_T1E3, obras, {
      procura: { tipo: "nenhuma", refutadas: [] },
      lembradas: ["crown"],
    });
    expect(r.casamento).toMatchObject({ obra: { id: "crown" }, certeza: "lembrada" });
  });
  it("a lembrada desmentida pelo catálogo não casa: pergunta", () => {
    const r = resolverEpisodio(NETFLIX_T1E3, obras, {
      procura: { tipo: "nenhuma", refutadas: ["crown"] },
      lembradas: ["crown"],
    });
    expect(r.etapa).toBe("perguntar");
  });
  it("a escolha da pessoa manda, mesmo com o catálogo procurando", () => {
    const r = resolverEpisodio(NETFLIX_T1E3, obras, {
      procura: { tipo: "procurando" },
      escolhida: "dark",
    });
    expect(r.casamento).toMatchObject({ obra: { id: "dark" }, certeza: "escolhida" });
  });
  it("uma obra que não é de episódio nunca casa por escolha ou lembrança", () => {
    const r = resolverEpisodio(NETFLIX_T1E3, [MANGA], {
      procura: { tipo: "nenhuma", refutadas: [] },
      escolhida: "frieren-manga",
      lembradas: ["frieren-manga"],
    });
    expect(r.etapa).toBe("perguntar");
  });
});

describe("chaveDoEpisodio", () => {
  it("o mesmo episódio é a mesma chave; outro número, outra", () => {
    const a = chaveDoEpisodio(NETFLIX_T1E3);
    expect(a).toBe(
      chaveDoEpisodio({ ...NETFLIX_T1E3, tituloDoEpisodio: "capitulo tres o sapinho" })
    );
    expect(a).not.toBe(chaveDoEpisodio({ ...NETFLIX_T1E3, episodio: 4 }));
    expect(chaveDoEpisodio(DISNEY_EP)).toBeNull();
  });
});
