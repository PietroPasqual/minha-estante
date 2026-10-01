import type { Resposta, Tabelas } from "@/dados/obras";
import { COLUNAS_DA_ESTANTE, lerEstante, peneirarObras } from "@/recursos/estante/baixar";
import { ESQUEMA_DA_ESTANTE } from "@/recursos/estante/repositorio";
import { uuidDeTeste } from "@/testes/uuid-de-teste";

const AGORA = Date.parse("2026-10-01T12:00:00.000Z");
const ID = uuidDeTeste(1);

describe("as colunas que descem", () => {
  // Desce só o que a estante local guarda: cada coluna pedida tem de ter
  // onde morar no SQLite, senão é rede gasta para jogar fora.
  it("cada uma tem coluna na tabela local", () => {
    const local = ESQUEMA_DA_ESTANTE[0] ?? "";
    for (const coluna of COLUNAS_DA_ESTANTE) {
      expect(`${coluna}: ${new RegExp(`\\b${coluna}\\b`).test(local)}`).toBe(`${coluna}: true`);
    }
  });

  it("nunca `*` (regra 3)", () => {
    expect(COLUNAS_DA_ESTANTE.join(",")).not.toContain("*");
  });
});

describe("o que chega do servidor é dado, e não promessa", () => {
  const linha = (extra: Record<string, unknown> = {}) => ({
    id: ID,
    name: "Berserk",
    chapter: 12,
    last_chapter: 380,
    status: "lendo",
    tipo: "manga",
    cover_url: "https://capa",
    favorite: true,
    rating: 8,
    tags: ["dark", "seinen"],
    serie: "Guts",
    first_chapter: 1,
    releituras: ["2026-05-01T10:00:00.000Z"],
    finalizacoes: ["2026-04-01T10:00:00.000Z"],
    created_at: "2026-01-01T10:00:00.000Z",
    updated_at: "2026-09-30T10:00:00.000Z",
    ...extra,
  });

  it("uma linha completa passa inteira", () => {
    expect(peneirarObras([linha()], AGORA)).toEqual([
      {
        id: ID,
        name: "Berserk",
        chapter: 12,
        lastChapter: 380,
        status: "lendo",
        tipo: "manga",
        coverUrl: "https://capa",
        favorite: true,
        rating: 8,
        tags: ["dark", "seinen"],
        serie: "Guts",
        primeiroCapitulo: 1,
        releituras: ["2026-05-01T10:00:00.000Z"],
        finalizacoes: ["2026-04-01T10:00:00.000Z"],
        criadaEm: "2026-01-01T10:00:00.000Z",
        atualizadaEm: Date.parse("2026-09-30T10:00:00.000Z"),
      },
    ]);
  });

  // A linha de cima é a linha COMPLETA que o `peneirarObras` lê. A descida
  // tem de pedir exatamente essas colunas: uma que o parser lê e a consulta
  // não pede chegaria sempre vazia, e o teste de cima continuaria verde.
  it("a consulta pede exatamente as colunas que a peneira lê", () => {
    expect([...COLUNAS_DA_ESTANTE].sort()).toEqual(Object.keys(linha()).sort());
  });

  // As listas de datas descem só com texto, e o carimbo de criação só se
  // for uma data: é o início da 1ª leitura no histórico (ADR 0028).
  it("listas de datas só com texto; created_at só se for data", () => {
    const [o] = peneirarObras(
      [linha({ releituras: ["a", 3, null], finalizacoes: "x", created_at: "ontem" })],
      AGORA
    );
    expect(o).toMatchObject({ releituras: ["a"], finalizacoes: [], criadaEm: null });
  });

  // A pasta (`serie`) desce para a busca da estante achar por ela (ADR 0027).
  it("pasta vazia, ausente ou que não é texto vira null", () => {
    for (const serie of ["", null, undefined, 7, ["x"]]) {
      expect(peneirarObras([linha({ serie })], AGORA)[0]?.serie).toBe(null);
    }
  });

  it("sem id UUID não entra: é o id que casa a obra com a fila", () => {
    expect(peneirarObras([linha({ id: "obra-1" }), linha({ id: null })], AGORA)).toEqual([]);
  });

  it("sem nome não entra: seria uma linha vazia na tela", () => {
    expect(peneirarObras([linha({ name: "" }), linha({ name: null })], AGORA)).toEqual([]);
  });

  it("o status passa CRU, mesmo desconhecido — quem interpreta é a leitura", () => {
    expect(peneirarObras([linha({ status: "abandonado" })], AGORA)[0]?.status).toBe("abandonado");
  });

  it("número que não é número vira o valor seguro, e não NaN", () => {
    const [o] = peneirarObras(
      [linha({ chapter: "abc", last_chapter: "", rating: undefined })],
      AGORA
    );
    expect(o?.chapter).toBe(0);
    expect(o?.lastChapter).toBe(null);
    expect(o?.rating).toBe(null);
  });

  it("o numeric que chega como texto vira número", () => {
    expect(peneirarObras([linha({ chapter: "12.5" })], AGORA)[0]?.chapter).toBe(12.5);
  });

  it("tags que não são lista viram lista vazia, e só texto fica", () => {
    expect(peneirarObras([linha({ tags: null })], AGORA)[0]?.tags).toEqual([]);
    expect(peneirarObras([linha({ tags: ["a", 2, null] })], AGORA)[0]?.tags).toEqual(["a"]);
  });

  it("favorito só é verdadeiro com `true`", () => {
    expect(peneirarObras([linha({ favorite: null })], AGORA)[0]?.favorite).toBe(false);
  });

  it("sem carimbo válido, vale o agora", () => {
    expect(peneirarObras([linha({ updated_at: "ontem" })], AGORA)[0]?.atualizadaEm).toBe(AGORA);
  });
});

describe("a leitura em páginas", () => {
  const tabelasCom = (paginas: Resposta<Record<string, unknown>[]>[]) => {
    const pedidos: (string | null)[] = [];
    const naoUsado = async (): Promise<never> => {
      throw new Error("a descida só lê");
    };
    const tabelas: Tabelas = {
      inserir: naoUsado,
      atualizar: naoUsado,
      apagar: naoUsado,
      desde: naoUsado,
      uma: naoUsado,
      async pagina(_t, _c, _u, depoisDe) {
        pedidos.push(depoisDe);
        return paginas.shift() ?? { data: [], error: null };
      },
    };
    return { tabelas, pedidos };
  };

  it("segue o cursor até a página vazia", async () => {
    const { tabelas, pedidos } = tabelasCom([
      { data: [{ id: "a" }, { id: "b" }], error: null },
      { data: [{ id: "c" }], error: null },
    ]);
    expect((await lerEstante(tabelas, "ana")).map((l) => l.id)).toEqual(["a", "b", "c"]);
    expect(pedidos).toEqual([null, "b", "c"]);
  });

  it("um erro no meio estoura — nada de conciliar com meia estante", async () => {
    const { tabelas } = tabelasCom([
      { data: [{ id: "a" }], error: null },
      { data: null, error: { code: "57014", message: "timeout" } },
    ]);
    await expect(lerEstante(tabelas, "ana")).rejects.toMatchObject({ code: "57014" });
  });

  it("um cursor que não anda é erro, e não laço infinito", async () => {
    const { tabelas } = tabelasCom([
      { data: [{ id: "b" }], error: null },
      { data: [{ id: "a" }], error: null },
    ]);
    await expect(lerEstante(tabelas, "ana")).rejects.toThrow(/não avançou/);
  });
});
