import { criarRepositorio } from "@/recursos/estante/repositorio";
import { criarFila } from "@/sync/fila";
import { bancoDeTeste } from "@/testes/banco-de-teste";
import { uuidDeTeste } from "@/testes/uuid-de-teste";

// ---------- as regras de fim e releitura, no caminho de verdade (ADR 0028) ----------
// O porte é conferido contra a web em releitura.test.ts. Aqui o que se
// prova é que o REPOSITÓRIO as aplica — no SQLite e na fila — porque é ele
// a porta única por onde as quatro telas mexem no capítulo e no status.
const ANA = "ana";
const AGORA = Date.parse("2026-10-01T15:00:00.000Z");
const CARIMBO = new Date(AGORA).toISOString();

let banco: ReturnType<typeof bancoDeTeste>;
let fila: ReturnType<typeof criarFila>;
let repo: ReturnType<typeof criarRepositorio>;

// Uma obra como a descida grava: id real, com total, primeiro capítulo e
// as listas de datas.
const ID = uuidDeTeste(700);
async function semear(campos: Record<string, unknown> = {}) {
  await repo.receberDoServidor(ANA, [
    {
      id: ID,
      name: "Berserk",
      chapter: 373,
      lastChapter: 375,
      status: "lendo",
      tipo: "manga",
      coverUrl: null,
      favorite: false,
      rating: null,
      tags: [],
      serie: null,
      primeiroCapitulo: null,
      releituras: [],
      finalizacoes: ["2025-12-01T10:00:00.000Z"],
      criadaEm: "2025-11-01T10:00:00.000Z",
      resenha: null,
      resenhaSpoiler: false,
      nota: null,
      notaPublica: false,
      volumes: [],
      temporada: null,
      midiaId: null,
      pubStatus: null,
      link: null,
      atualizadaEm: 1_000,
      ...campos,
    },
  ]);
}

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

describe("o + no fim", () => {
  it("atravessar o último capítulo finaliza na MESMA gravação, com a data", async () => {
    await semear({ chapter: 374 });
    const r = await repo.avancar(ANA, ID);

    expect(r).toEqual({
      capitulo: 375,
      mudou: true,
      fim: { volta: { status: "lendo", finalizacoes: ["2025-12-01T10:00:00.000Z"] } },
    });
    expect(await repo.porId(ANA, ID)).toMatchObject({
      chapter: 375,
      status: "finalizado",
      finalizacoes: ["2025-12-01T10:00:00.000Z", CARIMBO],
    });
    const ops = await fila.pendentesDe(ANA);
    expect(ops.find((o) => o.tipo === "update")?.campos).toEqual({
      chapter: 375,
      status: "finalizado",
      finalizacoes: ["2025-12-01T10:00:00.000Z", CARIMBO],
    });
    // o capítulo lido conta na meta como qualquer outro
    expect(ops.find((o) => o.tipo === "leitura")?.campos).toMatchObject({ delta: 1 });
  });

  it("o + não passa do total, e diz por quê", async () => {
    await semear({ chapter: 375, status: "lendo" });
    const r = await repo.avancar(ANA, ID);
    expect(r.mudou).toBe(false);
    expect(r.teto).toMatch(/total cadastrado \(375 capítulos\)/);
    expect(await fila.pendentesDe(ANA)).toHaveLength(0);
  });

  it("quem já estava acima do total não é rebaixado pelo teto", async () => {
    await semear({ chapter: 380, status: "lendo" });
    const r = await repo.avancar(ANA, ID, -1);
    expect(r).toEqual({ capitulo: 379, mudou: true });
  });

  it("obra finalizada não mexe no capítulo, nem para cima nem para baixo", async () => {
    await semear({ chapter: 10, lastChapter: null, status: "finalizado" });
    expect(await repo.avancar(ANA, ID)).toEqual({ capitulo: 10, mudou: false, travada: true });
    expect(await repo.avancar(ANA, ID, -1)).toMatchObject({ travada: true });
    expect(await fila.pendentesDe(ANA)).toHaveLength(0);
  });

  it("desfazer o fim volta status e datas, e deixa o capítulo onde está", async () => {
    await semear({ chapter: 374 });
    const r = await repo.avancar(ANA, ID);
    await repo.desfazer(ANA, ID, r.fim!.volta);
    expect(await repo.porId(ANA, ID)).toMatchObject({
      chapter: 375,
      status: "lendo",
      finalizacoes: ["2025-12-01T10:00:00.000Z"],
    });
    // A fila funde os updates da mesma obra (`consolidar`): o que sobe ao
    // servidor é o estado final — o capítulo do fim, sem a finalização.
    const updates = (await fila.pendentesDe(ANA)).filter((o) => o.tipo === "update");
    expect(updates).toHaveLength(1);
    expect(updates[0]?.campos).toEqual({
      chapter: 375,
      status: "lendo",
      finalizacoes: ["2025-12-01T10:00:00.000Z"],
    });
  });
});

describe("mudar o status", () => {
  it("marcar Finalizado leva o capítulo ao total, carimba, e devolve como desfazer", async () => {
    await semear({ chapter: 100 });
    const r = await repo.mudarCampos(ANA, ID, { status: "finalizado" });
    expect(r.volta).toEqual({
      status: "lendo",
      finalizacoes: ["2025-12-01T10:00:00.000Z"],
      chapter: 100,
    });
    expect(await repo.porId(ANA, ID)).toMatchObject({ chapter: 375, status: "finalizado" });

    // O salto tranca a obra; o desfazer é a saída que a trava não bloqueia.
    await repo.desfazer(ANA, ID, r.volta!);
    expect(await repo.porId(ANA, ID)).toMatchObject({ chapter: 100, status: "lendo" });
  });

  it("quem acabou os capítulos não troca de status à mão — e nada vai para a fila", async () => {
    await semear({ chapter: 375, status: "finalizado" });
    await expect(repo.mudarCampos(ANA, ID, { status: "lendo" })).rejects.toMatchObject({
      campo: "status",
      message: expect.stringMatching(/use Reler para começar de novo/),
    });
    expect(await fila.pendentesDe(ANA)).toHaveLength(0);
  });

  it("marcada à mão sem total continua livre", async () => {
    await semear({ chapter: 10, lastChapter: null, status: "finalizado" });
    await repo.mudarCampos(ANA, ID, { status: "em_pausa" });
    expect((await repo.porId(ANA, ID))?.status).toBe("em_pausa");
  });

  it("de Finalizado para Finalizado não ganha data nova", async () => {
    await semear({ chapter: 10, lastChapter: null, status: "finalizado" });
    await repo.mudarCampos(ANA, ID, { status: "finalizado" });
    expect((await fila.pendentesDe(ANA))[0]?.campos).toEqual({ status: "finalizado" });
  });
});

describe("o Reler", () => {
  it("volta para antes do primeiro capítulo, para Lendo, e guarda a data", async () => {
    await semear({ chapter: 375, status: "finalizado", primeiroCapitulo: 5 });
    const { mudanca, volta } = await repo.reler(ANA, ID);
    expect(mudanca).toEqual({ chapter: 4, status: "lendo", releituras: [CARIMBO] });
    expect(volta).toEqual({ status: "finalizado", chapter: 375, releituras: [] });
    expect(await repo.porId(ANA, ID)).toMatchObject({
      chapter: 4,
      status: "lendo",
      releituras: [CARIMBO],
    });
    expect((await fila.pendentesDe(ANA))[0]?.campos).toEqual(mudanca);
  });

  it("o Reler se desfaz: capítulo, status e lista voltam ao que eram", async () => {
    await semear({ chapter: 375, status: "finalizado" });
    const { volta } = await repo.reler(ANA, ID);
    await repo.desfazer(ANA, ID, volta);
    expect(await repo.porId(ANA, ID)).toMatchObject({
      chapter: 375,
      status: "finalizado",
      releituras: [],
    });
  });

  it("recomeçar não é ler: nenhuma linha de leitura nasce", async () => {
    await semear({ chapter: 375, status: "finalizado" });
    await repo.reler(ANA, ID);
    expect(await repo.leituras.todasDaObra(ANA, ID)).toHaveLength(0);
  });

  it("depois do Reler o + volta a andar", async () => {
    await semear({ chapter: 375, status: "finalizado" });
    await repo.reler(ANA, ID);
    expect(await repo.avancar(ANA, ID)).toEqual({ capitulo: 1, mudou: true });
  });
});

describe("as colunas novas", () => {
  it("descem, ficam no SQLite e voltam na leitura", async () => {
    await semear({ primeiroCapitulo: 3, releituras: ["2026-01-01T00:00:00.000Z"] });
    expect(await repo.porId(ANA, ID)).toMatchObject({
      primeiroCapitulo: 3,
      releituras: ["2026-01-01T00:00:00.000Z"],
      finalizacoes: ["2025-12-01T10:00:00.000Z"],
      criadaEm: "2025-11-01T10:00:00.000Z",
    });
  });

  // Releu na web: a descida seguinte tem de trazer a data e o recomeço.
  it("a descida seguinte atualiza as listas e o primeiro capítulo", async () => {
    await semear();
    await semear({
      primeiroCapitulo: 2,
      releituras: ["2026-09-01T00:00:00.000Z"],
      finalizacoes: [],
      criadaEm: "2025-10-01T10:00:00.000Z",
      atualizadaEm: 2_000,
    });
    expect(await repo.porId(ANA, ID)).toMatchObject({
      primeiroCapitulo: 2,
      releituras: ["2026-09-01T00:00:00.000Z"],
      finalizacoes: [],
      criadaEm: "2025-10-01T10:00:00.000Z",
    });
  });

  it("obra criada no aparelho nasce com as listas vazias e o carimbo de agora", async () => {
    const obra = await repo.adicionar(ANA, { name: "Nova" });
    expect(await repo.porId(ANA, obra.id)).toMatchObject({
      releituras: [],
      finalizacoes: [],
      primeiroCapitulo: null,
      criadaEm: CARIMBO,
    });
  });

  it("um aparelho com a tabela antiga ganha as colunas novas no preparar", async () => {
    const velho = bancoDeTeste();
    await velho.executar(
      `create table obras (
         id text not null, user_id text not null, name text not null,
         chapter real not null default 0, last_chapter real,
         status text not null default 'lendo', tipo text not null default 'manga',
         cover_url text, favorite integer not null default 0, rating real,
         tags text not null default '[]', updated_at integer not null,
         primary key (id, user_id))`
    );
    await velho.executar(`insert into obras (id, user_id, name, updated_at) values (?, ?, ?, ?)`, [
      ID,
      ANA,
      "De antes",
      1,
    ]);
    const f = criarFila(velho, () => AGORA);
    const r = criarRepositorio(
      velho,
      f,
      () => AGORA,
      () => uuidDeTeste(1)
    );
    await f.preparar();
    await r.preparar();
    const nomes = (await velho.todas<{ name: string }>("pragma table_info(obras)")).map(
      (c) => c.name
    );
    expect(nomes).toEqual(
      expect.arrayContaining([
        "serie",
        "first_chapter",
        "releituras",
        "finalizacoes",
        "created_at",
        "resenha",
        "resenha_spoiler",
        "nota",
        "nota_publica",
        "temporada",
        "volumes",
        "midia_id",
        "pub_status",
      ])
    );
    expect(await r.porId(ANA, ID)).toMatchObject({
      releituras: [],
      finalizacoes: [],
      primeiroCapitulo: null,
      criadaEm: null,
      volumes: [],
      temporada: null,
    });
    velho.fechar();
  });
});
