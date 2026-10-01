import type { ObraDoServidor } from "@/nucleo/conciliar";
import { TAG_ARQUIVO } from "@/nucleo/filtros";
import { contarCapitulos, type AmbienteDaContagem } from "@/recursos/catalogo/contagem";
import { porteiroAniList } from "@/recursos/catalogo/buscar";
import { criarRepositorio } from "@/recursos/estante/repositorio";
import { criarFila } from "@/sync/fila";
import { bancoDeTeste } from "@/testes/banco-de-teste";
import { uuidDeTeste } from "@/testes/uuid-de-teste";

// ---------- a conferida no aparelho (ADR 0032) ----------
const ANA = "ana";
let relogio = Date.parse("2026-10-01T15:00:00.000Z");

let banco: ReturnType<typeof bancoDeTeste>;
let fila: ReturnType<typeof criarFila>;
let repo: ReturnType<typeof criarRepositorio>;

const doServidor = (n: number, campos: Partial<ObraDoServidor> = {}): ObraDoServidor => ({
  id: uuidDeTeste(n),
  name: `Obra ${n}`,
  chapter: 10,
  lastChapter: 100,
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
  pubStatus: "lancamento",
  link: null,
  atualizadaEm: 1_000,
  ...campos,
});

beforeEach(async () => {
  relogio = Date.parse("2026-10-01T15:00:00.000Z");
  banco = bancoDeTeste();
  let n = 0;
  fila = criarFila(banco, () => relogio);
  repo = criarRepositorio(
    banco,
    fila,
    () => relogio,
    () => uuidDeTeste((n += 1))
  );
  await fila.preparar();
  await repo.preparar();
});
afterEach(() => banco.fechar());

const ids = (obras: { id: string }[]) => obras.map((o) => o.id);

describe("quem entra na conferida", () => {
  it("mangá e anime lendo, e finalizada que ainda está em lançamento — o resto não", async () => {
    await repo.receberDoServidor(ANA, [
      doServidor(1),
      doServidor(2, { tipo: "anime" }),
      doServidor(3, { status: "finalizado", pubStatus: "lancamento" }),
      doServidor(4, { status: "finalizado", pubStatus: "finalizada" }),
      doServidor(5, { status: "em_pausa" }),
      doServidor(6, { tipo: "serie" }),
      doServidor(7, { tipo: "livro" }),
      doServidor(8, { tags: [TAG_ARQUIVO] }),
      doServidor(9, { status: "comecar" }),
    ]);
    const { obras } = await repo.alvoDaConferida(ANA, 100);
    expect(ids(obras).sort()).toEqual([uuidDeTeste(1), uuidDeTeste(2), uuidDeTeste(3)].sort());
  });

  it("as nunca conferidas primeiro, depois as conferidas há mais tempo, e o limite vale", async () => {
    await repo.receberDoServidor(ANA, [doServidor(1), doServidor(2), doServidor(3)]);
    const { obras: primeira } = await repo.alvoDaConferida(ANA, 2);
    expect(primeira).toHaveLength(2);
    await repo.registrarConferida(ANA, primeira, {}, {});
    relogio += 1_000;
    const { obras: segunda } = await repo.alvoDaConferida(ANA, 2);
    // a que ficou de fora vem primeiro; depois, a mais antiga das conferidas
    expect(segunda[0]?.id).toBe(uuidDeTeste(3));
    expect(ids(primeira)).toContain(segunda[1]?.id);
  });

  it("os conhecidos voltam junto, para a próxima comparação", async () => {
    await repo.receberDoServidor(ANA, [doServidor(1)]);
    const { obras } = await repo.alvoDaConferida(ANA, 10);
    await repo.registrarConferida(ANA, obras, { [uuidDeTeste(1)]: { total: 103 } }, {});
    expect((await repo.alvoDaConferida(ANA, 10)).conhecidos).toEqual({ [uuidDeTeste(1)]: 103 });
  });
});

describe("o que a conferida grava", () => {
  it("o total sobe, a situação muda, e os dois vão para a fila", async () => {
    await repo.receberDoServidor(ANA, [doServidor(1)]);
    const { obras, conhecidos } = await repo.alvoDaConferida(ANA, 10);
    const r = await repo.registrarConferida(
      ANA,
      obras,
      { [uuidDeTeste(1)]: { total: 103, pub: "pausada" } },
      conhecidos
    );
    expect(r).toEqual({ comNovidade: 1, atualizadas: 1 });
    expect(await repo.porId(ANA, uuidDeTeste(1))).toMatchObject({
      lastChapter: 103,
      pubStatus: "pausada",
    });
    const [op] = await fila.pendentesDe(ANA);
    expect(op?.campos).toEqual({ last_chapter: 103, pub_status: "pausada" });
    expect(await repo.novidades(ANA)).toEqual({ [uuidDeTeste(1)]: 3 });
  });

  it("a fonte atrasada não rebaixa nada, e nada vai para a fila", async () => {
    await repo.receberDoServidor(ANA, [doServidor(1, { lastChapter: 112 })]);
    const { obras, conhecidos } = await repo.alvoDaConferida(ANA, 10);
    await repo.registrarConferida(ANA, obras, { [uuidDeTeste(1)]: { total: 76 } }, conhecidos);
    expect((await repo.porId(ANA, uuidDeTeste(1)))?.lastChapter).toBe(112);
    expect(await fila.pendentesDe(ANA)).toHaveLength(0);
    expect(await repo.novidades(ANA)).toEqual({});
  });

  it("o selo soma enquanto não é visto, e o + o apaga", async () => {
    await repo.receberDoServidor(ANA, [doServidor(1)]);
    let alvo = await repo.alvoDaConferida(ANA, 10);
    await repo.registrarConferida(
      ANA,
      alvo.obras,
      { [uuidDeTeste(1)]: { total: 102 } },
      alvo.conhecidos
    );
    alvo = await repo.alvoDaConferida(ANA, 10);
    await repo.registrarConferida(
      ANA,
      alvo.obras,
      { [uuidDeTeste(1)]: { total: 105 } },
      alvo.conhecidos
    );
    expect(await repo.novidades(ANA)).toEqual({ [uuidDeTeste(1)]: 5 });

    await repo.avancar(ANA, uuidDeTeste(1));
    expect(await repo.novidades(ANA)).toEqual({});
  });

  it("voltar um capítulo não é ler: o selo fica", async () => {
    await repo.receberDoServidor(ANA, [doServidor(1)]);
    const alvo = await repo.alvoDaConferida(ANA, 10);
    await repo.registrarConferida(
      ANA,
      alvo.obras,
      { [uuidDeTeste(1)]: { total: 102 } },
      alvo.conhecidos
    );
    await repo.avancar(ANA, uuidDeTeste(1), -1);
    expect(await repo.novidades(ANA)).toEqual({ [uuidDeTeste(1)]: 2 });
  });

  it("um total acima do limite do banco não sobe; a situação inválida também não", async () => {
    await repo.receberDoServidor(ANA, [doServidor(1)]);
    const alvo = await repo.alvoDaConferida(ANA, 10);
    await repo.registrarConferida(
      ANA,
      alvo.obras,
      { [uuidDeTeste(1)]: { total: 5_000_000, pub: "toString" } },
      alvo.conhecidos
    );
    expect(await fila.pendentesDe(ANA)).toHaveLength(0);
    expect((await repo.porId(ANA, uuidDeTeste(1)))?.lastChapter).toBe(100);
  });
});

describe("a linha da conferida acompanha a obra", () => {
  // O total igual ao cadastrado: a linha nasce, e nada vai para a fila —
  // obra com operação pendente é protegida da descida, e o teste de "apagada
  // no servidor" precisa que ela não esteja.
  const conferir = async (n: number) => {
    const alvo = await repo.alvoDaConferida(ANA, 10);
    await repo.registrarConferida(
      ANA,
      alvo.obras,
      { [uuidDeTeste(n)]: { total: 100 } },
      alvo.conhecidos
    );
  };

  it("apagar a obra apaga a linha", async () => {
    await repo.receberDoServidor(ANA, [doServidor(1)]);
    await conferir(1);
    await repo.apagar(ANA, uuidDeTeste(1));
    expect(await banco.todas("select * from conferidas")).toEqual([]);
  });

  it("apagada no servidor, some daqui também", async () => {
    await repo.receberDoServidor(ANA, [doServidor(1)]);
    await conferir(1);
    // a lista vazia não apaga nada (a conciliação desconfia dela): outra obra
    await repo.receberDoServidor(ANA, [doServidor(2)]);
    expect(await banco.todas("select * from conferidas")).toEqual([]);
  });

  it("trocar de conta leva as linhas da conta embora", async () => {
    await repo.receberDoServidor(ANA, [doServidor(1)]);
    await conferir(1);
    await repo.limparConta(ANA);
    expect(await banco.todas("select * from conferidas")).toEqual([]);
  });

  it("o id temporário que vira real leva a linha junto", async () => {
    const obra = await repo.adicionar(ANA, { name: "Nova" });
    const alvo = await repo.alvoDaConferida(ANA, 10);
    await repo.registrarConferida(ANA, alvo.obras, { [obra.id]: { total: 10 } }, {});
    await repo.remapear(ANA, obra.id, uuidDeTeste(77));
    expect(await banco.todas<{ obra_id: string }>("select obra_id from conferidas")).toEqual([
      { obra_id: uuidDeTeste(77) },
    ]);
  });
});

// ---------- a contagem na rede ----------
describe("contar os capítulos", () => {
  const ok = (data: unknown) => ({ data, error: null });
  const resposta = (corpo: unknown, status = 200) =>
    ({
      status,
      ok: status >= 200 && status < 300,
      headers: { get: () => null },
      json: async () => corpo,
    }) as unknown as Response;

  const ambiente = (
    partes: Partial<{
      catalogo: unknown[];
      mangadex: unknown;
      feed: unknown;
      mangaupdates: unknown;
      anilist: Response;
    }>
  ) => {
    const invocar = jest.fn(async (nome: string, corpo: Record<string, unknown>) => {
      if (nome === "buscar-mangadex") {
        return String(corpo.path).includes("/feed")
          ? ok(partes.feed ?? { data: [] })
          : ok(partes.mangadex ?? { data: [] });
      }
      if (nome === "buscar-mangaupdates") return ok(partes.mangaupdates ?? { vazio: true });
      return { data: null, error: new Error("não esperado") };
    });
    const buscar = jest.fn(async () => partes.anilist ?? resposta({ data: { Media: null } }));
    const lerCatalogo = jest.fn(async () => partes.catalogo ?? []);
    const amb: AmbienteDaContagem = {
      invocar,
      buscar: buscar as unknown as typeof fetch,
      agora: () => 0,
      lerCatalogo,
    };
    return { amb, invocar, buscar, lerCatalogo };
  };

  beforeEach(() => porteiroAniList.liberar());

  it("o catálogo compartilhado responde primeiro, e a rede nem é chamada", async () => {
    const { amb, invocar, buscar, lerCatalogo } = ambiente({
      catalogo: [{ titulo: "Berserk", total: 375, pub: "pausada" }],
    });
    expect(await contarCapitulos("Berserk", "manga", amb)).toEqual({
      titulo: "Berserk",
      total: 375,
      aprox: false,
      pub: "pausada",
    });
    expect(lerCatalogo).toHaveBeenCalledWith("berserk", "manga");
    expect(invocar).not.toHaveBeenCalled();
    expect(buscar).not.toHaveBeenCalled();
  });

  // O cache é escrito por qualquer conta: a linha de outra obra não vale.
  it("a linha do catálogo de outra obra, ou sem total, não vale", async () => {
    const { amb, invocar } = ambiente({
      catalogo: [
        { titulo: "Berserk of Gluttony", total: 50 },
        { titulo: "Berserk", total: 0 },
      ],
      mangaupdates: { title: "Berserk", type: "Manga", status: "374 Chapters (Ongoing)" },
    });
    expect((await contarCapitulos("Berserk", "manga", amb))?.total).toBe(374);
    expect(invocar).toHaveBeenCalled();
  });

  it("no mangá, as três fontes: o MangaUpdates certo ganha", async () => {
    const { amb } = ambiente({
      mangadex: {
        data: [{ id: "m", attributes: { title: { en: "Berserk" }, lastChapter: "380" } }],
      },
      mangaupdates: { title: "Berserk", type: "Manga", status: "374 Chapters (Ongoing)" },
      anilist: resposta({ data: { Media: { title: { english: "Berserk" }, chapters: null } } }),
    });
    expect(await contarCapitulos("Berserk", "manga", amb)).toMatchObject({
      total: 374,
      aprox: true,
    });
  });

  it("sem lastChapter no MangaDex, o feed dá o número, aproximado", async () => {
    const { amb, invocar } = ambiente({
      mangadex: { data: [{ id: "m", attributes: { title: { en: "Berserk" } } }] },
      feed: { data: [{ attributes: { chapter: "120" } }] },
    });
    expect(await contarCapitulos("Berserk", "manga", amb)).toMatchObject({
      total: 120,
      aprox: true,
    });
    expect(invocar.mock.calls.map((c) => String(c[1]?.path))).toContainEqual(
      expect.stringMatching(/^\/manga\/m\/feed/)
    );
  });

  // Acompanhar não é descobrir: a obra já está na estante.
  it("a busca de acompanhamento não estreita a classificação", async () => {
    const { amb, invocar } = ambiente({});
    await contarCapitulos("Berserk", "manga", amb);
    expect(String(invocar.mock.calls[0]?.[1]?.path)).toContain("contentRating[]=pornographic");
  });

  it("no anime, só o AniList — e só se o título conferir", async () => {
    const certo = ambiente({
      anilist: resposta({
        data: { Media: { title: { english: "Frieren" }, episodes: 28, status: "FINISHED" } },
      }),
    });
    expect(await contarCapitulos("Frieren", "anime", certo.amb)).toMatchObject({
      total: 28,
      pub: "finalizada",
    });
    expect(certo.invocar).not.toHaveBeenCalled();

    const errado = ambiente({
      anilist: resposta({ data: { Media: { title: { english: "Frieren 2" }, episodes: 10 } } }),
    });
    expect(await contarCapitulos("Kingdom", "anime", errado.amb)).toBeNull();
  });

  it("o AniList pedindo pausa: nada, e o porteiro fecha", async () => {
    const { amb } = ambiente({ anilist: resposta({}, 429) });
    expect(await contarCapitulos("Frieren", "anime", amb)).toBeNull();
    expect(porteiroAniList.barrado(0)).toBe(true);
  });

  it("fonte fora do ar não derruba a contagem", async () => {
    const { amb } = ambiente({});
    amb.lerCatalogo = async () => {
      throw new Error("sem rede");
    };
    amb.invocar = async () => {
      throw new Error("sem rede");
    };
    amb.buscar = (async () => {
      throw new Error("sem rede");
    }) as unknown as typeof fetch;
    expect(await contarCapitulos("Berserk", "manga", amb)).toBeNull();
  });
});
