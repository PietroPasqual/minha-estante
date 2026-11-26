import { ESPERAS_DA_LEITURA, banco, ehTransitorio, esquecerConexao } from "@/dados/banco";

// ---------- o banco do aparelho sob pressão (Passo 16f, ADR 0061) ----------
// No terceiro APK, depois de uma queda de rede, a Estante e o Perfil não
// conseguiam ler o aparelho enquanto a sincronização gravava. Aqui o
// expo-sqlite é trocado por uma conexão de mentira que se comporta como o
// SQLite numa coisa só: `BEGIN` dentro de outro `BEGIN` é erro, e `COMMIT`
// ou `ROLLBACK` sem transação também.
const mockConexao = {
  emTransacao: false,
  comandos: [] as string[],
  falhasDaLeitura: [] as Error[],
  async execAsync(sql: string) {
    mockConexao.comandos.push(sql);
    await Promise.resolve();
    if (sql === "BEGIN") {
      if (mockConexao.emTransacao)
        throw new Error("cannot start a transaction within a transaction");
      mockConexao.emTransacao = true;
    } else if (sql === "COMMIT" || sql === "ROLLBACK") {
      if (!mockConexao.emTransacao)
        throw new Error(`cannot ${sql.toLowerCase()} - no transaction is active`);
      mockConexao.emTransacao = false;
    }
  },
  isInTransactionSync: () => mockConexao.emTransacao,
  async withTransactionAsync(tarefa: () => Promise<void>) {
    try {
      await mockConexao.execAsync("BEGIN");
      await tarefa();
      await mockConexao.execAsync("COMMIT");
    } catch (e) {
      await mockConexao.execAsync("ROLLBACK");
      throw e;
    }
  },
  async runAsync(sql: string) {
    mockConexao.comandos.push(sql);
    await Promise.resolve();
  },
  async getAllAsync() {
    const falha = mockConexao.falhasDaLeitura.shift();
    if (falha) throw falha;
    return [{ id: "o1" }];
  },
  async getFirstAsync() {
    const falha = mockConexao.falhasDaLeitura.shift();
    if (falha) throw falha;
    return { id: "o1" };
  },
};
jest.mock("expo-sqlite", () => ({ openDatabaseAsync: async () => mockConexao }));
const mockAviso = jest.fn();
jest.mock("@/seguranca/logger", () => ({
  registrar: { aviso: (...a: unknown[]) => mockAviso(...a), erro: jest.fn(), info: jest.fn() },
}));

beforeEach(() => {
  esquecerConexao();
  mockConexao.emTransacao = false;
  mockConexao.comandos = [];
  mockConexao.falhasDaLeitura = [];
  mockAviso.mockClear();
});

describe("duas transações ao mesmo tempo", () => {
  it("a segunda entra na primeira, e nenhuma desfaz a outra", async () => {
    const ordem: string[] = [];
    const a = banco.transacao(async () => {
      await banco.executar("insert a1");
      await new Promise((r) => setTimeout(r, 5));
      await banco.executar("insert a2");
      ordem.push("a");
      return "a";
    });
    // Do mesmo tique: era a corrida que mandava dois BEGIN.
    const b = banco.transacao(async () => {
      await banco.executar("insert b");
      ordem.push("b");
      return "b";
    });
    await expect(Promise.all([a, b])).resolves.toEqual(["a", "b"]);
    expect(mockConexao.comandos.filter((c) => c === "BEGIN")).toHaveLength(1);
    expect(mockConexao.comandos).not.toContain("ROLLBACK");
    expect(mockConexao.comandos.at(-1)).toBe("COMMIT");
    expect(mockConexao.emTransacao).toBe(false);
    expect(ordem).toEqual(["b", "a"]);
  });

  it("depois de uma, a próxima abre a sua", async () => {
    await banco.transacao(async () => banco.executar("x"));
    await banco.transacao(async () => banco.executar("y"));
    expect(mockConexao.comandos.filter((c) => c === "BEGIN")).toHaveLength(2);
    expect(mockConexao.comandos.filter((c) => c === "COMMIT")).toHaveLength(2);
  });

  it("a que falha desfaz só o que é dela, e o erro sobe", async () => {
    await expect(
      banco.transacao(async () => {
        await banco.executar("x");
        throw new Error("CHECK");
      })
    ).rejects.toThrow("CHECK");
    expect(mockConexao.comandos.at(-1)).toBe("ROLLBACK");
    // E a próxima não herda nada.
    await expect(banco.transacao(async () => 1)).resolves.toBe(1);
  });

  it("uma transação órfã é confirmada antes da nova, e não desfeita", async () => {
    mockConexao.emTransacao = true;
    await expect(banco.transacao(async () => "ok")).resolves.toBe("ok");
    expect(mockConexao.comandos.slice(0, 2)).toEqual(["COMMIT", "BEGIN"]);
    expect(mockConexao.comandos).not.toContain("ROLLBACK");
    expect(mockAviso).toHaveBeenCalledWith(
      "havia uma transação órfã no banco; confirmada antes da nova"
    );
  });
});

describe("a leitura que esbarra numa gravação", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const esperarTudo = async () => {
    for (const ms of ESPERAS_DA_LEITURA) await jest.advanceTimersByTimeAsync(ms);
  };

  it("tenta de novo e devolve o que leu", async () => {
    mockConexao.falhasDaLeitura = [
      new Error("database is locked"),
      new Error("cannot start a transaction within a transaction"),
    ];
    const lida = banco.todas("select");
    await esperarTudo();
    await expect(lida).resolves.toEqual([{ id: "o1" }]);
    const uma = banco.primeira("select");
    await esperarTudo();
    await expect(uma).resolves.toEqual({ id: "o1" });
  });

  it("desiste depois de três esperas, com o erro de verdade", async () => {
    mockConexao.falhasDaLeitura = Array.from({ length: 4 }, () => new Error("SQLITE_BUSY"));
    const lida = banco.todas("select");
    const pega = expect(lida).rejects.toThrow("SQLITE_BUSY");
    await esperarTudo();
    await pega;
    expect(mockConexao.falhasDaLeitura).toHaveLength(0);
  });

  it("um erro de SQL de verdade sobe na hora, sem tentar de novo", async () => {
    mockConexao.falhasDaLeitura = [new Error("no such column: nome"), new Error("não chega aqui")];
    await expect(banco.todas("select")).rejects.toThrow("no such column");
    expect(mockConexao.falhasDaLeitura).toHaveLength(1);
  });

  it("o que conta como passageiro", () => {
    for (const m of [
      "database is locked",
      "SQLITE_BUSY",
      "abort due to ROLLBACK",
      "interrupted",
      "cannot commit - no transaction is active",
      "SQL statements in progress",
    ]) {
      expect(ehTransitorio(new Error(m))).toBe(true);
    }
    for (const m of ["no such table: obras", "syntax error", "UNIQUE constraint failed"]) {
      expect(ehTransitorio(new Error(m))).toBe(false);
    }
    expect(ehTransitorio(null)).toBe(false);
  });
});
