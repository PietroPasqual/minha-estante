import {
  interpretar,
  posicaoAgora,
  relogio,
  rotuloDoEpisodio,
  type SessaoBruta,
} from "@/nucleo/assistindo";

// Os textos abaixo são os que cada app publicou num Galaxy S25 Ultra
// (dez/2026, `dumpsys media_session`). O dumpsys mostra a "descrição"
// (título, subtítulo), e não o nome de cada chave: a chave de cada texto
// aqui é a que o Android usa para montar essa descrição (TITLE e depois
// ARTIST). Quando o módulo mostrar as chaves reais, estes casos são
// atualizados com elas — o resultado esperado não muda.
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
  it("Netflix: temporada, episódio e título, sem a série", () => {
    const a = interpretar(
      sessao("com.netflix.mediaclient", {
        [T("TITLE")]: "Um Jogo de Fé",
        [T("ARTIST")]: "T1:E1 - Um Jogo de Fé",
      })
    );
    expect(a).toMatchObject({
      streaming: "netflix",
      serie: null,
      temporada: 1,
      episodio: 1,
      tituloDoEpisodio: "Um Jogo de Fé",
    });
  });

  it("Netflix: se a série vier em outra chave, ela é usada", () => {
    const a = interpretar(
      sessao("com.netflix.mediaclient", {
        [T("TITLE")]: "Arremessador Secundário",
        [T("ARTIST")]: "T1:E2 - Arremessador Secundário",
        [T("ALBUM")]: "Gift",
      })
    );
    expect(a).toMatchObject({ serie: "Gift", temporada: 1, episodio: 2 });
  });

  it("HBO Max: a série e o número, sem a temporada", () => {
    const a = interpretar(
      sessao("com.wbd.stream", {
        [T("TITLE")]: "Episódio 1",
        [T("ARTIST")]: "Masterchef: Profissionais Brasil",
      })
    );
    expect(a).toMatchObject({
      streaming: "max",
      serie: "Masterchef: Profissionais Brasil",
      temporada: null,
      episodio: 1,
      tituloDoEpisodio: null,
    });
  });

  it("HBO Max: a temporada é lida se vier no formato da tela (T 6 Ep. 1)", () => {
    const a = interpretar(
      sessao("com.wbd.stream", {
        [T("TITLE")]: "Episódio 1",
        [T("ARTIST")]: "Masterchef: Profissionais Brasil",
        [T("DISPLAY_DESCRIPTION")]: "T 6 Ep. 1: Episódio 1",
      })
    );
    expect(a).toMatchObject({
      temporada: 6,
      episodio: 1,
      serie: "Masterchef: Profissionais Brasil",
    });
  });

  it("Disney+: só a série", () => {
    const a = interpretar(sessao("com.disney.disneyplus", { [T("TITLE")]: "Cavaleiro da Lua" }));
    expect(a).toMatchObject({
      streaming: "disney",
      serie: "Cavaleiro da Lua",
      temporada: null,
      episodio: null,
      tituloDoEpisodio: null,
    });
  });

  it("Crunchyroll: só o número do episódio", () => {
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
    [4, "tocando"],
    [5, "tocando"],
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

  it("pausado, fica onde foi publicada", () => {
    const s = sessao(
      "com.netflix.mediaclient",
      {},
      { estado: 2, posicaoMs: 131197, atualizadoEm: 1, agora: 99999 }
    );
    expect(posicaoAgora(s, null)).toBe(131197);
  });

  it("respeita a velocidade", () => {
    const s = sessao(
      "com.netflix.mediaclient",
      {},
      { posicaoMs: 0, atualizadoEm: 0 + 1, agora: 1001, velocidade: 1.5 }
    );
    expect(posicaoAgora(s, null)).toBe(1500);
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
