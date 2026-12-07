import {
  interpretar,
  posicaoAgora,
  relogio,
  rotuloDoEpisodio,
  type SessaoBruta,
} from "@/nucleo/assistindo";

// As metadatas abaixo são as que o próprio módulo leu num Galaxy S25 Ultra
// (dez/2026), chave por chave, nos quatro streamings. Os casos genéricos
// ("Episódio 11") vêm do `dumpsys media_session`.
const T = (n: string) => `android.media.metadata.${n}`;

function sessao(
  pacote: string,
  metadata: SessaoBruta["metadata"],
  extra: Partial<SessaoBruta> = {}
): SessaoBruta {
  return {
    pacote,
    estado: 3,
    posicaoMs: 0,
    atualizadoEm: 1000,
    velocidade: 1,
    agora: 1000,
    metadata,
    ...extra,
  };
}

describe("interpretar: o que cada streaming publica", () => {
  it("Netflix: temporada, episódio, título e duração, sem a série", () => {
    const a = interpretar(
      sessao("com.netflix.mediaclient", {
        [T("DISPLAY_SUBTITLE")]: "T1:E1 - Piloto",
        [T("DURATION")]: 3500000,
        [T("DISPLAY_TITLE")]: "Piloto",
        [T("TITLE")]: "Piloto",
      })
    );
    expect(a).toMatchObject({
      streaming: "netflix",
      serie: null,
      temporada: 1,
      episodio: 1,
      tituloDoEpisodio: "Piloto",
      duracaoMs: 3500000,
    });
  });

  it("Netflix: se a série vier em outra chave, ela é usada", () => {
    const a = interpretar(
      sessao("com.netflix.mediaclient", {
        [T("TITLE")]: "Arremessador Secundário",
        [T("DISPLAY_SUBTITLE")]: "T1:E2 - Arremessador Secundário",
        [T("ALBUM")]: "Gift",
      })
    );
    expect(a).toMatchObject({ serie: "Gift", temporada: 1, episodio: 2 });
  });

  it("HBO Max: a série e o título do episódio, sem temporada nem número", () => {
    const a = interpretar(
      sessao("com.wbd.stream", {
        [T("ART_URI")]: "https://images.cdn.prd.api.discomax.com/x.jpeg",
        [T("DISPLAY_SUBTITLE")]: "A Glória Eterna",
        [T("DURATION")]: 1807205,
        [T("ALBUM_ART_URI")]: "https://images.cdn.prd.api.discomax.com/x.jpeg",
        [T("DISPLAY_TITLE")]: "Velhos Conhecidos",
        [T("MEDIA_ID")]: "",
        [T("DISPLAY_ICON_URI")]: "https://images.cdn.prd.api.discomax.com/x.jpeg",
        [T("TITLE")]: "Velhos Conhecidos",
      })
    );
    expect(a).toMatchObject({
      streaming: "max",
      serie: "A Glória Eterna",
      temporada: null,
      episodio: null,
      tituloDoEpisodio: "Velhos Conhecidos",
      duracaoMs: 1807205,
    });
  });

  it("HBO Max: quando o título é genérico (Episódio 1), sai o número", () => {
    const a = interpretar(
      sessao("com.wbd.stream", {
        [T("DISPLAY_SUBTITLE")]: "Masterchef: Profissionais Brasil",
        [T("DISPLAY_TITLE")]: "Episódio 1",
        [T("TITLE")]: "Episódio 1",
      })
    );
    expect(a).toMatchObject({
      serie: "Masterchef: Profissionais Brasil",
      temporada: null,
      episodio: 1,
      tituloDoEpisodio: null,
    });
  });

  it("a temporada é lida também no formato da tela do HBO Max (T 6 Ep. 1)", () => {
    const a = interpretar(
      sessao("com.wbd.stream", {
        [T("TITLE")]: "Episódio 1",
        [T("DISPLAY_SUBTITLE")]: "Masterchef: Profissionais Brasil",
        [T("DISPLAY_DESCRIPTION")]: "T 6 Ep. 1: Episódio 1",
      })
    );
    expect(a).toMatchObject({
      temporada: 6,
      episodio: 1,
      serie: "Masterchef: Profissionais Brasil",
    });
  });

  it("Disney+: série, temporada, episódio e título (sem hífen)", () => {
    const a = interpretar(
      sessao("com.disney.disneyplus", {
        [T("DISPLAY_SUBTITLE")]: "T1:E2 Invoque o Traje",
        [T("DURATION")]: 3185000,
        [T("TITLE")]: "Cavaleiro da Lua",
      })
    );
    expect(a).toMatchObject({
      streaming: "disney",
      serie: "Cavaleiro da Lua",
      temporada: 1,
      episodio: 2,
      tituloDoEpisodio: "Invoque o Traje",
      duracaoMs: 3185000,
    });
  });

  it("Disney+: só o TITLE, sem o subtítulo, é filme (todo episódio traz o subtítulo)", () => {
    const a = interpretar(sessao("com.disney.disneyplus", { [T("TITLE")]: "Cavaleiro da Lua" }));
    expect(a).toMatchObject({ tipo: "filme", serie: null, episodio: null });
  });

  it("Crunchyroll: o título do episódio e o id, sem a série (o TITLE não vira série)", () => {
    const a = interpretar(
      sessao("com.crunchyroll.crunchyroid", {
        [T("DISPLAY_TITLE")]: "Gerente Oji e as coisas fofinhas",
        [T("ARTIST")]: "",
        [T("DURATION")]: 1419960,
        [T("DISPLAY_DESCRIPTION")]: "",
        [T("MEDIA_ID")]: "GE00385447PTBR",
        [T("TITLE")]: "Gerente Oji e as coisas fofinhas",
      })
    );
    expect(a).toMatchObject({
      streaming: "crunchyroll",
      serie: null,
      temporada: null,
      episodio: null,
      tituloDoEpisodio: "Gerente Oji e as coisas fofinhas",
      duracaoMs: 1419960,
      idNoStreaming: "GE00385447PTBR",
    });
  });

  it("Crunchyroll: só o número, quando o título é genérico", () => {
    const a = interpretar(
      sessao("com.crunchyroll.crunchyroid", {
        [T("TITLE")]: "Episódio 11",
        [T("DISPLAY_DESCRIPTION")]: "",
      })
    );
    expect(a).toMatchObject({
      streaming: "crunchyroll",
      serie: null,
      episodio: 11,
      temporada: null,
    });
  });

  it("os episódios são episódios", () => {
    const netflix = interpretar(
      sessao("com.netflix.mediaclient", {
        [T("TITLE")]: "Piloto",
        [T("DISPLAY_SUBTITLE")]: "T1:E1 - Piloto",
      })
    );
    const max = interpretar(
      sessao("com.wbd.stream", {
        [T("TITLE")]: "Velhos Conhecidos",
        [T("DISPLAY_SUBTITLE")]: "A Glória Eterna",
      })
    );
    expect(netflix).toMatchObject({ tipo: "episodio", filme: null });
    expect(max).toMatchObject({ tipo: "episodio", filme: null });
  });
});

// Os filmes, como os três publicaram no aparelho: só o título e a duração,
// sem o DISPLAY_SUBTITLE de todo episódio.
describe("interpretar: filmes", () => {
  it("Netflix", () => {
    const a = interpretar(
      sessao("com.netflix.mediaclient", {
        [T("DURATION")]: 7641000,
        [T("DISPLAY_TITLE")]: "Gigantes de aço",
        [T("TITLE")]: "Gigantes de aço",
      })
    );
    expect(a).toMatchObject({
      tipo: "filme",
      filme: "Gigantes de aço",
      serie: null,
      tituloDoEpisodio: null,
      duracaoMs: 7641000,
    });
  });

  it("HBO Max (o subtítulo vem vazio)", () => {
    const a = interpretar(
      sessao("com.wbd.stream", {
        [T("ART_URI")]: "https://images.cdn.prd.api.discomax.com/x.jpeg",
        [T("DURATION")]: 9380662,
        [T("DISPLAY_SUBTITLE")]: "",
        [T("DISPLAY_TITLE")]: "Duna",
        [T("TITLE")]: "Duna",
      })
    );
    expect(a).toMatchObject({ tipo: "filme", filme: "Duna", serie: null, tituloDoEpisodio: null });
  });

  it("Disney+ (o TITLE não vira série)", () => {
    const a = interpretar(
      sessao("com.disney.disneyplus", {
        [T("DURATION")]: 6248000,
        [T("TITLE")]: "Esqueceram de Mim",
      })
    );
    expect(a).toMatchObject({ tipo: "filme", filme: "Esqueceram de Mim", serie: null });
  });

  it("Crunchyroll: o filme chega igual a um episódio, e o tipo fica em aberto", () => {
    const a = interpretar(
      sessao("com.crunchyroll.crunchyroid", {
        [T("DURATION")]: 6295289,
        [T("DISPLAY_TITLE")]: "JUJUTSU KAISEN ZERO",
        [T("MEDIA_ID")]: "GJWU2382X",
        [T("TITLE")]: "JUJUTSU KAISEN ZERO",
      })
    );
    expect(a).toMatchObject({
      tipo: null,
      filme: null,
      tituloDoEpisodio: "JUJUTSU KAISEN ZERO",
      idNoStreaming: "GJWU2382X",
    });
  });

  it("Crunchyroll: série e título quando vierem como na tela (E11 - …)", () => {
    const a = interpretar(
      sessao("com.crunchyroll.crunchyroid", {
        [T("TITLE")]: "E11 - O Escudo",
        [T("ALBUM")]: "Overgeared",
      })
    );
    expect(a).toMatchObject({ serie: "Overgeared", episodio: 11, tituloDoEpisodio: "O Escudo" });
  });

  it("o nome do app nunca vira série", () => {
    const a = interpretar(
      sessao("com.netflix.mediaclient", { [T("TITLE")]: "Episódio 3", [T("ARTIST")]: "Netflix" })
    );
    expect(a?.serie).toBeNull();
  });

  it("app fora da lista não é interpretado", () => {
    expect(interpretar(sessao("com.spotify.music", { [T("TITLE")]: "Música" }))).toBeNull();
  });

  it("sem metadata nenhuma, devolve o app e o estado com o resto vazio", () => {
    const a = interpretar(sessao("com.disney.disneyplus", {}, { estado: 2 }));
    expect(a).toMatchObject({
      streaming: "disney",
      estado: "pausado",
      serie: null,
      episodio: null,
    });
  });

  it.each([
    ["S01E03 - Piloto", 1, 3],
    ["Temporada 2, Episódio 5", 2, 5],
    ["T3:E10", 3, 10],
  ])("lê %s", (texto, temporada, episodio) => {
    const a = interpretar(
      sessao("com.wbd.stream", { [T("DISPLAY_SUBTITLE")]: texto, [T("ALBUM")]: "Série" })
    );
    expect(a).toMatchObject({ temporada, episodio, serie: "Série" });
  });
});

describe("estado", () => {
  it.each([
    [3, "tocando"],
    [4, "buscando"],
    [5, "buscando"],
    [2, "pausado"],
    [1, "parado"],
    [0, "parado"],
    [6, "carregando"],
    [8, "carregando"],
    [7, "outro"],
  ])("código %i é %s", (estado, esperado) => {
    expect(interpretar(sessao("com.netflix.mediaclient", {}, { estado }))?.estado).toBe(esperado);
  });
});

describe("posição", () => {
  // Os números são os da Netflix: 175 ms publicados no instante 48456349,
  // lidos 124831 ms depois, tocando a 1x.
  it("tocando, anda desde o instante publicado", () => {
    const s = sessao(
      "com.netflix.mediaclient",
      {},
      { posicaoMs: 175, atualizadoEm: 48456349, agora: 48581180 }
    );
    expect(posicaoAgora(s, null)).toBe(125006);
  });

  it("pausado ou buscando (FF/RW), fica onde foi publicada", () => {
    for (const estado of [2, 4, 5]) {
      const s = sessao(
        "com.netflix.mediaclient",
        {},
        { estado, posicaoMs: 131197, atualizadoEm: 1, agora: 99999 }
      );
      expect(posicaoAgora(s, null)).toBe(131197);
    }
  });

  it("respeita a velocidade e corrige valores inválidos para 1x", () => {
    const s = sessao(
      "com.netflix.mediaclient",
      {},
      { posicaoMs: 0, atualizadoEm: 1, agora: 1001, velocidade: 1.5 }
    );
    expect(posicaoAgora(s, null)).toBe(1500);
    expect(interpretar(s)?.velocidade).toBe(1.5);

    const zerada = sessao(
      "com.netflix.mediaclient",
      {},
      { posicaoMs: 0, atualizadoEm: 1, agora: 1001, velocidade: 0 }
    );
    expect(posicaoAgora(zerada, null)).toBe(1000);
    expect(interpretar(zerada)?.velocidade).toBe(1);
    expect(interpretar(sessao("com.netflix.mediaclient", {}, { velocidade: -2 }))?.velocidade).toBe(
      1
    );
  });

  it("expõe agoraMs e arteUri apenas quando https válido", () => {
    const comArte = interpretar(
      sessao(
        "com.wbd.stream",
        {
          [T("ART_URI")]: "http://inseguro.local/capa.jpg",
          [T("ALBUM_ART_URI")]: "https:// [invalida",
          [T("DISPLAY_ICON_URI")]: "https://images.cdn.prd.api.discomax.com/x.jpeg",
        },
        { agora: 54321 }
      )
    );
    expect(comArte?.agoraMs).toBe(54321);
    expect(comArte?.arteUri).toBe("https://images.cdn.prd.api.discomax.com/x.jpeg");

    const semArte = interpretar(
      sessao("com.wbd.stream", { [T("ART_URI")]: "content://media/1" }, { agora: -10 })
    );
    expect(semArte?.agoraMs).toBe(0);
    expect(semArte?.arteUri).toBeNull();
  });

  it("relógio monotônico mantém continuidade quando as sessões somem", () => {
    const { criarRelogioMonotonico } =
      jest.requireActual<typeof import("@/nucleo/assistindo")>("@/nucleo/assistindo");
    let js = 10_000;
    const rel = criarRelogioMonotonico(() => js);
    expect(rel.agora([])).toBe(10_000);
    expect(rel.agora([{ agora: 500_000 }])).toBe(500_000);
    js = 15_000;
    expect(rel.agora([])).toBe(505_000);
  });

  it("-1 é desconhecida", () => {
    const s = sessao("com.netflix.mediaclient", {}, { posicaoMs: -1 });
    expect(posicaoAgora(s, null)).toBeNull();
  });

  it("não passa da duração, e a fração sai dela", () => {
    const s = sessao(
      "com.wbd.stream",
      { [T("DURATION")]: 10_000 },
      { posicaoMs: 9000, atualizadoEm: 1000, agora: 6000 }
    );
    const a = interpretar(s);
    expect(a?.posicaoMs).toBe(10_000);
    expect(a?.fracao).toBe(1);
    expect(a?.duracaoMs).toBe(10_000);
  });

  it("sem duração não há fração", () => {
    expect(interpretar(sessao("com.wbd.stream", {}, { posicaoMs: 5000 }))?.fracao).toBeNull();
  });

  it("relógio parado no passado não volta a posição", () => {
    const s = sessao("com.wbd.stream", {}, { posicaoMs: 5000, atualizadoEm: 9000, agora: 1000 });
    expect(posicaoAgora(s, null)).toBe(5000);
  });
});

describe("rótulos", () => {
  it("episódio", () => {
    expect(rotuloDoEpisodio({ temporada: 1, episodio: 3 })).toBe("T1:E3");
    expect(rotuloDoEpisodio({ temporada: null, episodio: 11 })).toBe("E11");
    expect(rotuloDoEpisodio({ temporada: 2, episodio: null })).toBe("");
  });

  it("relógio", () => {
    expect(relogio(677226)).toBe("11:17");
    expect(relogio(6319810)).toBe("1:45:19");
    expect(relogio(-5)).toBe("0:00");
  });
});
