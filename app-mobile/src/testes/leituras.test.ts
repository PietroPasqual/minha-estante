import { DatabaseSync } from "node:sqlite";

import { resumirSemana } from "@/nucleo/resumo";
import { calcularStreak } from "@/nucleo/streak";
import { criarRepositorio } from "@/recursos/estante/repositorio";
import { criarLeituras } from "@/recursos/leituras/repositorio";
import { criarFila, type BancoLocal } from "@/sync/fila";
import { uuidDeTeste } from "@/testes/uuid-de-teste";

function bancoDeTeste(): BancoLocal & { fechar(): void } {
  const db = new DatabaseSync(":memory:");
  let dentro = false;
  return {
    async executar(sql, params = []) {
      db.prepare(sql).run(...(params as never[]));
    },
    async primeira<T>(sql: string, params: readonly unknown[] = []) {
      return ((db.prepare(sql).get(...(params as never[])) as T) ?? null) as T | null;
    },
    async todas<T>(sql: string, params: readonly unknown[] = []) {
      return db.prepare(sql).all(...(params as never[])) as T[];
    },
    async transacao<T>(tarefa: () => Promise<T>) {
      if (dentro) return tarefa();
      dentro = true;
      db.exec("begin immediate");
      try {
        const r = await tarefa();
        db.exec("commit");
        return r;
      } catch (e) {
        db.exec("rollback");
        throw e;
      } finally {
        dentro = false;
      }
    },
    fechar: () => db.close(),
  };
}

const ANA = "ana";
const BRUNO = "bruno";
const DESDE = "2000-01-01T00:00:00.000Z";

describe("a história de leitura local", () => {
  let banco: ReturnType<typeof bancoDeTeste>;
  let leituras: ReturnType<typeof criarLeituras>;

  beforeEach(async () => {
    banco = bancoDeTeste();
    leituras = criarLeituras(banco);
    await leituras.preparar();
  });

  afterEach(() => banco.fechar());

  it("o esquema pode ser aplicado duas vezes", async () => {
    await expect(leituras.preparar()).resolves.toBeUndefined();
  });

  // ---------- o mesmo id chegando duas vezes não conta duas vezes ----------
  // O id local é o `opId` que a fila manda como chave primária no servidor.
  // Quando a recarga traz a mesma leitura de volta, ela tem de ser a MESMA
  // linha — senão um `+1` feito no metrô viraria dois capítulos na meta
  // assim que o celular reencontrasse a rede.
  it("absorver a mesma leitura duas vezes não duplica", async () => {
    const linha = { id: "op-1", obraId: "o1", delta: 3, createdAt: "2026-03-09T20:00:00.000Z" };
    await leituras.absorver(ANA, [linha]);
    await leituras.absorver(ANA, [linha, { ...linha, id: "op-2" }]);

    const todas = await leituras.desde(ANA, DESDE);
    expect(todas).toHaveLength(2);
    expect(todas.reduce((s, l) => s + l.delta, 0)).toBe(6);
  });

  it("o delta que volta do servidor não sobrescreve o local com outro valor", async () => {
    await leituras.absorver(ANA, [
      { id: "op-1", obraId: "o1", delta: 3, createdAt: "2026-03-09T20:00:00.000Z" },
    ]);
    await leituras.absorver(ANA, [
      { id: "op-1", obraId: "o1", delta: 999, createdAt: "2026-03-09T20:00:00.000Z" },
    ]);

    expect((await leituras.desde(ANA, DESDE))[0]?.delta).toBe(3);
  });

  it("absorver lista vazia não abre transação à toa", async () => {
    expect(await leituras.absorver(ANA, [])).toBe(0);
  });

  it("a janela corta pelo carimbo", async () => {
    await leituras.absorver(ANA, [
      { id: "a", obraId: "o", delta: 1, createdAt: "2026-03-09T10:00:00.000Z" },
      { id: "b", obraId: "o", delta: 1, createdAt: "2025-01-01T10:00:00.000Z" },
    ]);

    expect(await leituras.desde(ANA, "2026-01-01T00:00:00.000Z")).toHaveLength(1);
  });

  it("a história é por conta", async () => {
    await leituras.absorver(BRUNO, [
      { id: "a", obraId: "o", delta: 9, createdAt: "2026-03-09T10:00:00.000Z" },
    ]);
    expect(await leituras.desde(ANA, DESDE)).toHaveLength(0);

    await leituras.absorver(ANA, [
      { id: "a", obraId: "o", delta: 1, createdAt: "2026-03-09T10:00:00.000Z" },
    ]);
    expect((await leituras.desde(ANA, DESDE))[0]?.delta).toBe(1);
    expect((await leituras.desde(BRUNO, DESDE))[0]?.delta).toBe(9);
  });

  it("sair da conta leva a história junto, e só a dela", async () => {
    await leituras.absorver(ANA, [{ id: "a", obraId: "o", delta: 1, createdAt: DESDE }]);
    await leituras.absorver(BRUNO, [{ id: "b", obraId: "o", delta: 1, createdAt: DESDE }]);
    await leituras.limparConta(ANA);

    expect(await leituras.desde(ANA, DESDE)).toHaveLength(0);
    expect(await leituras.desde(BRUNO, DESDE)).toHaveLength(1);
  });
});

describe("o +1 alimenta a sequência sem esperar a rede", () => {
  let banco: ReturnType<typeof bancoDeTeste>;
  let repo: ReturnType<typeof criarRepositorio>;
  let relogio = new Date("2026-03-09T20:00:00").getTime();

  beforeEach(async () => {
    banco = bancoDeTeste();
    relogio = new Date("2026-03-09T20:00:00").getTime();
    let n = 0;
    const fila = criarFila(banco, () => relogio);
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

  it("a leitura entra na história local na mesma transação do capítulo", async () => {
    const obra = await repo.adicionar(ANA, { name: "Berserk" });
    await repo.avancar(ANA, obra.id);

    const historia = await repo.leituras.desde(ANA, DESDE);
    expect(historia).toHaveLength(1);
    expect(historia[0]?.delta).toBe(1);
  });

  // ---------- o id da linha local É o opId que sobe ----------
  // Não é detalhe de implementação: é a única coisa que impede a cópia do
  // servidor de virar uma segunda leitura quando a fila esvaziar.
  it("o id da linha local é o mesmo opId que a fila envia", async () => {
    const obra = await repo.adicionar(ANA, { name: "X" });
    await repo.avancar(ANA, obra.id);

    const daFila = (await repo.leituras.todasDaObra(ANA, obra.id))[0];
    const naFila = (await criarFila(banco, () => relogio).pendentesDe(ANA)).find(
      (o) => o.tipo === "leitura"
    );
    expect(daFila?.id).toBe(naFila?.campos.opId);
  });

  it("três dias seguidos de +1 dão sequência de três", async () => {
    const obra = await repo.adicionar(ANA, { name: "X" });
    for (const dia of ["2026-03-07", "2026-03-08", "2026-03-09"]) {
      relogio = new Date(`${dia}T20:00:00`).getTime();
      await repo.avancar(ANA, obra.id);
    }

    const historia = await repo.leituras.desde(ANA, DESDE);
    expect(calcularStreak(historia, "2026-03-09")).toEqual({ atual: 3, hojeLido: true });
  });

  it("apagar a obra leva a história dela — a FK do servidor faz o mesmo", async () => {
    const obra = await repo.adicionar(ANA, { name: "X" });
    await repo.avancar(ANA, obra.id);
    await repo.apagar(ANA, obra.id);

    expect(await repo.leituras.desde(ANA, DESDE)).toHaveLength(0);
  });

  it("remapear o tmp_ arrasta a história para o id real", async () => {
    const obra = await repo.adicionar(ANA, { name: "X" });
    await repo.avancar(ANA, obra.id);
    await repo.remapear(ANA, obra.id, "id-do-servidor");

    expect(await repo.leituras.todasDaObra(ANA, obra.id)).toHaveLength(0);
    expect(await repo.leituras.todasDaObra(ANA, "id-do-servidor")).toHaveLength(1);
  });
});

// ---------- o "−" é a terceira coisa que o capítulo pode fazer ----------
// Ele não sobe (`leituras_delta_check` exige delta > 0 e a web também não
// grava nada), mas tem de descontar da barra da semana — senão colocar e
// tirar deixa +1 ali para sempre, que é o relato do dono sobre a web.
describe("recuar o capítulo", () => {
  let banco: ReturnType<typeof bancoDeTeste>;
  let fila: ReturnType<typeof criarFila>;
  let repo: ReturnType<typeof criarRepositorio>;
  let relogio = 0;

  const emQue = (local: string) => {
    relogio = new Date(local).getTime();
  };

  beforeEach(async () => {
    banco = bancoDeTeste();
    emQue("2026-03-11T20:00:00");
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

  const semana = async () =>
    resumirSemana(await repo.leituras.desde(ANA, DESDE), new Date(relogio)).lidos;

  it("coloca e tira dá zero na barra, com horas de intervalo", async () => {
    const obra = await repo.adicionar(ANA, { name: "X" });
    emQue("2026-03-11T10:00:00");
    await repo.avancar(ANA, obra.id, 3);
    emQue("2026-03-11T18:30:00");
    await repo.avancar(ANA, obra.id, -3);

    expect(await semana()).toBe(0);
  });

  it("mas o dia continua na sequência — corrigir um engano não apaga o dia", async () => {
    const obra = await repo.adicionar(ANA, { name: "X" });
    emQue("2026-03-11T10:00:00");
    await repo.avancar(ANA, obra.id, 3);
    emQue("2026-03-11T18:30:00");
    await repo.avancar(ANA, obra.id, -3);

    const r = resumirSemana(await repo.leituras.desde(ANA, DESDE), new Date(relogio));
    expect(r).toMatchObject({ streak: 1, hojeLido: true });
  });

  // ---------- a linha negativa NÃO sobe ----------
  // `leituras_delta_check` exige `delta > 0`: mandar uma volta 23514, que a
  // fila classifica como permanente. Ela morreria na quarentena de toda
  // pessoa que já corrigiu um capítulo.
  it("a devolução não entra na fila — só o capítulo novo sobe", async () => {
    const obra = await repo.adicionar(ANA, { name: "X" });
    await repo.avancar(ANA, obra.id, 3);
    await fila.limparConta(ANA);
    await repo.avancar(ANA, obra.id, -1);

    const pendentes = await fila.pendentesDe(ANA);
    expect(pendentes.map((o) => o.tipo)).toEqual(["update"]);
    expect(pendentes[0]?.campos).toEqual({ chapter: 2 });
  });

  it("a linha local da devolução é marcada como local", async () => {
    const obra = await repo.adicionar(ANA, { name: "X" });
    await repo.avancar(ANA, obra.id, 3);
    await repo.avancar(ANA, obra.id, -1);

    const linhas = await repo.leituras.todasDaObra(ANA, obra.id);
    const negativa = linhas.find((l) => l.delta < 0);
    expect(negativa?.id).toMatch(/^local_/);
  });

  // ---------- o teto é o que ESTA obra pôs nesta semana ----------
  // Sem ele, apertar `−` numa obra lida na semana passada tiraria da barra
  // de agora capítulos que ela nunca pôs lá.
  it("não devolve o que a obra não pôs nesta semana", async () => {
    const obra = await repo.adicionar(ANA, { name: "X" });
    emQue("2026-03-04T10:00:00");
    await repo.avancar(ANA, obra.id, 10);
    emQue("2026-03-11T10:00:00");
    await repo.avancar(ANA, obra.id, -5);

    expect(await semana()).toBe(0);
    expect((await repo.porId(ANA, obra.id))?.chapter).toBe(5);
  });

  it("nem o que OUTRA obra pôs", async () => {
    const a = await repo.adicionar(ANA, { name: "A" });
    const b = await repo.adicionar(ANA, { name: "B" });
    emQue("2026-03-11T10:00:00");
    await repo.avancar(ANA, a.id, 8);
    await repo.avancar(ANA, b.id, -3);

    expect(await semana()).toBe(8);
  });

  it("devolve no máximo o que pôs, mesmo pedindo mais", async () => {
    const obra = await repo.adicionar(ANA, { name: "X" });
    emQue("2026-03-11T10:00:00");
    await repo.avancar(ANA, obra.id, 2);
    await repo.avancar(ANA, obra.id, -9);

    expect(await semana()).toBe(0);
  });

  // ---------- o capítulo não fica negativo ----------
  // E o `−` travado no zero não pode gravar uma devolução: a web registra
  // que esse clique contado como movimento fazia a leitura seguinte sumir.
  it("o capítulo trava em zero, e o clique travado não grava nada", async () => {
    const obra = await repo.adicionar(ANA, { name: "X" });
    await fila.limparConta(ANA);
    expect(await repo.avancar(ANA, obra.id, -1)).toEqual({ capitulo: 0, mudou: false });

    expect(await fila.pendentesDe(ANA)).toHaveLength(0);
    expect(await repo.leituras.todasDaObra(ANA, obra.id)).toHaveLength(0);
  });

  it("e um + logo depois do travado ainda conta a leitura", async () => {
    const obra = await repo.adicionar(ANA, { name: "X" });
    emQue("2026-03-11T10:00:00");
    await repo.avancar(ANA, obra.id, -1);
    await repo.avancar(ANA, obra.id, 1);

    expect(await semana()).toBe(1);
    expect((await repo.porId(ANA, obra.id))?.chapter).toBe(1);
  });

  it("avançar zero não grava nada", async () => {
    const obra = await repo.adicionar(ANA, { name: "X" });
    await fila.limparConta(ANA);
    await repo.avancar(ANA, obra.id, 0);

    expect(await fila.pendentesDe(ANA)).toHaveLength(0);
  });
});
