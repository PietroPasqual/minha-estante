import type { ObraDoServidor } from "@/nucleo/conciliar";
import { TAG_ARQUIVO } from "@/nucleo/filtros";
import { criarRepositorio } from "@/recursos/estante/repositorio";
import { criarFila } from "@/sync/fila";
import { bancoDeTeste } from "@/testes/banco-de-teste";
import { uuidDeTeste } from "@/testes/uuid-de-teste";

// ---------- o lote, a pasta e os volumes no caminho de verdade (ADR 0030) ----------
// O lote passa pelas MESMAS regras que a edição de uma obra só (ADR 0028):
// aqui se prova que ele as aplica obra por obra, no SQLite e na fila.
const ANA = "ana";
const AGORA = Date.parse("2026-10-01T15:00:00.000Z");
const CARIMBO = new Date(AGORA).toISOString();

let banco: ReturnType<typeof bancoDeTeste>;
let fila: ReturnType<typeof criarFila>;
let repo: ReturnType<typeof criarRepositorio>;

const A = uuidDeTeste(801);
const B = uuidDeTeste(802);
const C = uuidDeTeste(803);

const doServidor = (id: string, campos: Partial<ObraDoServidor> = {}): ObraDoServidor => ({
  id,
  name: `Obra ${id.slice(-3)}`,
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
  pubStatus: null,
  link: null,
  atualizadaEm: 1_000,
  ...campos,
});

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

const updates = async () =>
  (await fila.pendentesDe(ANA))
    .filter((o) => o.tipo === "update")
    .map((o) => ({ id: o.id, campos: o.campos }));

describe("mudar o status de várias de uma vez", () => {
  it("cada obra ganha a SUA mudança: o salto e a data dependem dela", async () => {
    await repo.receberDoServidor(ANA, [
      doServidor(A),
      doServidor(B, { lastChapter: null }),
      doServidor(C, { chapter: 100 }),
    ]);
    const r = await repo.mudarEmLote(ANA, [A, B, C], { status: "finalizado" });

    expect(r.feitas).toBe(3);
    expect(r.barradas).toBe(0);
    // só A saltou: B não tem total, C já estava no total
    expect(r.voltas).toEqual([
      { id: A, volta: { status: "lendo", finalizacoes: [], chapter: 10 } },
    ]);
    expect(await updates()).toEqual([
      { id: A, campos: { finalizacoes: [CARIMBO], chapter: 100, status: "finalizado" } },
      { id: B, campos: { finalizacoes: [CARIMBO], status: "finalizado" } },
      { id: C, campos: { finalizacoes: [CARIMBO], status: "finalizado" } },
    ]);
    expect(await repo.porId(ANA, A)).toMatchObject({ chapter: 100, status: "finalizado" });
  });

  it("a trava vale por obra: as travadas ficam de fora e são contadas", async () => {
    await repo.receberDoServidor(ANA, [
      doServidor(A),
      doServidor(B, { chapter: 100, status: "finalizado" }),
    ]);
    const r = await repo.mudarEmLote(ANA, [A, B], { status: "em_pausa" });
    expect(r).toEqual({ feitas: 1, barradas: 1, voltas: [] });
    expect((await repo.porId(ANA, B))?.status).toBe("finalizado");
    expect((await updates()).map((u) => u.id)).toEqual([A]);
  });

  it("todas travadas: nada vai para a fila", async () => {
    await repo.receberDoServidor(ANA, [doServidor(A, { chapter: 100, status: "finalizado" })]);
    expect(await repo.mudarEmLote(ANA, [A], { status: "lendo" })).toEqual({
      feitas: 0,
      barradas: 1,
      voltas: [],
    });
    expect(await fila.pendentesDe(ANA)).toHaveLength(0);
  });

  it("favoritar não tem nada com a trava", async () => {
    await repo.receberDoServidor(ANA, [
      doServidor(A),
      doServidor(B, { chapter: 100, status: "finalizado" }),
    ]);
    const r = await repo.mudarEmLote(ANA, [A, B], { favorite: true });
    expect(r).toEqual({ feitas: 2, barradas: 0, voltas: [] });
    expect((await repo.porId(ANA, B))?.favorite).toBe(true);
  });

  it("obra que sumiu é ignorada, e repetida conta uma vez", async () => {
    await repo.receberDoServidor(ANA, [doServidor(A)]);
    const r = await repo.mudarEmLote(ANA, [A, A, uuidDeTeste(999)], { favorite: true });
    expect(r.feitas).toBe(1);
    expect(await updates()).toHaveLength(1);
  });

  it("o desfazer do lote volta as que saltaram, juntas", async () => {
    await repo.receberDoServidor(ANA, [doServidor(A), doServidor(B, { chapter: 3 })]);
    const { voltas } = await repo.mudarEmLote(ANA, [A, B], { status: "finalizado" });
    expect(voltas).toHaveLength(2);
    await repo.desfazerTodas(ANA, voltas);
    expect(await repo.porId(ANA, A)).toMatchObject({
      chapter: 10,
      status: "lendo",
      finalizacoes: [],
    });
    expect(await repo.porId(ANA, B)).toMatchObject({ chapter: 3, status: "lendo" });
  });

  // Uma transação só: se a fila recusar no meio, o SQLite não fica com
  // metade das obras mudadas e a fila com a outra metade.
  it("ou todas gravam, ou nenhuma", async () => {
    await repo.receberDoServidor(ANA, [doServidor(A), doServidor(B)]);
    const original = fila.enfileirar;
    let chamadas = 0;
    fila.enfileirar = async (...args) => {
      chamadas += 1;
      if (chamadas === 2) throw new Error("disco cheio");
      return original(...args);
    };
    await expect(repo.mudarEmLote(ANA, [A, B], { favorite: true })).rejects.toThrow("disco cheio");
    fila.enfileirar = original;
    expect((await repo.porId(ANA, A))?.favorite).toBe(false);
    expect(await fila.pendentesDe(ANA)).toHaveLength(0);
  });
});

describe("arquivar as marcadas", () => {
  it("só as que não estavam arquivadas, e conta essas", async () => {
    await repo.receberDoServidor(ANA, [
      doServidor(A, { tags: ["dark"] }),
      doServidor(B, { tags: [TAG_ARQUIVO] }),
    ]);
    expect(await repo.arquivarEmLote(ANA, [A, B])).toEqual({ arquivadas: 1, semEspaco: 0 });
    expect((await repo.porId(ANA, A))?.tags).toEqual(["dark", TAG_ARQUIVO]);
    expect(await updates()).toEqual([{ id: A, campos: { tags: ["dark", TAG_ARQUIVO] } }]);
  });

  // 30 tags é o teto do banco: a do arquivo seria a 31ª, e o 23514 mandaria
  // a operação para a quarentena com a tela dizendo que arquivou.
  it("obra com as 30 tags do teto não cabe a do arquivo, e é contada", async () => {
    const trinta = Array.from({ length: 30 }, (_, i) => `t${i}`);
    await repo.receberDoServidor(ANA, [doServidor(A, { tags: trinta }), doServidor(B)]);
    expect(await repo.arquivarEmLote(ANA, [A, B])).toEqual({ arquivadas: 1, semEspaco: 1 });
    expect((await updates()).map((u) => u.id)).toEqual([B]);
  });
});

describe("pasta e #tag nas marcadas", () => {
  it("a pasta vai para todas, e a que já estava lá não grava", async () => {
    await repo.receberDoServidor(ANA, [
      doServidor(A),
      doServidor(B, { serie: "Fate" }),
      doServidor(C),
    ]);
    expect(await repo.pastaEmLote(ANA, [A, B, C], "Fate")).toEqual({ mudadas: 2 });
    expect((await repo.porId(ANA, A))?.serie).toBe("Fate");
    expect(await updates()).toEqual([
      { id: A, campos: { serie: "Fate" } },
      { id: C, campos: { serie: "Fate" } },
    ]);
  });

  it("pasta nula tira as obras da pasta", async () => {
    await repo.receberDoServidor(ANA, [doServidor(A, { serie: "Fate" }), doServidor(B)]);
    expect(await repo.pastaEmLote(ANA, [A, B], null)).toEqual({ mudadas: 1 });
    expect((await repo.porId(ANA, A))?.serie).toBeNull();
  });

  it("a tag SOMA à lista de cada obra; quem já tem não muda", async () => {
    await repo.receberDoServidor(ANA, [
      doServidor(A, { tags: ["dark"] }),
      doServidor(B, { tags: ["Drama"] }),
      doServidor(C),
    ]);
    expect(await repo.etiquetarEmLote(ANA, [A, B, C, "sumiu"], "drama")).toEqual({
      etiquetadas: 2,
      jaTinham: 1,
      cheias: 0,
    });
    expect(await updates()).toEqual([
      { id: A, campos: { tags: ["dark", "drama"] } },
      { id: C, campos: { tags: ["drama"] } },
    ]);
  });

  it("obra com as 30 tags não recebe a 31ª, e é contada", async () => {
    const trinta = Array.from({ length: 30 }, (_, i) => `t${i}`);
    await repo.receberDoServidor(ANA, [doServidor(A, { tags: trinta }), doServidor(B)]);
    expect(await repo.etiquetarEmLote(ANA, [A, B], "nova")).toEqual({
      etiquetadas: 1,
      jaTinham: 0,
      cheias: 1,
    });
    expect((await updates()).map((u) => u.id)).toEqual([B]);
  });
});

describe("a pasta é editável", () => {
  it("apara, e sobe como `serie`", async () => {
    await repo.receberDoServidor(ANA, [doServidor(A)]);
    await repo.mudarCampos(ANA, A, { serie: "  Fate  " });
    expect((await repo.porId(ANA, A))?.serie).toBe("Fate");
    expect(await updates()).toEqual([{ id: A, campos: { serie: "Fate" } }]);
  });

  it("vazia é 'sem pasta', e vai como null", async () => {
    await repo.receberDoServidor(ANA, [doServidor(A, { serie: "Fate" })]);
    await repo.mudarCampos(ANA, A, { serie: "   " });
    expect((await repo.porId(ANA, A))?.serie).toBeNull();
    expect(await updates()).toEqual([{ id: A, campos: { serie: null } }]);
  });

  it("acima de 200 caracteres é recusada antes da fila", async () => {
    await repo.receberDoServidor(ANA, [doServidor(A)]);
    await expect(repo.mudarCampos(ANA, A, { serie: "a".repeat(201) })).rejects.toMatchObject({
      campo: "pasta",
    });
    expect(await fila.pendentesDe(ANA)).toHaveLength(0);
  });
});

describe("os volumes e a temporada descem e ficam", () => {
  const mapa = [
    { v: 1, de: 1, ate: 4 },
    { v: 2, de: 5, ate: 10 },
  ];

  it("gravam no SQLite e voltam na leitura", async () => {
    await repo.receberDoServidor(ANA, [doServidor(A, { volumes: mapa, temporada: 2 })]);
    expect(await repo.porId(ANA, A)).toMatchObject({ volumes: mapa, temporada: 2 });
  });

  it("a descida seguinte troca o mapa e apaga a temporada", async () => {
    await repo.receberDoServidor(ANA, [doServidor(A, { volumes: mapa, temporada: 2 })]);
    await repo.receberDoServidor(ANA, [
      doServidor(A, { volumes: [{ v: 1, de: 1, ate: 9 }], temporada: null, atualizadaEm: 2_000 }),
    ]);
    expect(await repo.porId(ANA, A)).toMatchObject({
      volumes: [{ v: 1, de: 1, ate: 9 }],
      temporada: null,
    });
  });

  it("obra criada no aparelho nasce sem mapa", async () => {
    const obra = await repo.adicionar(ANA, { name: "Nova" });
    expect(await repo.porId(ANA, obra.id)).toMatchObject({ volumes: [], temporada: null });
  });

  it("um mapa corrompido no SQLite vira 'sem mapa', e não derruba a estante", async () => {
    await repo.receberDoServidor(ANA, [doServidor(A, { volumes: mapa })]);
    await banco.executar("update obras set volumes = ? where id = ?", ["{quebrado", A]);
    expect((await repo.porId(ANA, A))?.volumes).toEqual([]);
  });
});
