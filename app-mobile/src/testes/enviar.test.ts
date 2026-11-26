import { DatabaseSync } from "node:sqlite";

import { despachar, sincronizar, type Funcoes } from "@/sync/enviar";
import { criarFila, type BancoLocal } from "@/sync/fila";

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
const UUID = "3f2504e0-4f89-11d3-9a0c-0305e82c3301";

const erroDe = (code: string, message = "") => Object.assign(new Error(message), { code });

function funcoesDeMentira(sobrescrever: Partial<Funcoes> = {}): Funcoes & { chamadas: string[] } {
  const chamadas: string[] = [];
  const base: Funcoes = {
    async criar(_obra, id) {
      chamadas.push(`criar:${id ?? "sem-id"}`);
      return { id: id ?? "gerado-pelo-servidor" };
    },
    async atualizar(id) {
      chamadas.push(`atualizar:${id}`);
    },
    async remover(id) {
      chamadas.push(`remover:${id}`);
    },
    async leitura(obraId) {
      chamadas.push(`leitura:${obraId}`);
    },
    async atividade(campos) {
      chamadas.push(`atividade:${String(campos.obra_id)}`);
    },
  };
  return Object.assign(base, sobrescrever, { chamadas });
}

describe("o laço de envio", () => {
  let banco: ReturnType<typeof bancoDeTeste>;
  let fila: ReturnType<typeof criarFila>;
  let relogio = 1_000_000;

  beforeEach(async () => {
    banco = bancoDeTeste();
    relogio = 1_000_000;
    fila = criarFila(banco, () => relogio);
    await fila.preparar();
  });

  afterEach(() => banco.fechar());

  it("o que vai embora some da fila", async () => {
    await fila.enfileirar(ANA, { tipo: "update", id: "obra-1", campos: { chapter: 3 } });
    const ops = await fila.reivindicar(ANA);
    const r = await despachar(ops, funcoesDeMentira(), fila, ANA);

    expect(r.enviados).toBe(1);
    expect(await fila.pendentesDe(ANA)).toHaveLength(0);
  });

  it("o que falha FICA, contando quantas vezes tentou", async () => {
    await fila.enfileirar(ANA, { tipo: "update", id: "obra-1" });
    const ops = await fila.reivindicar(ANA);
    const funcoes = funcoesDeMentira({
      atualizar: async () => {
        throw erroDe("", "Failed to fetch");
      },
    });
    const r = await despachar(ops, funcoes, fila, ANA);

    expect(r.falharam).toBe(1);
    expect(await fila.pendentesDe(ANA)).toHaveLength(1);
    const linha = await banco.primeira<{ tentativas: number; classe: string }>(
      "select tentativas, classe from fila limit 1"
    );
    expect(linha).toEqual({ tentativas: 1, classe: "rede" });
  });

  it("RLS negada não é reenviada — vai direto para a quarentena", async () => {
    await fila.enfileirar(ANA, { tipo: "update", id: "obra-1" });
    const ops = await fila.reivindicar(ANA);
    await despachar(
      ops,
      funcoesDeMentira({
        atualizar: async () => {
          throw erroDe("42501", "permission denied");
        },
      }),
      fila,
      ANA
    );

    relogio += 24 * 60 * 60_000;
    expect(await fila.reivindicar(ANA)).toHaveLength(0);
    expect((await fila.diagnostico(ANA)).quarentena).toBe(1);
  });

  it("uma falha no meio não impede as seguintes de irem", async () => {
    await fila.enfileirar(ANA, { tipo: "update", id: "a" });
    await fila.enfileirar(ANA, { tipo: "update", id: "b" });
    await fila.enfileirar(ANA, { tipo: "update", id: "c" });
    const ops = await fila.reivindicar(ANA);
    const funcoes = funcoesDeMentira({
      atualizar: async (id) => {
        if (id === "b") throw erroDe("", "Failed to fetch");
      },
    });
    const r = await despachar(ops, funcoes, fila, ANA);

    expect(r.enviados).toBe(2);
    expect(r.falharam).toBe(1);
    expect((await fila.pendentesDe(ANA)).map((o) => o.id)).toEqual(["b"]);
  });
});

describe("duplicata é sucesso disfarçado de erro", () => {
  let banco: ReturnType<typeof bancoDeTeste>;
  let fila: ReturnType<typeof criarFila>;

  beforeEach(async () => {
    banco = bancoDeTeste();
    fila = criarFila(banco, () => 1_000_000);
    await fila.preparar();
  });

  afterEach(() => banco.fechar());

  it("insert com id conhecido e 23505 conta como enviado, e não cria cópia", async () => {
    await fila.enfileirar(ANA, { tipo: "insert", tmp: `tmp_${UUID}`, campos: { name: "X" } });
    const ops = await fila.reivindicar(ANA);
    const r = await despachar(
      ops,
      funcoesDeMentira({
        criar: async () => {
          throw erroDe("23505", "duplicate key value");
        },
      }),
      fila,
      ANA
    );

    expect(r.enviados).toBe(1);
    expect(r.remapeados[`tmp_${UUID}`]).toBe(UUID);
    expect(await fila.pendentesDe(ANA)).toHaveLength(0);
  });

  it("insert SEM id derivável não engole a duplicata — não dá para concluir que chegou", async () => {
    await fila.enfileirar(ANA, { tipo: "insert", tmp: "tmp_nao-e-uuid", campos: {} });
    const ops = await fila.reivindicar(ANA);
    const r = await despachar(
      ops,
      funcoesDeMentira({
        criar: async () => {
          throw erroDe("23505", "duplicate key value");
        },
      }),
      fila,
      ANA
    );
    expect(r.falharam).toBe(1);
  });

  it("leitura com opId engole a duplicata — o reenvio não conta o capítulo duas vezes", async () => {
    await fila.enfileirar(ANA, {
      tipo: "leitura",
      id: "obra-1",
      campos: { delta: 3, opId: "op-1" },
    });
    const ops = await fila.reivindicar(ANA);
    const r = await despachar(
      ops,
      funcoesDeMentira({
        leitura: async () => {
          throw erroDe("23505");
        },
      }),
      fila,
      ANA
    );
    expect(r.enviados).toBe(1);
  });

  it("leitura SEM opId não engole — aí a duplicata é erro de verdade", async () => {
    await fila.enfileirar(ANA, { tipo: "leitura", id: "obra-1", campos: { delta: 3 } });
    const ops = await fila.reivindicar(ANA);
    const r = await despachar(
      ops,
      funcoesDeMentira({
        leitura: async () => {
          throw erroDe("23505");
        },
      }),
      fila,
      ANA
    );
    expect(r.falharam).toBe(1);
  });
});

describe("o id temporário vira real, e sobrevive à rodada", () => {
  let banco: ReturnType<typeof bancoDeTeste>;
  let fila: ReturnType<typeof criarFila>;

  beforeEach(async () => {
    banco = bancoDeTeste();
    fila = criarFila(banco, () => 1_000_000);
    await fila.preparar();
  });

  afterEach(() => banco.fechar());

  it("a leitura que esperava o insert sai na MESMA rodada, já com o id real", async () => {
    await fila.enfileirar(ANA, { tipo: "insert", tmp: "tmp_x", campos: { name: "Berserk" } });
    await fila.reivindicar(ANA);
    await fila.enfileirar(ANA, { tipo: "leitura", id: "tmp_x", campos: { delta: 1 } });

    const ops = await fila.reivindicar(ANA);
    const funcoes = funcoesDeMentira({
      async criar() {
        return { id: "obra-real" };
      },
    });
    const r = await despachar(ops, funcoes, fila, ANA);

    expect(funcoes.chamadas).toContain("leitura:obra-real");
    expect(r.enviados).toBe(2);
  });

  it("uma operação adiada guarda o id real para a rodada seguinte", async () => {
    await fila.enfileirar(ANA, { tipo: "insert", tmp: "tmp_x", campos: {} });
    await fila.reivindicar(ANA);
    await fila.enfileirar(ANA, { tipo: "leitura", id: "tmp_x", campos: {} });

    const ops = await fila.reivindicar(ANA);
    // Sem a função de leitura ela é adiada, e o insert passa na mesma rodada.
    const funcoes: Funcoes = {
      criar: async () => ({ id: "obra-real" }),
      atualizar: async () => {},
      remover: async () => {},
    };
    const r = await despachar(ops, funcoes, fila, ANA);

    expect(r.adiados).toBe(1);
    const restante = await fila.pendentesDe(ANA);
    expect(restante[0]?.id).toBe("obra-real");
  });

  it("o delete de obra que nunca subiu sai da fila sem ir ao servidor", async () => {
    await fila.enfileirar(ANA, { tipo: "delete", id: "tmp_x" });
    const ops = await fila.reivindicar(ANA);
    const funcoes = funcoesDeMentira();
    const r = await despachar(ops, funcoes, fila, ANA);

    expect(r.enviados).toBe(1);
    expect(funcoes.chamadas).toHaveLength(0);
    expect(await fila.pendentesDe(ANA)).toHaveLength(0);
  });
});

describe("sincronizar", () => {
  let banco: ReturnType<typeof bancoDeTeste>;
  let fila: ReturnType<typeof criarFila>;

  beforeEach(async () => {
    banco = bancoDeTeste();
    fila = criarFila(banco, () => 1_000_000);
    await fila.preparar();
  });

  afterEach(() => banco.fechar());

  it("sem conta não tenta nada", async () => {
    expect(await sincronizar(fila, funcoesDeMentira(), null, "p1")).toEqual({
      ok: false,
      porque: "sem-conta",
    });
  });

  it("fila vazia devolve 'nada a fazer' em vez de fingir trabalho", async () => {
    expect(await sincronizar(fila, funcoesDeMentira(), ANA, "p1")).toEqual({
      ok: false,
      porque: "nada-a-fazer",
    });
  });

  it("o segundo processador é recusado enquanto o primeiro está dentro", async () => {
    await fila.enfileirar(ANA, { tipo: "update", id: "a" });
    let travouNoMeio = false;

    const funcoes = funcoesDeMentira({
      atualizar: async () => {
        const outro = await sincronizar(fila, funcoesDeMentira(), ANA, "p2");
        travouNoMeio = outro.ok === false && outro.porque === "trava-ocupada";
      },
    });

    await sincronizar(fila, funcoes, ANA, "p1");
    expect(travouNoMeio).toBe(true);
  });

  it("a trava é devolvida mesmo quando a rodada inteira falha", async () => {
    await fila.enfileirar(ANA, { tipo: "update", id: "a" });
    await sincronizar(
      fila,
      funcoesDeMentira({
        atualizar: async () => {
          throw erroDe("", "Failed to fetch");
        },
      }),
      ANA,
      "p1"
    );
    expect(await fila.tomarTrava("sync:fila", "p2")).toBe(true);
  });

  it("nada fica marcado como no ar depois da rodada", async () => {
    await fila.enfileirar(ANA, { tipo: "update", id: "a" });
    await sincronizar(
      fila,
      funcoesDeMentira({
        atualizar: async () => {
          throw erroDe("", "Failed to fetch");
        },
      }),
      ANA,
      "p1"
    );
    expect((await fila.pendentesDe(ANA))[0]?.noAr).toBe(false);
  });
});
