import type { Assistindo } from "@/nucleo/assistindo";
import {
  acompanhar,
  chaveDoEpisodio,
  contagemDe,
  type Acompanhamento,
  type EpisodioVisto,
} from "@/nucleo/episodioAssistido";

const MIN = 60_000;
const DURACAO = 40 * MIN;

function lendo(posicaoMs: number, extra: Partial<Assistindo> = {}): Assistindo {
  const duracaoMs = extra.duracaoMs === undefined ? DURACAO : extra.duracaoMs;
  return {
    streaming: "netflix",
    estado: "tocando",
    tipo: "episodio",
    filme: null,
    serie: null,
    temporada: 1,
    episodio: 1,
    tituloDoEpisodio: "Piloto",
    posicaoMs,
    duracaoMs,
    fracao: duracaoMs === null ? null : posicaoMs / duracaoMs,
    idNoStreaming: null,
    velocidade: 1,
    agoraMs: 0,
    arteUri: null,
    ...extra,
  };
}

// Passa as leituras em ordem, cada uma no seu instante; junta os vistos.
function rodar(passos: [number, Assistindo[]][]) {
  let estado: Acompanhamento = {};
  const vistos: EpisodioVisto[] = [];
  for (const [agora, leituras] of passos) {
    const r = acompanhar(estado, leituras, agora);
    estado = r.acompanhamento;
    vistos.push(...r.vistos);
  }
  return { estado, vistos };
}

// Uma leitura por minuto, do minuto `de` ao `ate`, tocando.
function assistindo(de: number, ate: number, extra: Partial<Assistindo> = {}) {
  const passos: [number, Assistindo[]][] = [];
  for (let m = de; m <= ate; m++) passos.push([m * MIN, [lendo(m * MIN, extra)]]);
  return passos;
}

describe("acompanhar", () => {
  it("assistido do começo, conta ao passar de 80%", () => {
    const { vistos } = rodar(assistindo(0, 40));
    expect(vistos).toHaveLength(1);
    expect(vistos[0]).toMatchObject({
      streaming: "netflix",
      episodio: 1,
      tituloDoEpisodio: "Piloto",
    });
    expect(vistos[0]!.assistidoMs).toBe(32 * MIN);
  });

  it("só conta uma vez", () => {
    const { vistos } = rodar([...assistindo(0, 40), ...assistindo(41, 45)]);
    expect(vistos).toHaveLength(1);
  });

  it("pular a barra até o fim não conta", () => {
    const { vistos } = rodar([
      [0, [lendo(0)]],
      [1 * MIN, [lendo(1 * MIN)]],
      [1 * MIN + 2000, [lendo(36 * MIN)]],
      [2 * MIN, [lendo(36 * MIN + 58_000)]],
    ]);
    expect(vistos).toHaveLength(0);
  });

  it("continuar de onde parou conta, se o resto foi assistido", () => {
    // Abriu em 50% (continuar assistindo) e foi até o fim: 20 min reais.
    const passos = assistindo(20, 40).map(([t, l]): [number, Assistindo[]] => [t - 20 * MIN, l]);
    const { vistos } = rodar(passos);
    expect(vistos).toHaveLength(1);
  });

  it("pausado não soma tempo", () => {
    const pausado = (m: number): [number, Assistindo[]] => [
      m * MIN,
      [lendo(5 * MIN, { estado: "pausado" })],
    ];
    const { estado } = rodar([...assistindo(0, 5), pausado(6), pausado(30)]);
    expect(estado.netflix?.assistidoMs).toBe(5 * MIN);
  });

  it("o trecho que termina numa pausa conta (só há leitura no play e na pausa)", () => {
    const { estado } = rodar([
      [0, [lendo(0)]],
      [10 * MIN, [lendo(10 * MIN, { estado: "pausado" })]],
    ]);
    expect(estado.netflix?.assistidoMs).toBe(10 * MIN);
  });

  it("avançar a barra pausado e dar play não conta", () => {
    const { estado, vistos } = rodar([
      [0, [lendo(0, { estado: "pausado" })]],
      [10 * MIN, [lendo(35 * MIN)]],
      [10 * MIN + 5000, [lendo(35 * MIN + 5000)]],
    ]);
    expect(estado.netflix?.assistidoMs).toBe(5000);
    expect(vistos).toHaveLength(0);
  });

  it("sem duração, nunca conta", () => {
    const { vistos } = rodar(assistindo(0, 40, { duracaoMs: null }));
    expect(vistos).toHaveLength(0);
  });

  it("troca de episódio cedo zera o tempo sem contar o anterior", () => {
    const { estado, vistos } = rodar([
      ...assistindo(0, 10),
      [11 * MIN, [lendo(0, { episodio: 2, tituloDoEpisodio: "Outro" })]],
    ]);
    expect(vistos).toHaveLength(0);
    expect(estado.netflix?.assistidoMs).toBe(0);
  });

  it("streaming que some cedo das leituras é esquecido sem contar", () => {
    const { estado, vistos } = rodar([...assistindo(0, 10), [11 * MIN, []]]);
    expect(vistos).toHaveLength(0);
    expect(estado.netflix).toBeUndefined();
  });

  it("autoplay: Ep. 1 em 0:00 tocando e próximo evento já é Ep. 2 após 35 min emite Ep. 1 em vistos", () => {
    const { estado, vistos } = rodar([
      [0, [lendo(0, { episodio: 1, tituloDoEpisodio: "Piloto" })]],
      [35 * MIN, [lendo(0, { episodio: 2, tituloDoEpisodio: "Segundo" })]],
    ]);
    expect(vistos).toHaveLength(1);
    expect(vistos[0]).toMatchObject({
      streaming: "netflix",
      episodio: 1,
      tituloDoEpisodio: "Piloto",
      assistidoMs: 35 * MIN,
      contadoEm: 35 * MIN,
    });
    expect(estado.netflix?.chave).toContain("|2|Segundo");
    expect(estado.netflix?.assistidoMs).toBe(0);
  });

  it("fechamento do player no fim do filme (leituras = [] após 100 min de 110 min) emite o filme em vistos", () => {
    const duracaoFilme = 110 * MIN;
    const { estado, vistos } = rodar([
      [
        0,
        [
          lendo(0, {
            streaming: "max",
            tipo: "filme",
            filme: "Duna",
            temporada: null,
            episodio: null,
            tituloDoEpisodio: null,
            duracaoMs: duracaoFilme,
          }),
        ],
      ],
      [100 * MIN, []],
    ]);
    expect(vistos).toHaveLength(1);
    expect(vistos[0]).toMatchObject({
      streaming: "max",
      tipo: "filme",
      filme: "Duna",
      duracaoMs: duracaoFilme,
      assistidoMs: 100 * MIN,
    });
    expect(estado.max).toBeUndefined();
  });

  it("velocidade 1.5x e 2x: retomar em 55% e ver até 100% em 2x conta", () => {
    // 55% de 40 min = 22 min; restam 18 min de mídia, que a 2x levam 9 min de relógio.
    const { vistos: vistos2x } = rodar([
      [0, [lendo(22 * MIN, { velocidade: 2 })]],
      [9 * MIN, [lendo(40 * MIN, { velocidade: 2 })]],
    ]);
    expect(vistos2x).toHaveLength(1);
    expect(vistos2x[0]!.assistidoMs).toBe(18 * MIN);

    // A 1.5x: 18 min de mídia levam 12 min de relógio.
    const { vistos: vistos15x } = rodar([
      [0, [lendo(22 * MIN, { velocidade: 1.5 })]],
      [12 * MIN, [lendo(40 * MIN, { velocidade: 1.5 })]],
    ]);
    expect(vistos15x).toHaveLength(1);
    expect(vistos15x[0]!.assistidoMs).toBe(18 * MIN);
  });

  it("filme longo (150 min): em 82% não conta, em 89% conta", () => {
    const duracao = 150 * MIN;
    const filme = (min: number) =>
      lendo(min * MIN, {
        streaming: "max",
        tipo: "filme",
        filme: "Interestelar",
        temporada: null,
        episodio: null,
        tituloDoEpisodio: null,
        duracaoMs: duracao,
      });

    // 82% de 150 = 123 min (< 88% = 132 min)
    const ate82 = rodar([
      [0, [filme(0)]],
      [123 * MIN, [filme(123)]],
    ]);
    expect(ate82.vistos).toHaveLength(0);

    // 89% de 150 = 133.5 min (>= 88%)
    const ate89 = rodar([
      [0, [filme(0)]],
      [123 * MIN, [filme(123)]],
      [134 * MIN, [filme(134)]],
    ]);
    expect(ate89.vistos).toHaveLength(1);
  });

  it("vídeo >= 75 min sem tipo filme (ex: Crunchyroll) também exige 88%", () => {
    const duracao = 100 * MIN;
    const crunchyFilme = (min: number) =>
      lendo(min * MIN, {
        streaming: "crunchyroll",
        tipo: null,
        temporada: null,
        episodio: null,
        tituloDoEpisodio: "JUJUTSU KAISEN ZERO",
        idNoStreaming: "GJWU2382X",
        duracaoMs: duracao,
      });
    expect(
      rodar([
        [0, [crunchyFilme(0)]],
        [85 * MIN, [crunchyFilme(85)]],
      ]).vistos
    ).toHaveLength(0);
    expect(
      rodar([
        [0, [crunchyFilme(0)]],
        [89 * MIN, [crunchyFilme(89)]],
      ]).vistos
    ).toHaveLength(1);
  });

  it("dois streamings ao mesmo tempo são acompanhados à parte", () => {
    const passos: [number, Assistindo[]][] = [];
    for (let m = 0; m <= 40; m++) {
      passos.push([
        m * MIN,
        [lendo(m * MIN), lendo(0, { streaming: "max", estado: "pausado", episodio: null })],
      ]);
    }
    const { vistos, estado } = rodar(passos);
    expect(vistos.map((v) => v.streaming)).toEqual(["netflix"]);
    expect(estado.max?.assistidoMs).toBe(0);
  });

  it("retoma o acumulado salvo em memorias ao reabrir o streaming mais tarde", () => {
    const ep = lendo(25 * MIN);
    const chave = chaveDoEpisodio(ep)!;
    const memorias = new Map([[chave, { assistidoMs: 8 * MIN, contado: false }]]);
    const r1 = acompanhar({}, [ep], 100 * MIN, undefined, memorias);
    expect(r1.acompanhamento.netflix?.assistidoMs).toBe(8 * MIN);
    const r2 = acompanhar(r1.acompanhamento, [lendo(32 * MIN)], 107 * MIN, undefined, memorias);
    expect(r2.vistos).toHaveLength(1);
    expect(r2.vistos[0]!.assistidoMs).toBe(15 * MIN);
  });
});

describe("chaveDoEpisodio", () => {
  it("o filme entra na chave", () => {
    const filme = lendo(0, {
      tipo: "filme",
      filme: "Duna",
      temporada: null,
      episodio: null,
      tituloDoEpisodio: null,
    });
    expect(chaveDoEpisodio(filme)).toBe("netflix|filme|Duna");
  });

  it("usa o id do streaming quando há", () => {
    expect(chaveDoEpisodio(lendo(0, { streaming: "crunchyroll", idNoStreaming: "GE1" }))).toBe(
      "crunchyroll#GE1"
    );
  });

  it("sem nada que identifique, não há chave e nada é acompanhado", () => {
    const vazio = { serie: null, temporada: null, episodio: null, tituloDoEpisodio: null };
    expect(chaveDoEpisodio(lendo(0, vazio))).toBeNull();
    expect(rodar(assistindo(0, 40, vazio)).vistos).toHaveLength(0);
  });
});

describe("contagemDe", () => {
  it("diz quanto falta: o maior entre a posição e o tempo assistido, ajustado pela velocidade", () => {
    const { estado } = rodar(assistindo(20, 25));
    const c = contagemDe(lendo(25 * MIN), estado);
    // Posição: faltam 7 min para 32 (80%). Assistido: 5 de 10 (um quarto).
    expect(c).toEqual({
      situacao: "falta",
      assistidoMs: 5 * MIN,
      necessarioMs: 10 * MIN,
      limiteMs: 32 * MIN,
      faltaMs: 7 * MIN,
    });

    // Tocando a 2x, 7 min de mídia levam 3.5 min de relógio.
    const c2x = contagemDe(lendo(25 * MIN, { velocidade: 2 }), estado);
    expect(c2x).toMatchObject({ faltaMs: 3.5 * MIN });
  });

  it("retomado perto do fim, não alcança o tempo assistido", () => {
    // Em 34 de 40: restam 6 min, e faltam 10 de tempo assistido.
    expect(contagemDe(lendo(34 * MIN), {}).situacao).toBe("nao-alcanca");
  });

  it("depois de contado", () => {
    const { estado } = rodar(assistindo(0, 33));
    expect(contagemDe(lendo(33 * MIN), estado)).toMatchObject({ situacao: "contado", faltaMs: 0 });
  });

  it("sem duração ou sem identificação", () => {
    expect(contagemDe(lendo(0, { duracaoMs: null }), {}).situacao).toBe("sem-duracao");
    const vazio = { serie: null, temporada: null, episodio: null, tituloDoEpisodio: null };
    expect(contagemDe(lendo(0, vazio), {}).situacao).toBe("sem-identificacao");
  });
});
