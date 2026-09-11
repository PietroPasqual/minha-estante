import { DatabaseSync } from "node:sqlite";

import { criarFila, VALIDADE_DA_TRAVA_MS, type BancoLocal } from "@/sync/fila";

// ---------- SQLite de verdade, e não um dublê ----------
// O Node 22 traz `node:sqlite`, e o Jest roda no Node. Então estes testes
// exercitam o SQL QUE VAI PARA O APARELHO: o `on conflict do update` da
// trava, o `autoincrement` do número da operação, o `where user_id = ?`
// que separa as gavetas. Um dublê em JavaScript concordaria com qualquer
// SQL que eu escrevesse, inclusive com um errado.
function bancoDeTeste(): BancoLocal & { fechar(): void } {
  const db = new DatabaseSync(":memory:");
  let dentroDeTransacao = false;

  return {
    async executar(sql, params = []) {
      db.prepare(sql).run(...(params as never[]));
    },
    async primeira<T>(sql: string, params: readonly unknown[] = []) {
      const linha = db.prepare(sql).get(...(params as never[]));
      return (linha as T) ?? null;
    },
    async todas<T>(sql: string, params: readonly unknown[] = []) {
      return db.prepare(sql).all(...(params as never[])) as T[];
    },
    async transacao<T>(tarefa: () => Promise<T>) {
      if (dentroDeTransacao) return tarefa();
      dentroDeTransacao = true;
      db.exec("begin immediate");
      try {
        const r = await tarefa();
        db.exec("commit");
        return r;
      } catch (erro) {
        db.exec("rollback");
        throw erro;
      } finally {
        dentroDeTransacao = false;
      }
    },
    fechar: () => db.close(),
  };
}

const ANA = "ana";
const BRUNO = "bruno";

describe("a fila em SQLite", () => {
  let banco: ReturnType<typeof bancoDeTeste>;
  let relogio = 1_000_000;
  let fila: ReturnType<typeof criarFila>;

  beforeEach(async () => {
    banco = bancoDeTeste();
    relogio = 1_000_000;
    fila = criarFila(banco, () => relogio);
    await fila.preparar();
  });

  afterEach(() => banco.fechar());

  it("o esquema pode ser aplicado duas vezes — o app abre mais de uma", async () => {
    await expect(fila.preparar()).resolves.toBeUndefined();
  });

  it("guarda e devolve uma operação", async () => {
    await fila.enfileirar(ANA, { tipo: "update", id: "obra-1", campos: { chapter: 5 } });
    const pendentes = await fila.pendentesDe(ANA);
    expect(pendentes).toHaveLength(1);
    expect(pendentes[0]?.campos).toEqual({ chapter: 5 });
  });

  it("sem conta não enfileira — operação sem dono é o defeito que a gaveta impede", async () => {
    expect(await fila.enfileirar("", { tipo: "update", id: "x" })).toBe(null);
    expect(await fila.pendentesDe("")).toHaveLength(0);
  });

  it("dois updates da mesma obra viram um, com os campos somados", async () => {
    await fila.enfileirar(ANA, { tipo: "update", id: "obra-1", campos: { chapter: 3 } });
    await fila.enfileirar(ANA, { tipo: "update", id: "obra-1", campos: { rating: 5 } });
    const pendentes = await fila.pendentesDe(ANA);
    expect(pendentes).toHaveLength(1);
    expect(pendentes[0]?.campos).toEqual({ chapter: 3, rating: 5 });
  });

  it("o campo mais novo vence o antigo", async () => {
    await fila.enfileirar(ANA, { tipo: "update", id: "obra-1", campos: { chapter: 3 } });
    await fila.enfileirar(ANA, { tipo: "update", id: "obra-1", campos: { chapter: 9 } });
    expect((await fila.pendentesDe(ANA))[0]?.campos).toEqual({ chapter: 9 });
  });

  it("update sobre insert pendente entra dentro do insert", async () => {
    await fila.enfileirar(ANA, { tipo: "insert", tmp: "tmp_a", campos: { name: "Berserk" } });
    await fila.enfileirar(ANA, { tipo: "update", id: "tmp_a", campos: { chapter: 12 } });
    const pendentes = await fila.pendentesDe(ANA);
    expect(pendentes).toHaveLength(1);
    expect(pendentes[0]?.tipo).toBe("insert");
    expect(pendentes[0]?.campos).toEqual({ name: "Berserk", chapter: 12 });
  });

  it("apagar obra que nunca subiu tira tudo dela da fila, e nada sai para o servidor", async () => {
    await fila.enfileirar(ANA, { tipo: "insert", tmp: "tmp_a", campos: { name: "X" } });
    await fila.enfileirar(ANA, { tipo: "leitura", id: "tmp_a", campos: { delta: 2 } });
    await fila.enfileirar(ANA, { tipo: "atividade", obraId: "tmp_a", campos: {} });
    await fila.enfileirar(ANA, { tipo: "delete", id: "tmp_a" });
    expect(await fila.pendentesDe(ANA)).toHaveLength(0);
  });

  it("apagar obra que JÁ existe no banco deixa o delete na fila", async () => {
    await fila.enfileirar(ANA, { tipo: "update", id: "obra-real", campos: { chapter: 1 } });
    await fila.enfileirar(ANA, { tipo: "delete", id: "obra-real" });
    const pendentes = await fila.pendentesDe(ANA);
    expect(pendentes).toHaveLength(1);
    expect(pendentes[0]?.tipo).toBe("delete");
  });

  it("duas leituras da mesma obra ficam as duas — são dois momentos", async () => {
    await fila.enfileirar(ANA, { tipo: "leitura", id: "obra-1", campos: { delta: 3 } });
    await fila.enfileirar(ANA, { tipo: "leitura", id: "obra-1", campos: { delta: 2 } });
    expect(await fila.pendentesDe(ANA)).toHaveLength(2);
  });
});

describe("a gaveta é por conta", () => {
  let banco: ReturnType<typeof bancoDeTeste>;
  let fila: ReturnType<typeof criarFila>;

  beforeEach(async () => {
    banco = bancoDeTeste();
    fila = criarFila(banco, () => 1_000_000);
    await fila.preparar();
  });

  afterEach(() => banco.fechar());

  it("a Ana não vê o que o Bruno deixou pendente", async () => {
    await fila.enfileirar(BRUNO, { tipo: "update", id: "obra-1", campos: { chapter: 9 } });
    expect(await fila.pendentesDe(ANA)).toHaveLength(0);
    expect(await fila.pendentesDe(BRUNO)).toHaveLength(1);
  });

  it("a consolidação não atravessa contas", async () => {
    await fila.enfileirar(ANA, { tipo: "update", id: "obra-1", campos: { chapter: 3 } });
    await fila.enfileirar(BRUNO, { tipo: "update", id: "obra-1", campos: { chapter: 9 } });
    expect((await fila.pendentesDe(ANA))[0]?.campos).toEqual({ chapter: 3 });
    expect((await fila.pendentesDe(BRUNO))[0]?.campos).toEqual({ chapter: 9 });
  });

  it("a Ana só reivindica o que é dela", async () => {
    await fila.enfileirar(ANA, { tipo: "update", id: "a1" });
    await fila.enfileirar(BRUNO, { tipo: "update", id: "b1" });
    const minhas = await fila.reivindicar(ANA);
    expect(minhas.map((o) => o.id)).toEqual(["a1"]);
  });

  it("sair da conta não leva embora a fila da outra", async () => {
    await fila.enfileirar(ANA, { tipo: "update", id: "a1" });
    await fila.enfileirar(BRUNO, { tipo: "update", id: "b1" });
    await fila.limparConta(ANA);
    expect(await fila.pendentesDe(ANA)).toHaveLength(0);
    expect(await fila.pendentesDe(BRUNO)).toHaveLength(1);
  });

  it("o diagnóstico conta o que é de outra conta, sem revelar o quê", async () => {
    await fila.enfileirar(BRUNO, { tipo: "update", id: "b1" });
    const d = await fila.diagnostico(ANA);
    expect(d.deOutraConta).toBe(1);
    expect(d.pendentes).toBe(0);
  });
});

describe("falha, backoff e quarentena", () => {
  let banco: ReturnType<typeof bancoDeTeste>;
  let relogio = 1_000_000;
  let fila: ReturnType<typeof criarFila>;

  beforeEach(async () => {
    banco = bancoDeTeste();
    relogio = 1_000_000;
    fila = criarFila(banco, () => relogio);
    await fila.preparar();
  });

  afterEach(() => banco.fechar());

  it("erro de rede volta para a fila e espera o backoff", async () => {
    const n = (await fila.enfileirar(ANA, { tipo: "update", id: "a1" })) as number;
    await fila.falhar(n, { message: "Failed to fetch" });

    expect(await fila.reivindicar(ANA)).toHaveLength(0);
    relogio += 31_000;
    expect(await fila.reivindicar(ANA)).toHaveLength(1);
  });

  it("RLS vai para a quarentena e NÃO é reivindicada nunca mais", async () => {
    const n = (await fila.enfileirar(ANA, { tipo: "update", id: "a1" })) as number;
    await fila.falhar(n, { code: "42501", message: "permission denied" });

    relogio += 10 * 60 * 60_000;
    expect(await fila.reivindicar(ANA)).toHaveLength(0);
    expect((await fila.diagnostico(ANA)).quarentena).toBe(1);
  });

  it("a quarentena NÃO apaga — alteração de gente não some sem consentimento", async () => {
    const n = (await fila.enfileirar(ANA, { tipo: "update", id: "a1" })) as number;
    await fila.falhar(n, { code: "42501" });
    expect(await fila.pendentesDe(ANA)).toHaveLength(1);
  });

  it("sete falhas de rede levam à quarentena", async () => {
    const n = (await fila.enfileirar(ANA, { tipo: "update", id: "a1" })) as number;
    for (let i = 0; i < 7; i += 1) {
      relogio += 60 * 60_000;
      await fila.falhar(n, { message: "Load failed" });
    }
    expect((await fila.diagnostico(ANA)).quarentena).toBe(1);
  });

  it("o erro guardado é a mensagem, cortada", async () => {
    const n = (await fila.enfileirar(ANA, { tipo: "update", id: "a1" })) as number;
    await fila.falhar(n, { code: "23503", message: "y".repeat(900) });
    const linha = await banco.primeira<{ ultimo_erro: string }>(
      "select ultimo_erro from fila where n = ?",
      [n]
    );
    expect(linha?.ultimo_erro).toHaveLength(300);
  });

  it("falhar numa operação que já saiu da fila não estoura", async () => {
    await expect(fila.falhar(9999, { message: "x" })).resolves.toBeUndefined();
  });
});

describe("a trava de um processador por vez", () => {
  let banco: ReturnType<typeof bancoDeTeste>;
  let relogio = 1_000_000;
  let fila: ReturnType<typeof criarFila>;

  beforeEach(async () => {
    banco = bancoDeTeste();
    relogio = 1_000_000;
    fila = criarFila(banco, () => relogio);
    await fila.preparar();
  });

  afterEach(() => banco.fechar());

  it("o segundo processador não entra enquanto o primeiro está dentro", async () => {
    expect(await fila.tomarTrava("sync", "processo-a")).toBe(true);
    expect(await fila.tomarTrava("sync", "processo-b")).toBe(false);
  });

  it("o mesmo dono pode renovar a própria trava", async () => {
    await fila.tomarTrava("sync", "processo-a");
    expect(await fila.tomarTrava("sync", "processo-a")).toBe(true);
  });

  it("soltar libera para o próximo", async () => {
    await fila.tomarTrava("sync", "processo-a");
    await fila.soltarTrava("sync", "processo-a");
    expect(await fila.tomarTrava("sync", "processo-b")).toBe(true);
  });

  it("soltar a trava de outro não faz nada — é o dono que solta", async () => {
    await fila.tomarTrava("sync", "processo-a");
    await fila.soltarTrava("sync", "processo-b");
    expect(await fila.tomarTrava("sync", "processo-b")).toBe(false);
  });

  it("trava vencida é tomada — um app morto no meio do envio não tranca para sempre", async () => {
    await fila.tomarTrava("sync", "morto");
    relogio += VALIDADE_DA_TRAVA_MS + 1;
    expect(await fila.tomarTrava("sync", "vivo")).toBe(true);
  });

  it("a trava não vence antes da hora", async () => {
    await fila.tomarTrava("sync", "vivo");
    relogio += VALIDADE_DA_TRAVA_MS - 1;
    expect(await fila.tomarTrava("sync", "outro")).toBe(false);
  });
});

describe("o encerramento forçado no meio do envio", () => {
  let banco: ReturnType<typeof bancoDeTeste>;
  let fila: ReturnType<typeof criarFila>;

  beforeEach(async () => {
    banco = bancoDeTeste();
    fila = criarFila(banco, () => 1_000_000);
    await fila.preparar();
  });

  afterEach(() => banco.fechar());

  it("o que ficou marcado como no ar volta a ser reivindicável na abertura seguinte", async () => {
    await fila.enfileirar(ANA, { tipo: "update", id: "a1" });
    await fila.reivindicar(ANA);
    expect(await fila.reivindicar(ANA)).toHaveLength(1);

    await fila.soltarNoAr(ANA);
    const depois = await fila.pendentesDe(ANA);
    expect(depois[0]?.noAr).toBe(false);
  });

  it("uma operação no ar não é fundida por uma nova — a alteração se perderia", async () => {
    await fila.enfileirar(ANA, { tipo: "update", id: "a1", campos: { chapter: 1 } });
    await fila.reivindicar(ANA);
    await fila.enfileirar(ANA, { tipo: "update", id: "a1", campos: { chapter: 2 } });
    const pendentes = await fila.pendentesDe(ANA);
    expect(pendentes).toHaveLength(2);
  });
});

describe("o remapeamento do id temporário", () => {
  let banco: ReturnType<typeof bancoDeTeste>;
  let fila: ReturnType<typeof criarFila>;

  beforeEach(async () => {
    banco = bancoDeTeste();
    fila = criarFila(banco, () => 1_000_000);
    await fila.preparar();
  });

  afterEach(() => banco.fechar());

  it("troca o tmp_ pelo id real em quem ficou para trás", async () => {
    await fila.enfileirar(ANA, { tipo: "insert", tmp: "tmp_a", campos: {} });
    await fila.reivindicar(ANA);
    await fila.enfileirar(ANA, { tipo: "leitura", id: "tmp_a", campos: { delta: 1 } });
    await fila.remapear(ANA, "tmp_a", "real-1");

    const leitura = (await fila.pendentesDe(ANA)).find((o) => o.tipo === "leitura");
    expect(leitura?.id).toBe("real-1");
  });

  it("troca também o obra_id da atividade", async () => {
    await fila.enfileirar(ANA, { tipo: "atividade", obraId: "tmp_a", campos: {} });
    await fila.remapear(ANA, "tmp_a", "real-1");
    expect((await fila.pendentesDe(ANA))[0]?.obraId).toBe("real-1");
  });

  it("não remapeia a fila de outra conta", async () => {
    await fila.enfileirar(BRUNO, { tipo: "leitura", id: "tmp_a", campos: {} });
    await fila.remapear(ANA, "tmp_a", "real-1");
    expect((await fila.pendentesDe(BRUNO))[0]?.id).toBe("tmp_a");
  });
});
