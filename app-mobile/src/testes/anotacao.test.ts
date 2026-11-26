import { criarRepositorio } from "@/recursos/estante/repositorio";
import { criarFila } from "@/sync/fila";
import { bancoDeTeste } from "@/testes/banco-de-teste";
import { uuidDeTeste } from "@/testes/uuid-de-teste";

// ---------- anotação e resenha no repositório (Passo 9c, ADR 0029) ----------
const ANA = "ana";
const AGORA = Date.parse("2026-10-01T15:00:00.000Z");

let banco: ReturnType<typeof bancoDeTeste>;
let fila: ReturnType<typeof criarFila>;
let repo: ReturnType<typeof criarRepositorio>;
let id: string;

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
  id = (await repo.adicionar(ANA, { name: "Berserk" })).id;
  await fila.limparConta(ANA);
});

afterEach(() => banco.fechar());

describe("a anotação", () => {
  it("entra aparada, e viaja na fila com os nomes da web", async () => {
    await repo.mudarNota(ANA, id, "  lida no ônibus  ", true);
    expect(await repo.porId(ANA, id)).toMatchObject({ nota: "lida no ônibus", notaPublica: true });
    expect((await fila.pendentesDe(ANA))[0]?.campos).toEqual({
      notes: "lida no ônibus",
      notes_publica: true,
    });
  });

  it("sem texto não há marca: pedir para publicar o vazio não publica nada", async () => {
    await repo.mudarNota(ANA, id, "   ", true);
    expect(await repo.porId(ANA, id)).toMatchObject({ nota: null, notaPublica: false });
    expect((await fila.pendentesDe(ANA))[0]?.campos).toEqual({
      notes: null,
      notes_publica: false,
    });
  });

  it("reescrever sem marcar despublica: a marca vem de quem pede, nunca do que estava", async () => {
    await repo.mudarNota(ANA, id, "primeira", true);
    await repo.mudarNota(ANA, id, "segunda", false);
    expect(await repo.porId(ANA, id)).toMatchObject({ nota: "segunda", notaPublica: false });
    // a fila funde as duas: o que sobe é o estado final
    expect((await fila.pendentesDe(ANA)).map((o) => o.campos)).toEqual([
      { notes: "segunda", notes_publica: false },
    ]);
  });

  it("a anotação desce do servidor e fica na obra", async () => {
    const real = uuidDeTeste(500);
    await repo.receberDoServidor(ANA, [
      {
        id: real,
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
        resenha: "boa",
        resenhaSpoiler: true,
        nota: "privada",
        notaPublica: false,
        volumes: [],
        temporada: null,
        midiaId: null,
        pubStatus: null,
        link: null,
        atualizadaEm: 1,
      },
    ]);
    expect(await repo.porId(ANA, real)).toMatchObject({
      nota: "privada",
      notaPublica: false,
      resenha: "boa",
      resenhaSpoiler: true,
    });
  });
});

describe("a resenha", () => {
  it("entra aparada, com o spoiler, e sobe como coluna da obra", async () => {
    await repo.mudarResenha(ANA, id, "  Linda.  ", true);
    expect(await repo.porId(ANA, id)).toMatchObject({ resenha: "Linda.", resenhaSpoiler: true });
    expect((await fila.pendentesDe(ANA))[0]?.campos).toEqual({
      resenha: "Linda.",
      resenha_spoiler: true,
    });
  });

  it.each([
    ["vazia", "   ", /Escreva/],
    ["comprida demais", "x".repeat(2001), /2000 caracteres/],
    ["com palavrão", "que merda de final", /m\*\*\*a/],
  ])("%s é recusada antes da fila", async (_nome, texto, motivo) => {
    await expect(repo.mudarResenha(ANA, id, texto, false)).rejects.toMatchObject({
      campo: "resenha",
      message: expect.stringMatching(motivo),
    });
    expect(await fila.pendentesDe(ANA)).toHaveLength(0);
    expect((await repo.porId(ANA, id))?.resenha).toBe(null);
  });
});
