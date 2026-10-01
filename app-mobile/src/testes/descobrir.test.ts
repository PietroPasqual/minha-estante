import type { ObraDoServidor } from "@/nucleo/conciliar";
import { criarRepositorio } from "@/recursos/estante/repositorio";
import {
  ESPERA_DO_VINCULO_MS,
  TETO_POR_CHAMADA,
  emAlta,
  ficha,
  fichaDaSugestao,
  notasDaComunidade,
  peneirarItens,
  populares,
  vincular,
  type FonteDaDescoberta,
  type Resposta,
} from "@/recursos/descobrir/servico";
import { criarFila } from "@/sync/fila";
import { bancoDeTeste } from "@/testes/banco-de-teste";
import { uuidDeTeste } from "@/testes/uuid-de-teste";

// ---------- a Descobrir e o vínculo (ADR 0031) ----------
const M1 = uuidDeTeste(901);
const M2 = uuidDeTeste(902);

const ok = (data: unknown): Resposta => ({ data, error: null });
const falha = (code: string, message = "erro"): Resposta => ({
  data: null,
  error: { code, message },
});

function fonteDeMentira(respostas: Partial<Record<string, Resposta>> = {}) {
  const chamadas: { tipo: string; nome: string; args: unknown }[] = [];
  const fonte: FonteDaDescoberta = {
    rpc: async (nome, args) => {
      chamadas.push({ tipo: "rpc", nome, args });
      return respostas[nome] ?? ok([]);
    },
    midia: async (id, colunas) => {
      chamadas.push({ tipo: "midia", nome: id, args: colunas });
      return respostas.midia ?? ok(null);
    },
    midias: async (ids, colunas) => {
      chamadas.push({ tipo: "midias", nome: ids.join(","), args: colunas });
      return respostas.midias ?? ok([]);
    },
    invocar: async (nome, corpo) => {
      chamadas.push({ tipo: "invocar", nome, args: corpo });
      return respostas[nome] ?? ok({ midia_id: null });
    },
  };
  return { fonte, chamadas };
}

describe("as duas listas", () => {
  it("chamam a função do banco sem argumento, e o item vem peneirado", async () => {
    const { fonte, chamadas } = fonteDeMentira({
      populares_de_sempre: ok([
        {
          midia_id: M1,
          titulo: " Berserk ",
          capa_url: "https://c",
          tipo: "manga",
          n_pessoas: 7,
          total: "375",
        },
        { midia_id: "nao-uuid", titulo: "Lixo", n_pessoas: 3 },
        { midia_id: M2, titulo: "  ", n_pessoas: 3 },
      ]),
    });
    expect(await populares(fonte)).toEqual([
      {
        midia_id: M1,
        titulo: "Berserk",
        capa_url: "https://c",
        tipo: "manga",
        n_pessoas: 7,
        total: 375,
      },
    ]);
    expect(chamadas).toEqual([{ tipo: "rpc", nome: "populares_de_sempre", args: {} }]);
  });

  it("Em alta usa a sua função", async () => {
    const { fonte, chamadas } = fonteDeMentira();
    expect(await emAlta(fonte)).toEqual([]);
    expect(chamadas[0]?.nome).toBe("em_alta_agora");
  });

  it("função que não existe é lista vazia; outro erro é erro", async () => {
    for (const code of ["42883", "PGRST202"]) {
      const { fonte } = fonteDeMentira({ em_alta_agora: falha(code) });
      expect(await emAlta(fonte)).toEqual([]);
    }
    const { fonte } = fonteDeMentira({ em_alta_agora: falha("", "Could not find the function") });
    expect(await emAlta(fonte)).toEqual([]);
    const { fonte: quebrada } = fonteDeMentira({ populares_de_sempre: falha("57014", "timeout") });
    await expect(populares(quebrada)).rejects.toMatchObject({ code: "57014" });
  });

  it("o que não é lista não vira item", () => {
    expect(peneirarItens(null)).toEqual([]);
    expect(peneirarItens({ midia_id: M1 })).toEqual([]);
    expect(peneirarItens([null, { midia_id: M1, titulo: "X", n_pessoas: -2, tipo: 5 }])).toEqual([
      { midia_id: M1, titulo: "X", capa_url: null, tipo: "manga", n_pessoas: 0, total: null },
    ]);
  });
});

describe("a ficha da mídia", () => {
  it("pede as colunas por extenso, sem as de manutenção do catálogo", async () => {
    const { fonte, chamadas } = fonteDeMentira({
      midia: ok({
        id: M1,
        tipo: "anime",
        titulo: "Frieren",
        titulo_alt: ["Sousou no Frieren", ""],
        sinopse: "Uma elfa.",
        capa_url: null,
        generos: ["Fantasy", 3],
        ano: "2023",
        adulto: false,
        total: 28,
        pub: "finalizada",
      }),
    });
    expect(await ficha(fonte, M1)).toEqual({
      id: M1,
      tipo: "anime",
      titulo: "Frieren",
      titulo_alt: ["Sousou no Frieren"],
      sinopse: "Uma elfa.",
      capa_url: null,
      generos: ["Fantasy"],
      ano: 2023,
      adulto: false,
      total: 28,
      pub: "finalizada",
    });
    const colunas = String(chamadas[0]?.args);
    expect(colunas).toBe("id,tipo,titulo,titulo_alt,sinopse,capa_url,generos,ano,adulto,total,pub");
    expect(colunas).not.toMatch(/\*|ids_externos|vezes_buscada|buscada_em|fonte/);
  });

  it("situação desconhecida não vira rótulo, e adulto só com true", async () => {
    const { fonte } = fonteDeMentira({
      midia: ok({ id: M1, titulo: "X", pub: "toString", adulto: "sim" }),
    });
    expect(await ficha(fonte, M1)).toMatchObject({ pub: null, adulto: false, tipo: "manga" });
  });

  it("a mídia que sumiu é null; o erro de rede lança, para a tela oferecer de novo", async () => {
    expect(await ficha(fonteDeMentira().fonte, M1)).toBeNull();
    expect(await ficha(fonteDeMentira().fonte, "nao-uuid")).toBeNull();
    const { fonte } = fonteDeMentira({ midia: falha("08006", "sem rede") });
    await expect(ficha(fonte, M1)).rejects.toThrow("sem rede");
  });
});

describe("a nota da comunidade", () => {
  it("fatia no teto da função, e só manda uuid, sem repetir", async () => {
    const ids = Array.from({ length: TETO_POR_CHAMADA + 2 }, (_, i) => uuidDeTeste(1000 + i));
    const { fonte, chamadas } = fonteDeMentira({
      notas_da_comunidade: ok([
        { midia_id: ids[0], media: "7.5", n: 4 },
        { midia_id: "x", media: 1, n: 3 },
      ]),
    });
    const notas = await notasDaComunidade(fonte, [...ids, ids[0] as string, "lixo"]);
    expect(chamadas.map((c) => (c.args as { midias: string[] }).midias.length)).toEqual([
      TETO_POR_CHAMADA,
      2,
    ]);
    expect(notas).toEqual({ [ids[0] as string]: { media: "7.5", n: 4 } });
  });

  it("erro lança", async () => {
    const { fonte } = fonteDeMentira({ notas_da_comunidade: falha("500") });
    await expect(notasDaComunidade(fonte, [M1])).rejects.toBeTruthy();
  });

  it("sem id não chama", async () => {
    const { fonte, chamadas } = fonteDeMentira();
    expect(await notasDaComunidade(fonte, [])).toEqual({});
    expect(chamadas).toHaveLength(0);
  });
});

describe("o vínculo nunca impede de salvar", () => {
  const sugestao = { titulo: "Berserk", ids: { anilist: 30002, mangadex: "md-1" } };

  it("manda só os ids limpos e o tipo, e devolve o midia_id", async () => {
    const { fonte, chamadas } = fonteDeMentira({ "catalogo-verificado": ok({ midia_id: M1 }) });
    expect(await vincular(fonte, sugestao, "manga")).toBe(M1);
    expect(chamadas).toEqual([
      {
        tipo: "invocar",
        nome: "catalogo-verificado",
        args: { ids: { anilist: "30002", mangadex: "md-1" }, tipo: "manga" },
      },
    ]);
  });

  it("sem id externo nem chama", async () => {
    const { fonte, chamadas } = fonteDeMentira();
    expect(await vincular(fonte, { titulo: "X", ids: {} }, "manga")).toBeNull();
    expect(chamadas).toHaveLength(0);
  });

  it("toda falha vira null: erro, resposta estranha, exceção", async () => {
    const casos: FonteDaDescoberta["invocar"][] = [
      async () => falha("429"),
      // erro com corpo: o erro manda, mesmo que venha um id junto
      async () => ({ data: { midia_id: M1 }, error: { message: "cota" } }),
      async () => ok({ midia_id: "nao-uuid" }),
      async () => ok(null),
      async () => {
        throw new Error("sem rede");
      },
    ];
    for (const invocar of casos) {
      const { fonte } = fonteDeMentira();
      expect(await vincular({ ...fonte, invocar }, sugestao, "manga")).toBeNull();
    }
  });

  it("pendurada demais vira null no prazo", async () => {
    jest.useFakeTimers();
    try {
      const { fonte } = fonteDeMentira();
      const pendurada = vincular(
        { ...fonte, invocar: () => new Promise(() => {}) },
        sugestao,
        "manga"
      );
      jest.advanceTimersByTime(ESPERA_DO_VINCULO_MS);
      expect(await pendurada).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });
});

// ---------- o vínculo mora na obra ----------
describe("o midia_id na estante", () => {
  const ANA = "ana";
  const AGORA = Date.parse("2026-10-01T15:00:00.000Z");
  let banco: ReturnType<typeof bancoDeTeste>;
  let fila: ReturnType<typeof criarFila>;
  let repo: ReturnType<typeof criarRepositorio>;

  beforeEach(async () => {
    banco = bancoDeTeste();
    let n = 0;
    fila = criarFila(banco, () => AGORA);
    repo = criarRepositorio(
      banco,
      fila,
      () => AGORA,
      () => uuidDeTeste((n += 1))
    );
    await fila.preparar();
    await repo.preparar();
  });
  afterEach(() => banco.fechar());

  it("adicionar com vínculo grava no aparelho e sobe no insert", async () => {
    const obra = await repo.adicionar(ANA, { name: "Berserk", status: "comecar", midiaId: M1 });
    expect((await repo.porId(ANA, obra.id))?.midiaId).toBe(M1);
    const [op] = await fila.pendentesDe(ANA);
    expect(op?.campos).toMatchObject({ midia_id: M1, status: "comecar" });
  });

  // Como a web: sem vínculo, a coluna nem vai.
  it("sem vínculo, ou com um que não é uuid, a coluna não sobe", async () => {
    const a = await repo.adicionar(ANA, { name: "A" });
    const b = await repo.adicionar(ANA, { name: "B", midiaId: "m-1" });
    expect((await repo.porId(ANA, b.id))?.midiaId).toBeNull();
    for (const op of await fila.pendentesDe(ANA)) expect(op.campos).not.toHaveProperty("midia_id");
    expect(a.midiaId).toBeNull();
  });

  const doServidor = (campos: Partial<ObraDoServidor>): ObraDoServidor => ({
    id: uuidDeTeste(950),
    name: "Da web",
    chapter: 0,
    lastChapter: null,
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
    midiaId: null,
    pubStatus: null,
    link: null,
    atualizadaEm: 1,
    ...campos,
  });

  it("desce, e a descida seguinte troca ou apaga", async () => {
    await repo.receberDoServidor(ANA, [doServidor({ midiaId: M1 })]);
    expect((await repo.porId(ANA, uuidDeTeste(950)))?.midiaId).toBe(M1);
    await repo.receberDoServidor(ANA, [doServidor({ midiaId: null, atualizadaEm: 2 })]);
    expect((await repo.porId(ANA, uuidDeTeste(950)))?.midiaId).toBeNull();
  });
});

// ---------- a ficha de uma sugestão (Passo 9g, ADR 0033) ----------
describe("a ficha que chega pronta com a sugestão", () => {
  it("traz o que a sugestão sabe, e só valores que valem", () => {
    expect(
      fichaDaSugestao(
        {
          titulo: "Claymore",
          capa: "https://c",
          altTitles: ["クレイモア", 3],
          sinopse: "Guerreiras.",
          generos: ["Action", ""],
          ano: 2001,
          adulto: false,
          total: 155,
          pub: "finalizada",
        },
        "manga"
      )
    ).toEqual({
      id: "",
      tipo: "manga",
      titulo: "Claymore",
      titulo_alt: ["クレイモア"],
      sinopse: "Guerreiras.",
      capa_url: "https://c",
      generos: ["Action"],
      ano: 2001,
      adulto: false,
      total: 155,
      pub: "finalizada",
    });
  });

  it("total zero, ano zero, situação estranha e sinopse vazia viram ausência", () => {
    const f = fichaDaSugestao(
      { titulo: "X", capa: null, total: 0, ano: 0, pub: "talvez", sinopse: "", adulto: "sim" },
      "anime"
    );
    expect([f.total, f.ano, f.pub, f.sinopse, f.adulto]).toEqual([null, null, null, null, false]);
    expect(fichaDaSugestao({ titulo: "Y", capa: null, total: -3 }, "anime").total).toBeNull();
  });
});
