import type { Local } from "@/dados/local";
import { lerTemporada } from "@/nucleo/catalogo/tmdb";
import {
  criarFonteDeEpisodios,
  lembrar,
  lerLembradas,
  procurarPeloEpisodio,
  VALIDADE_DA_TEMPORADA,
  type FonteDeEpisodios,
  type ObraDaProcura,
} from "@/recursos/assistindo/peloEpisodio";

jest.mock("@/seguranca/logger", () => ({
  registrar: { aviso: jest.fn(), erro: jest.fn(), info: jest.fn() },
}));

const UUID = "11111111-2222-4333-8444-555555555555";

function obra(name: string, extra: Partial<ObraDaProcura> = {}): ObraDaProcura {
  return {
    id: name.toLowerCase(),
    name,
    tipo: "serie",
    status: "lendo",
    chapter: 0,
    lastChapter: null,
    temporada: null,
    volumes: [],
    midiaId: null,
    ...extra,
  };
}

function memoria(): Local & { dados: Map<string, string> } {
  const dados = new Map<string, string>();
  return {
    dados,
    ler: async (k) => dados.get(k) ?? null,
    gravar: async (k, v) => {
      dados.set(k, v);
    },
    apagar: async (k) => {
      dados.delete(k);
    },
  };
}

const PROCURADO = { titulo: "Capítulo Três: O Sapinho", temporada: 1, episodio: 3 };

describe("lerTemporada", () => {
  it("número e nomes, sem o 'Episódio N' de quem não tem tradução", () => {
    expect(
      lerTemporada({
        episodios: [
          { numero: 1, nome: "Piloto", nomeEmIngles: "Pilot" },
          { numero: 2, nome: "Episódio 2", nomeEmIngles: "The Lake" },
          { numero: 3, nome: "Mesmo", nomeEmIngles: "Mesmo" },
          { numero: 0, nome: "Especial" },
          { numero: "x", nome: "torto" },
        ],
      })
    ).toEqual([
      { numero: 1, nomes: ["Piloto", "Pilot"] },
      { numero: 2, nomes: ["The Lake"] },
      { numero: 3, nomes: ["Mesmo"] },
    ]);
  });
  it("resposta sem lista não é lista vazia", () => {
    expect(lerTemporada({ erro: "x" })).toBeNull();
    expect(lerTemporada(null)).toBeNull();
  });
});

describe("procurarPeloEpisodio", () => {
  const LISTAS: Record<number, { numero: number; nomes: string[] }[] | null> = {
    10: [{ numero: 3, nomes: ["Outro título"] }],
    20: [{ numero: 3, nomes: ["Capítulo Três: O Sapinho"] }],
    30: null,
  };
  const fonte = (ids: Record<string, number | null>): FonteDeEpisodios & { pedidas: string[] } => {
    const pedidas: string[] = [];
    return {
      pedidas,
      idNoTmdb: async (o) => {
        pedidas.push(o.id);
        return ids[o.id] ?? null;
      },
      episodios: async (id) => LISTAS[id] ?? null,
    };
  };

  it("para na primeira que bate, e diz quais o catálogo desmentiu", async () => {
    const f = fonte({ dark: 10, st: 20, crown: 30 });
    const r = await procurarPeloEpisodio(PROCURADO, [obra("Dark"), obra("ST"), obra("Crown")], f);
    expect(r).toMatchObject({ tipo: "achou", obra: { id: "st" }, temporada: 1, episodio: 3 });
    expect(f.pedidas).toEqual(["dark", "st"]);
  });

  it("nenhuma: as sem lista não entram nas desmentidas", async () => {
    const r = await procurarPeloEpisodio(
      PROCURADO,
      [obra("Dark"), obra("Crown"), obra("Sem")],
      fonte({ dark: 10, crown: 30 })
    );
    expect(r).toEqual({ tipo: "nenhuma", refutadas: ["dark"] });
  });

  it("uma obra que estoura não derruba a procura", async () => {
    const f: FonteDeEpisodios = {
      idNoTmdb: async (o) => {
        if (o.id === "dark") throw new Error("rede");
        return 20;
      },
      episodios: async (id) => LISTAS[id] ?? null,
    };
    const r = await procurarPeloEpisodio(PROCURADO, [obra("Dark"), obra("ST")], f);
    expect(r).toMatchObject({ tipo: "achou", obra: { id: "st" } });
  });
});

describe("criarFonteDeEpisodios", () => {
  const SERIE = {
    midia: "tv",
    id: 66732,
    name: "Stranger Things",
    seasons: [],
    resultados: [],
  };
  const TEMPORADA = { episodios: [{ numero: 3, nome: "Capítulo Três: O Sapinho" }] };

  function ambiente(respostas: {
    serie?: unknown;
    temporada?: unknown;
    erro?: boolean;
    vinculo?: unknown;
  }) {
    const chamadas: Record<string, unknown>[] = [];
    const local = memoria();
    let agora = 1_000_000;
    const amb = {
      local,
      agora: () => agora,
      invocar: jest.fn(async (_nome: string, corpo: Record<string, unknown>) => {
        chamadas.push(corpo);
        if (respostas.erro) return { data: null, error: new Error("fora") };
        return { data: corpo.serie ? respostas.temporada : respostas.serie, error: null };
      }),
      midias: jest.fn(async () => ({ data: respostas.vinculo ?? [], error: null })),
    };
    return {
      amb,
      chamadas,
      local,
      passar: (ms: number) => {
        agora += ms;
      },
    };
  }

  it("o id do vínculo do catálogo ganha da busca pelo nome", async () => {
    const { amb, chamadas } = ambiente({ vinculo: [{ id: UUID, ids_externos: { tmdb: "1399" } }] });
    const f = criarFonteDeEpisodios(amb);
    expect(await f.idNoTmdb(obra("Algo", { midiaId: UUID }))).toBe(1399);
    expect(chamadas).toEqual([]);
  });

  it("sem vínculo, a busca pelo nome — só com título confiável", async () => {
    const { amb } = ambiente({ serie: SERIE });
    const f = criarFonteDeEpisodios(amb);
    expect(await f.idNoTmdb(obra("Stranger Things"))).toBe(66732);
    expect(await f.idNoTmdb(obra("Dark"))).toBeNull();
  });

  it("o id fica guardado: a segunda pergunta não vai à rede", async () => {
    const { amb } = ambiente({ serie: SERIE });
    const f = criarFonteDeEpisodios(amb);
    await f.idNoTmdb(obra("Stranger Things"));
    await f.idNoTmdb(obra("Stranger Things"));
    expect(amb.invocar).toHaveBeenCalledTimes(1);
  });

  it("falha não fica guardada", async () => {
    const { amb } = ambiente({ erro: true });
    const f = criarFonteDeEpisodios(amb);
    expect(await f.idNoTmdb(obra("Stranger Things"))).toBeNull();
    expect(await f.episodios(66732, 1)).toBeNull();
    await f.idNoTmdb(obra("Stranger Things"));
    expect(amb.invocar).toHaveBeenCalledTimes(3);
  });

  it("a temporada vai com o id e o número, e vence em dois dias", async () => {
    const { amb, chamadas, passar } = ambiente({ temporada: TEMPORADA });
    const f = criarFonteDeEpisodios(amb);
    expect(await f.episodios(66732, 1)).toEqual([
      { numero: 3, nomes: ["Capítulo Três: O Sapinho"] },
    ]);
    expect(chamadas[0]).toEqual({ serie: 66732, temporada: 1 });
    await f.episodios(66732, 1);
    expect(amb.invocar).toHaveBeenCalledTimes(1);
    passar(VALIDADE_DA_TEMPORADA + 1);
    await f.episodios(66732, 1);
    expect(amb.invocar).toHaveBeenCalledTimes(2);
  });

  it("a função antiga (400, 'nome muito curto') é 'não sei', e a temporada que não existe é lista vazia", async () => {
    const antiga = criarFonteDeEpisodios(ambiente({ temporada: { erro: "nome muito curto" } }).amb);
    expect(await antiga.episodios(66732, 1)).toBeNull();
    const semTemporada = criarFonteDeEpisodios(ambiente({ temporada: { vazio: true } }).amb);
    expect(await semTemporada.episodios(66732, 9)).toEqual([]);
  });
});

describe("lembradas", () => {
  it("a última escolha vai para o começo, sem repetir, por conta e por app", async () => {
    const local = memoria();
    await lembrar(local, "u1", "netflix", "a");
    await lembrar(local, "u1", "netflix", "b");
    expect(await lembrar(local, "u1", "netflix", "a")).toEqual(["a", "b"]);
    expect(await lerLembradas(local, "u1", "crunchyroll")).toEqual([]);
    expect(await lerLembradas(local, "u2", "netflix")).toEqual([]);
  });
  it("guarda no máximo cinco, e o guardado torto é lista vazia", async () => {
    const local = memoria();
    for (const id of ["1", "2", "3", "4", "5", "6"]) await lembrar(local, "u", "netflix", id);
    expect(await lerLembradas(local, "u", "netflix")).toEqual(["6", "5", "4", "3", "2"]);
    await local.gravar("assistindo:lembradas:u:max", "{torto");
    expect(await lerLembradas(local, "u", "max")).toEqual([]);
  });
});
