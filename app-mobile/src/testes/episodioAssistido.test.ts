import type { Assistindo } from "@/nucleo/assistindo";
import {
  acompanhar,
  chaveDoEpisodio,
  contagemDe,
  limiteDePosicao,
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

  it("troca de episódio zera o tempo", () => {
    const { estado } = rodar([
      ...assistindo(0, 10),
      [11 * MIN, [lendo(0, { episodio: 2, tituloDoEpisodio: "Outro" })]],
    ]);
    expect(estado.netflix?.assistidoMs).toBe(0);
  });

  it("streaming que some das leituras é esquecido", () => {
    const { estado } = rodar([...assistindo(0, 10), [11 * MIN, []]]);
    expect(estado.netflix).toBeUndefined();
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
  it("diz quanto falta: o maior entre a posição e o tempo assistido", () => {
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

const OUTRO = { episodio: 2, tituloDoEpisodio: "Outro" };

describe("a troca de episódio e o streaming que some", () => {
  // Visto do começo até 2 s antes dos 80% (32 min de 40).
  const quase = (): [number, Assistindo[]][] => [
    [0, [lendo(0)]],
    [32 * MIN - 2000, [lendo(32 * MIN - 2000)]],
  ];

  it("troca logo depois (autoplay): o anterior ainda conta", () => {
    const { vistos } = rodar([...quase(), [32 * MIN + 1000, [lendo(0, OUTRO)]]]);
    expect(vistos).toHaveLength(1);
    expect(vistos[0]).toMatchObject({ episodio: 1, tituloDoEpisodio: "Piloto" });
  });

  it("troca muito depois: não se projeta", () => {
    const { vistos } = rodar([...quase(), [70 * MIN, [lendo(0, OUTRO)]]]);
    expect(vistos).toHaveLength(0);
  });

  it("pausado antes da troca: não se projeta", () => {
    const { vistos } = rodar([
      [0, [lendo(0)]],
      [32 * MIN - 2000, [lendo(32 * MIN - 2000, { estado: "pausado" })]],
      [32 * MIN + 1000, [lendo(0, OUTRO)]],
    ]);
    expect(vistos).toHaveLength(0);
  });

  it("o streaming sumiu: não se projeta, nem logo depois", () => {
    expect(rodar([...quase(), [32 * MIN + 1000, []]]).vistos).toHaveLength(0);
  });

  it("filme fechado na metade não conta uma hora depois", () => {
    const filme = { tipo: "filme" as const, filme: "Duna", duracaoMs: 110 * MIN };
    const { vistos } = rodar([
      [0, [lendo(0, filme)]],
      [55 * MIN, [lendo(55 * MIN, filme)]],
      [115 * MIN, []],
    ]);
    expect(vistos).toHaveLength(0);
  });

  it("cada visto tem um id próprio", () => {
    const { vistos } = rodar(assistindo(0, 40));
    expect(vistos[0]!.id).toBe(`netflix||1|1|Piloto@${32 * MIN}`);
  });
});

describe("velocidade", () => {
  it("a 2x, retomado em 55% e visto até o fim, conta", () => {
    // 40 min: de 22 a 40 em 9 min de relógio.
    const dois = { velocidade: 2 };
    const { vistos } = rodar([
      [0, [lendo(22 * MIN, dois)]],
      [9 * MIN, [lendo(40 * MIN, dois)]],
    ]);
    expect(vistos).toHaveLength(1);
    expect(vistos[0]!.assistidoMs).toBe(18 * MIN);
  });

  it("o trecho que termina numa pausa usa a velocidade de quando começou", () => {
    const { estado } = rodar([
      [0, [lendo(0, { velocidade: 1.5 })]],
      [10 * MIN, [lendo(15 * MIN, { estado: "pausado" })]],
    ]);
    expect(estado.netflix?.assistidoMs).toBe(15 * MIN);
  });

  it("o que falta é tempo de relógio", () => {
    const c = contagemDe(lendo(0, { velocidade: 2 }), {});
    expect(c).toMatchObject({ faltaMs: 16 * MIN, limiteMs: 32 * MIN });
  });
});

describe("o limite do filme", () => {
  it.each([
    [15, 12],
    [40, 32],
    [90, 82],
    [180, 165.6],
  ])("filme de %i min conta em %s min", (duracao, limite) => {
    expect(limiteDePosicao("filme", duracao * MIN)).toBe(limite * MIN);
  });

  it("filme longo: em 82% não conta, em 93% conta", () => {
    const filme = { tipo: "filme" as const, filme: "Duna", duracaoMs: 150 * MIN };
    const ate = (min: number) => rodar(assistindo(0, min, filme)).vistos.length;
    expect(ate(123)).toBe(0);
    expect(ate(140)).toBe(1);
  });

  it("sem tipo (o filme no Crunchyroll), vale a regra de episódio", () => {
    expect(limiteDePosicao(null, 100 * MIN)).toBe(80 * MIN);
  });
});
