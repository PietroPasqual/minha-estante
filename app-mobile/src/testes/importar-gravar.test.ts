import { obraParaBackup, previaDoBackup } from "@/nucleo/backup";
import type { ObraImportada } from "@/nucleo/importar";
import vetores from "@/nucleo/vetores/backup.json";
import { descerEstante, esquecerDescidas, jaDesceu } from "@/recursos/estante/descer";
import { criarRepositorio } from "@/recursos/estante/repositorio";
import { criarFila } from "@/sync/fila";
import { bancoDeTeste } from "@/testes/banco-de-teste";
import { uuidDeTeste } from "@/testes/uuid-de-teste";

// ---------- gravar a importação, no caminho de verdade (ADR 0035) ----------
const ANA = "ana";
const AGORA = Date.parse("2026-10-01T20:00:00.000Z");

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

const obra = (campos: Partial<ObraImportada> = {}): ObraImportada => ({
  name: "Berserk",
  tipo: "manga",
  chapter: 120,
  status: "lendo",
  lastChapter: 380,
  tags: ["Ação", "Drama"],
  ...campos,
});

const inserts = async () =>
  (await fila.pendentesDe(ANA)).filter((o) => o.tipo === "insert").map((o) => o.campos);

describe("importar", () => {
  it("cada obra entra no aparelho e na fila, com nota, capa, situação e anotação", async () => {
    const r = await repo.importar(ANA, [
      obra({
        rating: 9.5,
        coverUrl: "https://s4.anilist.co/b.jpg",
        pubStatus: "pausada",
        nota: "  li no ônibus ",
      }),
      obra({
        name: "Mob",
        tipo: "anime",
        status: "finalizado",
        chapter: 12,
        lastChapter: 12,
        tags: [],
      }),
    ]);
    expect(r).toEqual({ criadas: 2, falhas: 0, naoEntraram: [] });
    expect(await inserts()).toEqual([
      {
        name: "Berserk",
        chapter: 120,
        last_chapter: 380,
        status: "lendo",
        tipo: "manga",
        tags: ["Ação", "Drama"],
        cover_url: "https://s4.anilist.co/b.jpg",
        rating: 9.5,
        pub_status: "pausada",
        notes: "li no ônibus",
        notes_publica: false,
      },
      {
        name: "Mob",
        chapter: 12,
        last_chapter: 12,
        status: "finalizado",
        tipo: "anime",
        tags: [],
        cover_url: null,
      },
    ]);
    const todas = await repo.todas(ANA);
    expect(todas.map((o) => o.name).sort()).toEqual(["Berserk", "Mob"]);
    expect(todas.find((o) => o.name === "Berserk")).toMatchObject({
      rating: 9.5,
      pubStatus: "pausada",
      nota: "li no ônibus",
      notaPublica: false,
      coverUrl: "https://s4.anilist.co/b.jpg",
    });
  });

  it("a obra que fere um limite fica de fora e é contada; as outras entram", async () => {
    const r = await repo.importar(ANA, [
      obra({ name: "x".repeat(301) }),
      obra({ name: "Total gigante", lastChapter: 1_000_000 }),
      obra({ name: "Tags demais", tags: Array.from({ length: 31 }, (_, i) => `t${i}`) }),
      obra({ name: "Nota fora", rating: 11 }),
      obra({ name: "Tipo estranho", tipo: "podcast" as never }),
      obra({ name: "Boa" }),
    ]);
    // e diz QUAIS não entraram, pela posição na lista (Passo 12g)
    expect(r).toEqual({ criadas: 1, falhas: 5, naoEntraram: [0, 1, 2, 3, 4] });
    expect((await inserts()).map((c) => c.name)).toEqual(["Boa"]);
  });

  it("a capa que não é https não derruba a obra: ela entra sem capa", async () => {
    await repo.importar(ANA, [obra({ coverUrl: "http://inseguro.exemplo/c.jpg" })]);
    expect((await inserts())[0]?.cover_url).toBeNull();
  });

  it("anda em blocos, e conta o andamento sobre o que foi TENTADO", async () => {
    const andamento: [number, number][] = [];
    const muitas = Array.from({ length: 120 }, (_, i) => obra({ name: `Obra ${i}` }));
    const r = await repo.importar(ANA, muitas, (feitas, total) => andamento.push([feitas, total]));
    expect(r).toEqual({ criadas: 120, falhas: 0, naoEntraram: [] });
    expect(andamento).toEqual([
      [50, 120],
      [100, 120],
      [120, 120],
    ]);
  });

  it("um bloco que o banco recusa volta atrás inteiro, conta como falha, e o resto segue", async () => {
    const executar = banco.executar.bind(banco);
    let quebrar = true;
    banco.executar = async (sql: string, args?: unknown[]) => {
      if (quebrar && sql.includes("insert into obras") && (args?.[2] as string) === "Obra 3") {
        quebrar = false;
        throw new Error("disco");
      }
      return executar(sql, args);
    };
    const muitas = Array.from({ length: 60 }, (_, i) => obra({ name: `Obra ${i}` }));
    expect(await repo.importar(ANA, muitas)).toEqual({
      criadas: 10,
      falhas: 50,
      naoEntraram: Array.from({ length: 50 }, (_, i) => i),
    });
    // nada do bloco que caiu ficou no aparelho nem na fila
    expect((await repo.todas(ANA)).map((o) => o.name).sort()).toEqual(
      Array.from({ length: 10 }, (_, i) => `Obra ${50 + i}`).sort()
    );
    expect(await inserts()).toHaveLength(10);
  });
});

// ---------- o resto da obra, quando vem de um backup (Passo 12g) ----------
describe("importar um backup", () => {
  const completa = obra({
    name: "Vagabond",
    rating: 9,
    link: " https://exemplo.invalid/vagabond ",
    favorite: true,
    primeiroCapitulo: 1,
    serie: " Clássicos ",
    temporada: 2,
    volumes: [
      { v: 1, de: 1, ate: 9 },
      { v: 2, de: 10, ate: 20 },
    ],
    releituras: ["2025-01-02"],
    finalizacoes: ["2024-12-30"],
    resenha: " Bonito. ",
    resenhaSpoiler: true,
    nota: "minha",
  });

  it("tudo o que o arquivo trouxe fica no aparelho", async () => {
    expect(await repo.importar(ANA, [completa])).toEqual({
      criadas: 1,
      falhas: 0,
      naoEntraram: [],
    });
    const [o] = await repo.todas(ANA);
    expect(o).toMatchObject({
      name: "Vagabond",
      link: "https://exemplo.invalid/vagabond",
      favorite: true,
      primeiroCapitulo: 1,
      serie: "Clássicos",
      temporada: 2,
      volumes: [
        { v: 1, de: 1, ate: 9 },
        { v: 2, de: 10, ate: 20 },
      ],
      releituras: ["2025-01-02"],
      finalizacoes: ["2024-12-30"],
      resenha: "Bonito.",
      resenhaSpoiler: true,
      nota: "minha",
    });
  });

  it("e sobe pela fila, com a anotação privada", async () => {
    await repo.importar(ANA, [completa]);
    expect(await inserts()).toEqual([
      {
        name: "Vagabond",
        chapter: 120,
        last_chapter: 380,
        status: "lendo",
        tipo: "manga",
        tags: ["Ação", "Drama"],
        cover_url: null,
        rating: 9,
        notes: "minha",
        notes_publica: false,
        link: "https://exemplo.invalid/vagabond",
        favorite: true,
        first_chapter: 1,
        serie: "Clássicos",
        temporada: 2,
        volumes: [
          { v: 1, de: 1, ate: 9 },
          { v: 2, de: 10, ate: 20 },
        ],
        releituras: ["2025-01-02"],
        finalizacoes: ["2024-12-30"],
        resenha: "Bonito.",
        resenha_spoiler: true,
      },
    ]);
  });

  it("o que é o padrão do banco não sobe: favorita falsa, listas vazias, sem pasta", async () => {
    await repo.importar(ANA, [
      obra({
        favorite: false,
        primeiroCapitulo: null,
        temporada: null,
        volumes: [],
        releituras: [],
        finalizacoes: [],
        resenhaSpoiler: false,
        link: "  ",
        serie: "",
        resenha: "",
      }),
    ]);
    expect(Object.keys((await inserts())[0] ?? {}).sort()).toEqual(
      ["chapter", "cover_url", "last_chapter", "name", "status", "tags", "tipo"].sort()
    );
  });

  // A volta inteira: a linha do arquivo da web entra no aparelho e sai de
  // novo para um arquivo IGUAL — exportar e importar não perdem nada.
  it("o arquivo da web entra e sai igual", async () => {
    const linhas = vetores.obras.map((c) => c.limpa);
    const previa = previaDoBackup({ versao: 1, obras: linhas }, []);
    expect(previa.prontas).toHaveLength(linhas.length);
    await repo.importar(
      ANA,
      previa.prontas.map((p) => p.obra)
    );
    const saida = (await repo.todas(ANA)).map(obraParaBackup);
    const porNome = (a: { name: unknown }, b: { name: unknown }) =>
      String(a.name).localeCompare(String(b.name));
    expect([...saida].sort(porNome)).toEqual([...linhas].sort(porNome));
  });
});

describe("a estante já desceu?", () => {
  it("só depois de uma descida que deu certo, e por conta", async () => {
    esquecerDescidas();
    expect(jaDesceu(ANA)).toBe(false);
    const tabelas = {
      pagina: async () => ({ data: [], error: null }),
    } as unknown as Parameters<typeof descerEstante>[0]["tabelas"];
    await descerEstante({ tabelas, repo, userId: ANA, gatilho: "manual", agora: AGORA });
    expect(jaDesceu(ANA)).toBe(true);
    expect(jaDesceu("bruno")).toBe(false);
    esquecerDescidas();
    expect(jaDesceu(ANA)).toBe(false);
  });
});
