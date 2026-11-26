import type { ObraDoServidor } from "@/nucleo/conciliar";
import { criarRepositorio } from "@/recursos/estante/repositorio";
import { criarFila } from "@/sync/fila";
import { bancoDeTeste } from "@/testes/banco-de-teste";
import { uuidDeTeste } from "@/testes/uuid-de-teste";

// ---------- editar a obra por inteiro, no caminho de verdade (ADR 0034) ----------
// A porta única grava no SQLite e enfileira, numa transação; aqui se prova
// o que sobe, como sobe, e o que é recusado antes de virar quarentena.
const ANA = "ana";
const AGORA = Date.parse("2026-10-01T18:00:00.000Z");

let banco: ReturnType<typeof bancoDeTeste>;
let fila: ReturnType<typeof criarFila>;
let repo: ReturnType<typeof criarRepositorio>;

const A = uuidDeTeste(851);
const MIDIA = uuidDeTeste(852);

const doServidor = (campos: Partial<ObraDoServidor> = {}): ObraDoServidor => ({
  id: A,
  name: "Dark",
  chapter: 5,
  lastChapter: 26,
  status: "lendo",
  tipo: "serie",
  coverUrl: "https://capa.exemplo/antiga.jpg",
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
  volumes: [
    { v: 1, de: 1, ate: 10 },
    { v: 2, de: 11, ate: 18 },
  ],
  temporada: 2,
  midiaId: MIDIA,
  pubStatus: "finalizada",
  link: "netflix.com/title/80100172",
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
  await repo.receberDoServidor(ANA, [doServidor()]);
});

afterEach(() => banco.fechar());

const subiu = async () =>
  (await fila.pendentesDe(ANA)).filter((o) => o.tipo === "update").map((o) => o.campos);

describe("o que a edição grava e sobe", () => {
  it("o link desce, mora no aparelho, e a descida seguinte o atualiza", async () => {
    expect((await repo.porId(ANA, A))?.link).toBe("netflix.com/title/80100172");
    await repo.receberDoServidor(ANA, [doServidor({ link: "https://outro.exemplo/x" })]);
    expect((await repo.porId(ANA, A))?.link).toBe("https://outro.exemplo/x");
  });

  it("tipo, capa, link, capítulo inicial, temporada, mapa e vínculo, numa operação", async () => {
    await repo.mudarCampos(ANA, A, {
      tipo: "anime",
      coverUrl: "  https://capa.exemplo/nova.jpg  ",
      link: "  https://www.crunchyroll.com/x  ",
      primeiroCapitulo: 0,
      temporada: 3,
      volumes: [
        { v: 2, de: 13, ate: 24 },
        { v: 1, de: 1, ate: 12 },
      ],
      midiaId: null,
    });
    const [campos] = await subiu();
    expect(campos).toEqual({
      tipo: "anime",
      cover_url: "https://capa.exemplo/nova.jpg",
      link: "https://www.crunchyroll.com/x",
      first_chapter: 0,
      temporada: 3,
      // ordenado pelo capítulo inicial
      volumes: [
        { v: 1, de: 1, ate: 12 },
        { v: 2, de: 13, ate: 24 },
      ],
      // o null SOBE: a obra deixa de apontar para a mídia do outro tipo
      midia_id: null,
    });
    expect(await repo.porId(ANA, A)).toMatchObject({
      tipo: "anime",
      coverUrl: "https://capa.exemplo/nova.jpg",
      link: "https://www.crunchyroll.com/x",
      primeiroCapitulo: 0,
      temporada: 3,
      volumes: [
        { v: 1, de: 1, ate: 12 },
        { v: 2, de: 13, ate: 24 },
      ],
      midiaId: null,
    });
  });

  it("vazio é 'sem': capa, link e mapa vão como null para o servidor", async () => {
    await repo.mudarCampos(ANA, A, { coverUrl: "  ", link: "", volumes: [], temporada: null });
    expect(await subiu()).toEqual([
      { cover_url: null, link: null, temporada: null, volumes: null },
    ]);
    // no aparelho o mapa vazio é lista vazia (a coluna é not null)
    expect(await repo.porId(ANA, A)).toMatchObject({
      coverUrl: null,
      link: null,
      temporada: null,
      volumes: [],
    });
  });

  it("o mapa guarda só o que faz sentido, e só os três campos", async () => {
    await repo.mudarCampos(ANA, A, {
      volumes: [
        { v: 1, de: 1, ate: 4 },
        { v: 2, de: 10, ate: 5 },
      ],
    });
    expect(await subiu()).toEqual([{ volumes: [{ v: 1, de: 1, ate: 4 }] }]);
  });

  it("o vínculo só aceita uuid: outra coisa vira desvincular", async () => {
    await repo.mudarCampos(ANA, A, { midiaId: "tmp_123" });
    expect(await subiu()).toEqual([{ midia_id: null }]);
  });

  it("tipo fora dos seis não grava (o CHECK o recusaria na quarentena)", async () => {
    await repo.mudarCampos(ANA, A, { tipo: "podcast" as never, link: "x" });
    expect(await subiu()).toEqual([{ link: "x" }]);
    expect((await repo.porId(ANA, A))?.tipo).toBe("serie");
  });
});

describe("o que é recusado antes de virar quarentena", () => {
  it.each([
    [{ coverUrl: "http://capa.exemplo/insegura.jpg" }, "capa"],
    [{ link: "x".repeat(2001) }, "link"],
    [{ primeiroCapitulo: -1 }, "capituloInicial"],
    [{ primeiroCapitulo: 1_000_000 }, "capituloInicial"],
    [{ temporada: 0 }, "temporada"],
    [{ temporada: 2.5 }, "temporada"],
    [{ volumes: Array(501).fill({ v: 1, de: 1, ate: 1 }) }, "volumes"],
  ])("%j", async (campos, campo) => {
    await expect(repo.mudarCampos(ANA, A, campos)).rejects.toMatchObject({ campo });
    expect(await subiu()).toEqual([]);
  });

  it("os nulos passam: apagar não é valor ruim", async () => {
    await repo.mudarCampos(ANA, A, { coverUrl: null, link: null, primeiroCapitulo: null });
    expect(await subiu()).toEqual([{ cover_url: null, link: null, first_chapter: null }]);
  });
});
