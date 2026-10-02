import {
  FalhaDoLote,
  contarNotas,
  fraseDaFalhaDoLote,
  fraseDoLote,
  marcarTodasAsNotas,
  type FonteDasNotas,
} from "@/recursos/estante/notasEmLote";
import { criarRepositorio } from "@/recursos/estante/repositorio";
import { NOME_DA_TRAVA } from "@/sync/enviar";
import { criarFila } from "@/sync/fila";
import { bancoDeTeste } from "@/testes/banco-de-teste";
import { uuidDeTeste } from "@/testes/uuid-de-teste";

// ---------- as anotações no perfil, em lote (Passo 12e, ADR 0041) ----------
const ANA = "ana";
const BRUNO = "bruno";
const AGORA = Date.parse("2026-10-02T15:00:00.000Z");
const DEPOIS = AGORA + 60_000;

describe("no aparelho: a marca e a fila", () => {
  let banco: ReturnType<typeof bancoDeTeste>;
  let fila: ReturnType<typeof criarFila>;
  let repo: ReturnType<typeof criarRepositorio>;
  let relogio = AGORA;
  let n = 0;

  beforeEach(async () => {
    banco = bancoDeTeste();
    relogio = AGORA;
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

  async function obra(userId: string, nome: string, nota: string | null, publica: boolean) {
    const { id } = await repo.adicionar(userId, { name: nome });
    if (nota !== null) await repo.mudarNota(userId, id, nota, publica);
    return id;
  }

  it("muda a marca de toda obra com texto, e só dela — sem subir nenhuma em Recentes", async () => {
    const comNota = await obra(ANA, "Berserk", "lida no ônibus", true);
    const outra = await obra(ANA, "Vagabond", "releitura", false);
    const semNota = await obra(ANA, "Monster", null, false);
    const doBruno = await obra(BRUNO, "Pluto", "do bruno", true);
    await fila.limparConta(ANA);
    relogio = DEPOIS;

    expect(await repo.marcarNotas(ANA, false)).toBe(0);

    expect(await repo.porId(ANA, comNota)).toMatchObject({
      notaPublica: false,
      atualizadaEm: AGORA,
    });
    expect(await repo.porId(ANA, outra)).toMatchObject({ notaPublica: false, atualizadaEm: AGORA });
    expect(await repo.porId(ANA, semNota)).toMatchObject({ nota: null, notaPublica: false });
    expect(await repo.porId(BRUNO, doBruno)).toMatchObject({ notaPublica: true });
    // nada pendente, nada a reescrever: o banco já mudou
    expect(await fila.pendentesDe(ANA)).toEqual([]);

    await repo.marcarNotas(ANA, true);
    expect(await repo.porId(ANA, comNota)).toMatchObject({ notaPublica: true });
    expect(await repo.porId(ANA, outra)).toMatchObject({ notaPublica: true });
    expect(await repo.porId(ANA, semNota)).toMatchObject({ notaPublica: false });
  });

  it("a edição offline pendente leva a marca nova — senão desfaria o lote ao subir", async () => {
    const id = await obra(ANA, "Berserk", "x", false);
    await fila.limparConta(ANA);
    await repo.mudarNota(ANA, id, "lida no ônibus", true);

    expect(await repo.marcarNotas(ANA, false)).toBe(1);

    expect((await fila.pendentesDe(ANA)).map((o) => [o.tipo, o.id, o.campos])).toEqual([
      ["update", id, { notes: "lida no ônibus", notes_publica: false }],
    ]);
  });

  it("a obra que ainda não subiu: a marca nova vai dentro do insert", async () => {
    const id = await obra(ANA, "Berserk", "nova", true);

    await repo.marcarNotas(ANA, false);

    const ops = await fila.pendentesDe(ANA);
    expect(ops).toHaveLength(1);
    expect(ops[0]).toMatchObject({ tipo: "insert", tmp: id });
    expect(ops[0]?.campos).toMatchObject({ notes: "nova", notes_publica: false });
  });

  it("a edição que já está no ar ganha uma sucessora, que sobe depois dela", async () => {
    const id = await obra(ANA, "Berserk", "x", false);
    await fila.limparConta(ANA);
    await repo.mudarNota(ANA, id, "no ar", true);
    await fila.reivindicar(ANA);

    await repo.marcarNotas(ANA, false);

    const ops = await fila.pendentesDe(ANA);
    expect(ops.map((o) => [o.noAr, o.campos])).toEqual([
      [true, { notes: "no ar", notes_publica: true }],
      [false, { notes: "no ar", notes_publica: false }],
    ]);
  });

  it("a edição pendente que já apagou o texto não é reescrita", async () => {
    const id = await obra(ANA, "Berserk", "x", true);
    await fila.limparConta(ANA);
    await repo.mudarNota(ANA, id, "   ", true);

    expect(await repo.marcarNotas(ANA, true)).toBe(0);
    expect((await fila.pendentesDe(ANA)).map((o) => o.campos)).toEqual([
      { notes: null, notes_publica: false },
    ]);
  });

  it("o que não é anotação na fila fica como está", async () => {
    const id = await obra(ANA, "Berserk", "x", true);
    await fila.limparConta(ANA);
    await repo.mudarCampos(ANA, id, { favorite: true });
    const antes = await fila.pendentesDe(ANA);

    expect(await repo.marcarNotas(ANA, false)).toBe(0);
    expect(await fila.pendentesDe(ANA)).toEqual(antes);
  });

  it("e a fila de outra conta, também", async () => {
    const id = await obra(BRUNO, "Pluto", "do bruno", true);
    await repo.marcarNotas(ANA, false);
    expect((await fila.pendentesDe(BRUNO))[0]?.campos).toMatchObject({ notes_publica: true });
    expect(await repo.porId(BRUNO, id)).toMatchObject({ notaPublica: true });
  });
});

describe("a ordem: a trava, o banco, o aparelho", () => {
  function pecas(campos: Partial<FonteDasNotas> = {}, livre = true) {
    const passos: string[] = [];
    const fila = {
      tomarTrava: jest.fn(async (nome: string, dono: string) => {
        passos.push(`trava ${nome} ${dono}`);
        return livre;
      }),
      soltarTrava: jest.fn(async () => void passos.push("solta")),
    };
    const fonte: FonteDasNotas = {
      marcar: jest.fn(async (u: string, p: boolean) => {
        passos.push(`banco ${u} ${p}`);
        return { data: [{ obra_id: "a" }, { obra_id: "b" }], error: null };
      }),
      ...campos,
    };
    const marcarNoAparelho = jest.fn(async (u: string, p: boolean) => {
      passos.push(`aparelho ${u} ${p}`);
    });
    return { passos, fila, fonte, marcarNoAparelho, processo: "lote-1" };
  }

  it("com a trava da sincronização: o banco primeiro, o aparelho depois, e a trava solta", async () => {
    const p = pecas();
    expect(await marcarTodasAsNotas(p, ANA, false)).toBe(2);
    expect(p.passos).toEqual([
      `trava ${NOME_DA_TRAVA} lote-1`,
      "banco ana false",
      "aparelho ana false",
      "solta",
    ]);
  });

  it("com a sincronização rodando, nada acontece", async () => {
    const p = pecas({}, false);
    const e = await marcarTodasAsNotas(p, ANA, true).catch((x: unknown) => x);
    expect(e).toMatchObject({ etapa: "ocupada" });
    expect(p.passos).toEqual([`trava ${NOME_DA_TRAVA} lote-1`]);
  });

  it("o banco que falha: o aparelho não muda, e a trava solta", async () => {
    const p = pecas({
      marcar: async () => ({ data: null, error: { code: "42501", message: "rls" } }),
    });
    const e = (await marcarTodasAsNotas(p, ANA, true).catch((x: unknown) => x)) as FalhaDoLote;
    expect(e).toBeInstanceOf(FalhaDoLote);
    expect([e.etapa, e.codigo, e.message]).toEqual(["servidor", "42501", "rls"]);
    expect(p.marcarNoAparelho).not.toHaveBeenCalled();
    expect(p.passos.at(-1)).toBe("solta");
  });

  it("a resposta sem a lista não é confirmação", async () => {
    const p = pecas({ marcar: async () => ({ data: null, error: null }) });
    await expect(marcarTodasAsNotas(p, ANA, true)).rejects.toMatchObject({ etapa: "servidor" });
    expect(p.marcarNoAparelho).not.toHaveBeenCalled();
  });

  it("o erro sem código nem mensagem ainda é erro", async () => {
    const p = pecas({ marcar: async () => ({ data: null, error: {} }) });
    const e = (await marcarTodasAsNotas(p, ANA, true).catch((x: unknown) => x)) as FalhaDoLote;
    expect([e.etapa, e.codigo, e.message]).toEqual(["servidor", "", ""]);
  });

  it("o aparelho que falha depois do banco: dito como tal, e a trava solta", async () => {
    const p = pecas();
    p.marcarNoAparelho.mockRejectedValueOnce(new Error("disco"));
    const e = (await marcarTodasAsNotas(p, ANA, false).catch((x: unknown) => x)) as FalhaDoLote;
    expect([e.etapa, e.message]).toEqual(["aparelho", "disco"]);
    expect(p.passos.at(-1)).toBe("solta");
    p.marcarNoAparelho.mockRejectedValueOnce("sem Error");
    await expect(marcarTodasAsNotas(p, ANA, false)).rejects.toMatchObject({
      etapa: "aparelho",
      message: "o aparelho não acompanhou",
    });
  });
});

describe("o que a tela diz", () => {
  it("as frases da web", () => {
    expect(fraseDoLote(0, true)).toBe("Nada a mudar: nenhuma anotação estava nesse estado.");
    expect(fraseDoLote(1, true)).toBe("1 anotação aparece no seu perfil.");
    expect(fraseDoLote(3, true)).toBe("3 anotações aparecem no seu perfil.");
    expect(fraseDoLote(1, false)).toBe("1 anotação saiu do seu perfil.");
    expect(fraseDoLote(3, false)).toBe("3 anotações saíram do seu perfil.");
  });

  it("cada falha com a sua frase", () => {
    expect(fraseDaFalhaDoLote(new FalhaDoLote("ocupada", "x"))).toMatch(
      /^A estante está sincronizando agora\. Nada mudou/
    );
    expect(fraseDaFalhaDoLote(new FalhaDoLote("aparelho", "x"))).toMatch(
      /^As anotações mudaram no servidor, mas este aparelho/
    );
    for (const e of [new FalhaDoLote("servidor", "x"), new TypeError("Network request failed")]) {
      expect(fraseDaFalhaDoLote(e)).toBe(
        "Não deu para mudar as anotações agora. Nada mudou: confira a internet e tente de novo."
      );
    }
  });

  it("as contas: texto em branco não é anotação", () => {
    expect(
      contarNotas([
        { nota: "a", notaPublica: true },
        { nota: "b", notaPublica: false },
        { nota: "  ", notaPublica: true },
        { nota: null, notaPublica: false },
      ])
    ).toEqual({ comTexto: 2, aPublicar: 1, aEsconder: 1 });
    expect(contarNotas([])).toEqual({ comTexto: 0, aPublicar: 0, aEsconder: 0 });
  });
});
