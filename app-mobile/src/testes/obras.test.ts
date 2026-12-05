import { DatabaseSync } from "node:sqlite";

import { COLUNAS_DO_BANCO } from "@/dados/esquema";
import { funcoesDeSync, type Resposta, type Tabelas } from "@/dados/obras";
import { sincronizar } from "@/sync/enviar";
import { criarFila, type BancoLocal } from "@/sync/fila";
import { criarSincronizador } from "@/sync/ligar";
import type { Ambiente } from "@/sync/gatilhos";

const ANA = "ana";

type Chamada = { tabela: string; op: string; linha?: Record<string, unknown>; id?: string };

function tabelasDeMentira(
  falhar?: (c: Chamada) => { code?: string; message?: string } | null
): Tabelas & { chamadas: Chamada[] } {
  const chamadas: Chamada[] = [];
  const talvezFalhar = <T>(c: Chamada, data: T): Resposta<T> => {
    const erro = falhar?.(c) ?? null;
    return erro ? { data: null, error: erro } : { data, error: null };
  };
  return {
    chamadas,
    async inserir(tabela, linha) {
      const c: Chamada = { tabela, op: "inserir", linha };
      chamadas.push(c);
      return talvezFalhar(c, { id: (linha.id as string) ?? "id-do-servidor" });
    },
    async atualizar(tabela, id, linha) {
      const c: Chamada = { tabela, op: "atualizar", id, linha };
      chamadas.push(c);
      return talvezFalhar(c, null);
    },
    async uma() {
      return { data: null, error: null };
    },
    async desde() {
      return { data: [], error: null };
    },
    async pagina() {
      return { data: [], error: null };
    },
    async apagar(tabela, id) {
      const c: Chamada = { tabela, op: "apagar", id };
      chamadas.push(c);
      return talvezFalhar(c, null);
    },
    async gravar(tabela, linha) {
      const c: Chamada = { tabela, op: "gravar", linha };
      chamadas.push(c);
      return talvezFalhar(c, null);
    },
    async apagarPor(tabela, _coluna, valor) {
      const c: Chamada = { tabela, op: "apagarPor", id: valor };
      chamadas.push(c);
      return talvezFalhar(c, null);
    },
  };
}

describe("as funções de sync", () => {
  it("carimbam o dono em tudo que cria", async () => {
    const tabelas = tabelasDeMentira();
    const f = funcoesDeSync(tabelas, ANA);
    await f.criar?.({ name: "Berserk" }, null);
    await f.leitura?.("obra-1", { delta: 3 }, "op-1");
    await f.atividade?.({ tipo: "finalizou", obra_id: "obra-1" }, "op-2");

    const semDono = tabelas.chamadas.filter((c) => c.linha?.user_id !== ANA).map((c) => c.tabela);
    expect(semDono).toEqual([]);
  });

  // ---------- o campo desconhecido é o defeito caro ----------
  // A fila guarda os campos como JSON. Um campo que a tabela não tem faz o
  // PostgREST recusar a consulta INTEIRA por 42703 — e 42703 não é
  // permanente, então a operação tenta sete vezes e morre na quarentena.
  it("peneiram campo que a tabela não tem, em vez de deixá-lo derrubar tudo", async () => {
    const tabelas = tabelasDeMentira();
    await funcoesDeSync(tabelas, ANA).criar?.({ name: "X", campo_inventado: 1 }, null);
    expect(tabelas.chamadas[0]?.linha).not.toHaveProperty("campo_inventado");
    expect(tabelas.chamadas[0]?.linha).toHaveProperty("name");
  });

  it("a peneira conhece exatamente as colunas declaradas", async () => {
    const tabelas = tabelasDeMentira();
    const todas = Object.fromEntries(COLUNAS_DO_BANCO.obras.map((c) => [c, 1]));
    await funcoesDeSync(tabelas, ANA).criar?.(todas, null);
    for (const coluna of COLUNAS_DO_BANCO.obras) {
      expect(tabelas.chamadas[0]?.linha).toHaveProperty(coluna);
    }
  });

  it("o opId vira o id da linha — é o que trava o reenvio", async () => {
    const tabelas = tabelasDeMentira();
    const f = funcoesDeSync(tabelas, ANA);
    await f.leitura?.("obra-1", { delta: 2 }, "op-unica");
    expect(tabelas.chamadas[0]?.linha?.id).toBe("op-unica");
  });

  it("sem opId a linha vai sem id — o banco gera", async () => {
    const tabelas = tabelasDeMentira();
    await funcoesDeSync(tabelas, ANA).leitura?.("obra-1", { delta: 2 }, null);
    expect(tabelas.chamadas[0]?.linha).not.toHaveProperty("id");
  });

  it("o erro do PostgREST sobe com o código, para a fila poder classificar", async () => {
    const tabelas = tabelasDeMentira(() => ({ code: "42501", message: "permission denied" }));
    await expect(
      funcoesDeSync(tabelas, ANA).atualizar?.("obra-1", { chapter: 3 })
    ).rejects.toMatchObject({ code: "42501" });
  });

  // Desde o Passo 9c a função olha o que sobra depois da peneira: sem
  // coluna conhecida e sem anotação, não há o que mandar — um `update({})`
  // não diria nada ao servidor.
  it("update sem nenhuma coluna conhecida nem anotação não vai ao servidor", async () => {
    const tabelas = tabelasDeMentira();
    await funcoesDeSync(tabelas, ANA).atualizar?.("obra-1", { campo_inventado: 1 });
    expect(tabelas.chamadas).toEqual([]);
  });

  it("insert que não devolve id é erro, e não sucesso silencioso", async () => {
    const tabelas: Tabelas = {
      async inserir() {
        return { data: {}, error: null };
      },
      async atualizar() {
        return { data: null, error: null };
      },
      async apagar() {
        return { data: null, error: null };
      },
      async gravar() {
        return { data: null, error: null };
      },
      async apagarPor() {
        return { data: null, error: null };
      },
      async desde() {
        return { data: [], error: null };
      },
      async uma() {
        return { data: null, error: null };
      },
      async pagina() {
        return { data: [], error: null };
      },
    };
    await expect(funcoesDeSync(tabelas, ANA).criar?.({ name: "X" }, null)).rejects.toThrow();
  });
});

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

describe("o circuito fechado: enfileirar, sincronizar, chegar", () => {
  let banco: ReturnType<typeof bancoDeTeste>;
  let fila: ReturnType<typeof criarFila>;

  beforeEach(async () => {
    banco = bancoDeTeste();
    fila = criarFila(banco, () => 1_000_000);
    await fila.preparar();
  });

  afterEach(() => banco.fechar());

  it("uma obra criada sem rede chega ao banco quando a rede volta", async () => {
    await fila.enfileirar(ANA, { tipo: "insert", tmp: "tmp_1", campos: { name: "Berserk" } });
    const tabelas = tabelasDeMentira();

    const r = await sincronizar(fila, funcoesDeSync(tabelas, ANA), ANA, "p1");

    expect(r.ok).toBe(true);
    expect(tabelas.chamadas[0]).toMatchObject({ tabela: "obras", op: "inserir" });
    expect(tabelas.chamadas[0]?.linha).toMatchObject({ name: "Berserk", user_id: ANA });
    expect(await fila.pendentesDe(ANA)).toHaveLength(0);
  });

  it("obra criada e avançada sem rede sobe como UMA linha, com o valor final", async () => {
    await fila.enfileirar(ANA, { tipo: "insert", tmp: "tmp_1", campos: { name: "X", chapter: 1 } });
    await fila.enfileirar(ANA, { tipo: "update", id: "tmp_1", campos: { chapter: 7 } });
    const tabelas = tabelasDeMentira();

    await sincronizar(fila, funcoesDeSync(tabelas, ANA), ANA, "p1");

    expect(tabelas.chamadas).toHaveLength(1);
    expect(tabelas.chamadas[0]?.linha).toMatchObject({ chapter: 7 });
  });

  it("RLS negada deixa a operação parada e NÃO some com ela", async () => {
    await fila.enfileirar(ANA, { tipo: "update", id: "obra-1", campos: { chapter: 2 } });
    const tabelas = tabelasDeMentira(() => ({ code: "42501", message: "permission denied" }));

    await sincronizar(fila, funcoesDeSync(tabelas, ANA), ANA, "p1");

    const d = await fila.diagnostico(ANA);
    expect(d.quarentena).toBe(1);
    expect(await fila.pendentesDe(ANA)).toHaveLength(1);
  });
});

describe("o sincronizador, ligado aos gatilhos", () => {
  let banco: ReturnType<typeof bancoDeTeste>;
  let fila: ReturnType<typeof criarFila>;
  let ambiente: Ambiente;

  const montar = (userId: string | null = ANA) =>
    criarSincronizador({
      fila,
      funcoes: funcoesDeSync(tabelasDeMentira(), ANA),
      userId: () => userId,
      ambiente: () => ambiente,
      processo: "p1",
    });

  beforeEach(async () => {
    banco = bancoDeTeste();
    fila = criarFila(banco, () => 1_000_000);
    await fila.preparar();
    ambiente = { temRede: true, emPrimeiroPlano: true, temSessao: true };
  });

  afterEach(() => banco.fechar());

  it("sem rede não dispara, e diz por quê", async () => {
    ambiente = { ...ambiente, temRede: false };
    expect(await montar().disparar("rede-voltou")).toEqual({
      gatilho: "rede-voltou",
      feito: false,
      porque: "sem-rede",
    });
  });

  it("com tudo pronto e fila cheia, sincroniza", async () => {
    await fila.enfileirar(ANA, { tipo: "update", id: "obra-1", campos: { chapter: 2 } });
    expect((await montar().disparar("primeiro-plano")).feito).toBe(true);
  });

  it("fila vazia não é falha — é 'nada a fazer'", async () => {
    const d = await montar().disparar("manual");
    expect(d.feito).toBe(false);
    expect(d.porque).toBe("nada-a-fazer");
  });

  // Uma falha do próprio sincronizador não pode contar tentativa contra a
  // fila: um defeito nosso mandaria alteração de gente para a quarentena.
  it("uma falha fora do laço não gasta tentativa da operação", async () => {
    await fila.enfileirar(ANA, { tipo: "update", id: "obra-1" });
    const quebrado = criarSincronizador({
      fila: {
        ...fila,
        tomarTrava: async () => {
          throw new Error("banco sumiu");
        },
      },
      funcoes: {},
      userId: () => ANA,
      ambiente: () => ambiente,
      processo: "p1",
    });

    const d = await quebrado.disparar("manual");
    expect(d.porque).toBe("erro-do-sincronizador");
    const linha = await banco.primeira<{ tentativas: number }>("select tentativas from fila");
    expect(linha?.tentativas).toBe(0);
  });

  // ---------- duas rodadas no mesmo processo não se sobrepõem ----------
  // A trava do SQLite aceita de novo o MESMO dono: ela barra outro
  // processo, e não o "tentar agora" tocado no meio de uma rodada lenta,
  // nem o app que volta à frente enquanto a ida para trás ainda envia. As
  // duas liam a mesma fila e mandavam tudo duas vezes.
  it("um disparo no meio de outro não começa uma segunda rodada", async () => {
    await fila.enfileirar(ANA, { tipo: "update", id: "obra-1", campos: { chapter: 2 } });
    let soltar: () => void = () => {};
    const segura = new Promise<void>((r) => (soltar = r));
    let envios = 0;
    const s = criarSincronizador({
      fila,
      funcoes: {
        atualizar: async () => {
          envios += 1;
          await segura;
        },
      },
      userId: () => ANA,
      ambiente: () => ambiente,
      processo: "p1",
    });

    const primeiro = s.disparar("segundo-plano");
    await new Promise((r) => setTimeout(r, 0));
    const segundo = await s.disparar("manual");
    expect(segundo).toEqual({ gatilho: "manual", feito: false, porque: "em-curso" });
    soltar();
    expect((await primeiro).feito).toBe(true);
    expect(envios).toBe(1);
  });

  it("guarda o último disparo, que é o que a tela de diagnóstico lê", async () => {
    const s = montar();
    await s.disparar("manual");
    expect(s.ultimoDisparo()?.gatilho).toBe("manual");
  });
});

// ---------- a anotação na subida (Passo 9c, ADR 0029) ----------
// Na fila ela é `notes`/`notes_publica`, dentro da obra; aqui ela sai da
// linha de `obras` e vai para `obras_notas`.
describe("a anotação sobe para obras_notas", () => {
  const OBRA = "11111111-1111-4111-8111-111111111111";

  it("só a anotação mudou: a obra é tocada (sobe em Recentes) e a nota é gravada", async () => {
    const tabelas = tabelasDeMentira();
    await funcoesDeSync(tabelas, ANA).atualizar?.(OBRA, {
      notes: "  li no ônibus  ",
      notes_publica: true,
    });
    const [obra, nota] = tabelas.chamadas;
    expect(obra).toMatchObject({ tabela: "obras", op: "atualizar", id: OBRA });
    expect(Object.keys(obra?.linha ?? {})).toEqual(["updated_at"]);
    expect(nota).toMatchObject({
      tabela: "obras_notas",
      op: "gravar",
      linha: { obra_id: OBRA, user_id: ANA, texto: "li no ônibus", publica: true },
    });
  });

  it("a anotação nunca vai para a linha de obras", async () => {
    const tabelas = tabelasDeMentira();
    await funcoesDeSync(tabelas, ANA).atualizar?.(OBRA, { chapter: 3, notes: "x" });
    expect(tabelas.chamadas[0]?.linha).toEqual({ chapter: 3 });
  });

  it("texto vazio apaga a linha — a marca vai junto", async () => {
    const tabelas = tabelasDeMentira();
    await funcoesDeSync(tabelas, ANA).atualizar?.(OBRA, { notes: "   ", notes_publica: true });
    expect(tabelas.chamadas.at(-1)).toMatchObject({
      tabela: "obras_notas",
      op: "apagarPor",
      id: OBRA,
    });
  });

  it("a marca só é verdade quando veio `true`", async () => {
    const tabelas = tabelasDeMentira();
    await funcoesDeSync(tabelas, ANA).atualizar?.(OBRA, { notes: "x" });
    expect(tabelas.chamadas.at(-1)?.linha?.publica).toBe(false);
  });

  it("no insert, a nota vai DEPOIS da obra, com o id dela", async () => {
    const tabelas = tabelasDeMentira();
    await funcoesDeSync(tabelas, ANA).criar?.({ name: "Nova", notes: "começo" }, OBRA);
    expect(tabelas.chamadas.map((c) => [c.tabela, c.op])).toEqual([
      ["obras", "inserir"],
      ["obras_notas", "gravar"],
    ]);
    expect(tabelas.chamadas[0]?.linha).not.toHaveProperty("notes");
    expect(tabelas.chamadas[1]?.linha).toMatchObject({ obra_id: OBRA, texto: "começo" });
  });

  // A obra subiu, a nota falhou, e a operação voltou para a fila: na nova
  // tentativa o insert dá 23505. Com anotação junto, isso é "a obra já está
  // lá" — e a nota segue, em vez de se perder.
  it("insert duplicado com anotação: segue para a nota", async () => {
    const tabelas = tabelasDeMentira((c) =>
      c.op === "inserir" ? { code: "23505", message: "duplicate key" } : null
    );
    const r = await funcoesDeSync(tabelas, ANA).criar?.({ name: "Nova", notes: "começo" }, OBRA);
    expect(r).toEqual({ id: OBRA });
    expect(tabelas.chamadas.at(-1)).toMatchObject({ tabela: "obras_notas", op: "gravar" });
  });

  it("insert duplicado SEM anotação continua erro — quem decide é a fila", async () => {
    const tabelas = tabelasDeMentira((c) =>
      c.op === "inserir" ? { code: "23505", message: "duplicate key" } : null
    );
    await expect(funcoesDeSync(tabelas, ANA).criar?.({ name: "Nova" }, OBRA)).rejects.toMatchObject(
      { code: "23505" }
    );
  });

  it("a falha da nota sobe com o código, para a fila tentar de novo", async () => {
    const tabelas = tabelasDeMentira((c) =>
      c.tabela === "obras_notas" ? { code: "", message: "Network request failed" } : null
    );
    await expect(funcoesDeSync(tabelas, ANA).atualizar?.(OBRA, { notes: "x" })).rejects.toThrow(
      /Network/
    );
  });
});
