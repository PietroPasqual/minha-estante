import { DatabaseSync } from "node:sqlite";

import type { Criterios } from "@/nucleo/filtros";
import { ABAS, ORDEM_DOS_STATUS, type NomeDeAba } from "@/nucleo/tipos";
import { criarRepositorio } from "@/recursos/estante/repositorio";
import { criarFila, type BancoLocal } from "@/sync/fila";
import { ehUuid, idRealDe } from "@/nucleo/ids";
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

describe("a estante local", () => {
  let banco: ReturnType<typeof bancoDeTeste>;
  let fila: ReturnType<typeof criarFila>;
  let repo: ReturnType<typeof criarRepositorio>;
  let contador = 0;

  beforeEach(async () => {
    banco = bancoDeTeste();
    contador = 0;
    fila = criarFila(banco, () => 1_000_000);
    repo = criarRepositorio(
      banco,
      fila,
      () => 1_000_000,
      () => uuidDeTeste((contador += 1))
    );
    await fila.preparar();
    await repo.preparar();
  });

  afterEach(() => banco.fechar());

  it("o esquema pode ser aplicado duas vezes", async () => {
    await expect(repo.preparar()).resolves.toBeUndefined();
  });

  it("adicionar guarda na estante E na fila, de uma vez", async () => {
    const obra = await repo.adicionar(ANA, { name: "Berserk", tipo: "manga" });

    expect(obra.id).toMatch(/^tmp_/);
    expect(await repo.listar(ANA)).toHaveLength(1);
    expect(await fila.pendentesDe(ANA)).toHaveLength(1);
  });

  // ---------- o par tem de ser tudo ou nada ----------
  // Separados, um erro entre a gravação local e o enfileiramento deixa a
  // tela mostrando uma alteração que nunca vai subir — e não há como a
  // pessoa descobrir, porque na tela está lá.
  it("se a fila falhar, a estante não fica com a alteração órfã", async () => {
    const filaQuebrada = {
      ...fila,
      enfileirar: async () => {
        throw new Error("fila indisponível");
      },
    };
    const repoFragil = criarRepositorio(
      banco,
      filaQuebrada,
      () => 1_000_000,
      () => uuidDeTeste(999)
    );

    await expect(repoFragil.adicionar(ANA, { name: "Nunca" })).rejects.toThrow();
    expect(await repo.listar(ANA)).toHaveLength(0);
  });

  it("o +1 grava o estado E a história — são coisas diferentes", async () => {
    const obra = await repo.adicionar(ANA, { name: "Solo Leveling", chapter: 111 });
    await fila.limparConta(ANA);

    const novo = await repo.avancar(ANA, obra.id);

    expect(novo).toEqual({ capitulo: 112, mudou: true });
    const pendentes = await fila.pendentesDe(ANA);
    expect(pendentes.map((o) => o.tipo).sort()).toEqual(["leitura", "update"]);
  });

  it("a leitura leva um opId — sem ele o reenvio contaria o capítulo duas vezes", async () => {
    const obra = await repo.adicionar(ANA, { name: "X" });
    await fila.limparConta(ANA);
    await repo.avancar(ANA, obra.id);

    const leitura = (await fila.pendentesDe(ANA)).find((o) => o.tipo === "leitura");
    // UUID, e não só "alguma coisa": o opId vira `leituras.id`, que é
    // `uuid` no banco. Com `toBeTruthy` aqui, um id como "k2j3h4" passava
    // no teste e voltava 22P02 do Postgres — quarentena na 1ª tentativa.
    expect(ehUuid(leitura?.campos.opId)).toBe(true);
    expect(leitura?.campos.delta).toBe(1);
  });

  // ---------- o id que sobe é o que o banco aceita ----------
  // Ver nucleo/ids.ts: `obras.id` é uuid, e o id nascer aqui é o que faz um
  // insert repetido cair na chave primária em vez de duplicar a obra.
  it("a obra nasce com tmp_ + UUID, e o id real é dedutível dele", async () => {
    const obra = await repo.adicionar(ANA, { name: "X" });
    const insert = (await fila.pendentesDe(ANA)).find((o) => o.tipo === "insert");

    expect(obra.id).toMatch(/^tmp_/);
    expect(insert?.tmp).toBe(obra.id);
    expect(ehUuid(idRealDe(obra.id))).toBe(true);
  });

  it("um gerador que não dá UUID estoura no primeiro toque, sem gravar nada", async () => {
    const repoErrado = criarRepositorio(
      banco,
      fila,
      () => 1_000_000,
      () => Math.random().toString(36).slice(2)
    );

    await expect(repoErrado.adicionar(ANA, { name: "Nunca" })).rejects.toThrow(/UUID/);
    expect(await repo.listar(ANA)).toHaveLength(0);
    expect(await fila.pendentesDe(ANA)).toHaveLength(0);
  });

  it("e no +1 também: nem o estado nem a história ficam pela metade", async () => {
    const obra = await repo.adicionar(ANA, { name: "X", chapter: 5 });
    await fila.limparConta(ANA);
    const repoErrado = criarRepositorio(
      banco,
      fila,
      () => 1_000_000,
      () => "k2j3h4"
    );

    await expect(repoErrado.avancar(ANA, obra.id)).rejects.toThrow(/UUID/);
    expect((await repo.porId(ANA, obra.id))?.chapter).toBe(5);
    expect(await fila.pendentesDe(ANA)).toHaveLength(0);
  });

  // ---------- o carimbo tem de ser ISO ----------
  // `leituras.created_at` é timestamptz. Milissegundos crus viram erro de
  // sintaxe no Postgres, que a fila classifica como permanente: a leitura
  // morre na quarentena e a meta da semana fica parada enquanto o capítulo
  // sobe normalmente. Nada na tela diria isso.
  it("a leitura leva o carimbo em ISO, que é o que a coluna aceita", async () => {
    const obra = await repo.adicionar(ANA, { name: "X" });
    await fila.limparConta(ANA);
    await repo.avancar(ANA, obra.id);

    const leitura = (await fila.pendentesDe(ANA)).find((o) => o.tipo === "leitura");
    const carimbo = leitura?.campos.created_at;
    expect(typeof carimbo).toBe("string");
    expect(carimbo).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    expect(new Date(carimbo as string).getTime()).toBe(1_000_000);
  });

  it("avançar obra que não existe é erro, e não um +1 no vazio", async () => {
    await expect(repo.avancar(ANA, "nao-existe")).rejects.toThrow();
  });

  // Desde o Passo 9b, atravessar para "Finalizado" leva junto a data do
  // término (ADR 0028) — é o que a web grava. Sem total conhecido, o
  // capítulo fica onde está.
  it("mudar status grava local e enfileira só o que mudou, com a data do fim", async () => {
    const obra = await repo.adicionar(ANA, { name: "X" });
    await fila.limparConta(ANA);

    await repo.mudarCampos(ANA, obra.id, { status: "finalizado" });

    const atual = await repo.porId(ANA, obra.id);
    expect(atual?.status).toBe("finalizado");
    expect(atual?.finalizacoes).toEqual([new Date(1_000_000).toISOString()]);
    const pendente = (await fila.pendentesDe(ANA))[0];
    expect(pendente?.campos).toEqual({
      status: "finalizado",
      finalizacoes: [new Date(1_000_000).toISOString()],
    });
  });

  it("favorito sai como booleano para a fila e como 0/1 no SQLite", async () => {
    const obra = await repo.adicionar(ANA, { name: "X" });
    await fila.limparConta(ANA);
    await repo.mudarCampos(ANA, obra.id, { favorite: true });

    expect((await repo.porId(ANA, obra.id))?.favorite).toBe(true);
    expect((await fila.pendentesDe(ANA))[0]?.campos).toEqual({ favorite: true });
  });

  it("apagar tira da estante e enfileira o delete", async () => {
    const obra = await repo.adicionar(ANA, { name: "X" });
    await fila.limparConta(ANA);
    await repo.apagar(ANA, obra.id);

    expect(await repo.listar(ANA)).toHaveLength(0);
    expect((await fila.pendentesDe(ANA))[0]?.tipo).toBe("delete");
  });

  it("remapear troca o tmp_ pelo id real também na estante", async () => {
    const obra = await repo.adicionar(ANA, { name: "X" });
    await repo.remapear(ANA, obra.id, "id-do-servidor");

    expect(await repo.porId(ANA, obra.id)).toBe(null);
    expect((await repo.porId(ANA, "id-do-servidor"))?.name).toBe("X");
  });
});

describe("os filtros da estante", () => {
  let banco: ReturnType<typeof bancoDeTeste>;
  let repo: ReturnType<typeof criarRepositorio>;
  let contador = 0;

  beforeEach(async () => {
    banco = bancoDeTeste();
    contador = 0;
    const fila = criarFila(banco, () => 1_000_000);
    repo = criarRepositorio(
      banco,
      fila,
      () => 1_000_000,
      () => uuidDeTeste((contador += 1))
    );
    await fila.preparar();
    await repo.preparar();

    const a = await repo.adicionar(ANA, { name: "Berserk", tipo: "manga" });
    const b = await repo.adicionar(ANA, { name: "Duna", tipo: "livro" });
    const c = await repo.adicionar(ANA, { name: "Shogun", tipo: "serie" });
    await repo.mudarCampos(ANA, b.id, { status: "em_pausa" });
    await repo.mudarCampos(ANA, c.id, { status: "finalizado", favorite: true });
    await repo.mudarCampos(ANA, a.id, { favorite: true });
  });

  afterEach(() => banco.fechar());

  it("sem filtro devolve tudo", async () => {
    expect(await repo.listar(ANA)).toHaveLength(3);
  });

  it("filtra por status", async () => {
    const pausadas = await repo.listar(ANA, { aba: "em_pausa" });
    expect(pausadas.map((o) => o.name)).toEqual(["Duna"]);
  });

  it("'todos' não filtra nada", async () => {
    expect(await repo.listar(ANA, { aba: "todos" })).toHaveLength(3);
  });

  it("favoritos atravessa os status", async () => {
    const favoritas = await repo.listar(ANA, { aba: "favoritos" });
    expect(favoritas.map((o) => o.name).sort()).toEqual(["Berserk", "Shogun"]);
  });

  it("a busca não diferencia maiúscula", async () => {
    expect((await repo.listar(ANA, { busca: "BERS" })).map((o) => o.name)).toEqual(["Berserk"]);
  });

  it("a busca combina com o status", async () => {
    expect(await repo.listar(ANA, { aba: "em_pausa", busca: "berserk" })).toHaveLength(0);
  });

  it("busca em branco não filtra", async () => {
    expect(await repo.listar(ANA, { busca: "   " })).toHaveLength(3);
  });

  it("o tipo de cada obra sobrevive à ida e volta do SQLite", async () => {
    const tipos = (await repo.listar(ANA)).map((o) => o.tipo).sort();
    expect(tipos).toEqual(["livro", "manga", "serie"]);
  });
});

describe("a estante é por conta", () => {
  let banco: ReturnType<typeof bancoDeTeste>;
  let repo: ReturnType<typeof criarRepositorio>;
  let contador = 0;

  beforeEach(async () => {
    banco = bancoDeTeste();
    contador = 0;
    const fila = criarFila(banco, () => 1_000_000);
    repo = criarRepositorio(
      banco,
      fila,
      () => 1_000_000,
      () => uuidDeTeste((contador += 1))
    );
    await fila.preparar();
    await repo.preparar();
  });

  afterEach(() => banco.fechar());

  it("a Ana não vê a estante do Bruno", async () => {
    await repo.adicionar(BRUNO, { name: "Do Bruno" });
    expect(await repo.listar(ANA)).toHaveLength(0);
    expect(await repo.listar(BRUNO)).toHaveLength(1);
  });

  it("sair da conta não apaga a estante da outra", async () => {
    await repo.adicionar(ANA, { name: "Da Ana" });
    await repo.adicionar(BRUNO, { name: "Do Bruno" });
    await repo.limparConta(ANA);

    expect(await repo.listar(ANA)).toHaveLength(0);
    expect(await repo.listar(BRUNO)).toHaveLength(1);
  });

  it("a Ana não alcança a obra do Bruno nem pelo id", async () => {
    const dele = await repo.adicionar(BRUNO, { name: "Do Bruno" });
    expect(await repo.porId(ANA, dele.id)).toBe(null);
  });

  it("o mesmo id em duas contas são duas obras", async () => {
    await repo.adicionar(ANA, { name: "Da Ana" });
    contador = 0;
    await repo.adicionar(BRUNO, { name: "Do Bruno" });

    expect((await repo.listar(ANA))[0]?.name).toBe("Da Ana");
    expect((await repo.listar(BRUNO))[0]?.name).toBe("Do Bruno");
  });
});

// ---------- toda aba da tela tem de ser um filtro que existe ----------
// A tela manda o id da aba direto para `listar`. Uma aba nova que não fosse
// um status nem "todos"/"favoritos" filtraria por um status inexistente e
// mostraria a estante vazia — sem erro nenhum, sem nada para a pessoa ver.
// Por isso a montagem aqui põe uma obra em CADA status: qualquer aba que
// devolva zero é uma aba que não corresponde a nada.
describe("cada aba da tela corresponde a um filtro real", () => {
  let banco: ReturnType<typeof bancoDeTeste>;
  let repo: ReturnType<typeof criarRepositorio>;
  let contador = 0;

  beforeEach(async () => {
    banco = bancoDeTeste();
    contador = 0;
    const fila = criarFila(banco, () => 1_000_000);
    repo = criarRepositorio(
      banco,
      fila,
      () => 1_000_000,
      () => uuidDeTeste((contador += 1))
    );
    await fila.preparar();
    await repo.preparar();

    for (const status of ORDEM_DOS_STATUS) {
      const obra = await repo.adicionar(ANA, { name: `Obra ${status}` });
      await repo.mudarCampos(ANA, obra.id, { status, favorite: true });
    }
  });

  afterEach(() => banco.fechar());

  it.each(ABAS.map((a) => [a.id] as const))("a aba %s encontra alguma coisa", async (id) => {
    const criterios: Criterios = { aba: id };
    expect(await repo.listar(ANA, criterios)).not.toHaveLength(0);
  });

  it("e um status que não existe devolve zero — o teste acima teria valor", async () => {
    expect(await repo.listar(ANA, { aba: "abandonado" as NomeDeAba })).toHaveLength(0);
  });
});

describe("os campos que a tela de detalhe mexe", () => {
  let banco: ReturnType<typeof bancoDeTeste>;
  let fila: ReturnType<typeof criarFila>;
  let repo: ReturnType<typeof criarRepositorio>;

  beforeEach(async () => {
    banco = bancoDeTeste();
    let n = 0;
    fila = criarFila(banco, () => 1_000_000);
    repo = criarRepositorio(
      banco,
      fila,
      () => 1_000_000,
      () => uuidDeTeste((n += 1))
    );
    await fila.preparar();
    await repo.preparar();
  });

  afterEach(() => banco.fechar());

  it("o capítulo final vai como last_chapter para a fila", async () => {
    const obra = await repo.adicionar(ANA, { name: "X" });
    await fila.limparConta(ANA);
    await repo.mudarCampos(ANA, obra.id, { lastChapter: 300 });

    expect((await repo.porId(ANA, obra.id))?.lastChapter).toBe(300);
    expect((await fila.pendentesDe(ANA))[0]?.campos).toEqual({ last_chapter: 300 });
  });

  it("apagar o capítulo final grava nulo, e não zero", async () => {
    const obra = await repo.adicionar(ANA, { name: "X", lastChapter: 10 });
    await repo.mudarCampos(ANA, obra.id, { lastChapter: null });

    expect((await repo.porId(ANA, obra.id))?.lastChapter).toBe(null);
  });

  // ---------- `tags` é jsonb lá e texto aqui ----------
  // Mandar a string do SQLite para o PostgREST gravaria UMA tag, escrita
  // com colchetes e aspas.
  it("as tags sobem como lista e descem como lista", async () => {
    const obra = await repo.adicionar(ANA, { name: "X" });
    await fila.limparConta(ANA);
    await repo.mudarCampos(ANA, obra.id, { tags: ["shounen", "ação"] });

    expect((await repo.porId(ANA, obra.id))?.tags).toEqual(["shounen", "ação"]);
    expect((await fila.pendentesDe(ANA))[0]?.campos).toEqual({ tags: ["shounen", "ação"] });
  });

  it("a nota sobe como número", async () => {
    const obra = await repo.adicionar(ANA, { name: "X" });
    await fila.limparConta(ANA);
    await repo.mudarCampos(ANA, obra.id, { rating: 4.5 });

    expect((await repo.porId(ANA, obra.id))?.rating).toBe(4.5);
    expect((await fila.pendentesDe(ANA))[0]?.campos).toEqual({ rating: 4.5 });
  });
});

// ---------- o que a fila não pode receber ----------
// Um valor que fere um CHECK volta 23514 — permanente. A operação some na
// quarentena e a pessoa nunca vê por quê. Recusar aqui é o que impede isso.
describe("a estante recusa o que o banco recusaria", () => {
  let banco: ReturnType<typeof bancoDeTeste>;
  let fila: ReturnType<typeof criarFila>;
  let repo: ReturnType<typeof criarRepositorio>;

  beforeEach(async () => {
    banco = bancoDeTeste();
    let n = 0;
    fila = criarFila(banco, () => 1_000_000);
    repo = criarRepositorio(
      banco,
      fila,
      () => 1_000_000,
      () => uuidDeTeste((n += 1))
    );
    await fila.preparar();
    await repo.preparar();
  });

  afterEach(() => banco.fechar());

  it.each([
    ["nome vazio", { name: "  " }],
    ["nome de 301", { name: "a".repeat(301) }],
    ["capítulo negativo", { name: "X", chapter: -1 }],
    ["capítulo grande demais", { name: "X", chapter: 1_000_000 }],
    ["capítulo final negativo", { name: "X", lastChapter: -1 }],
    ["31 tags", { name: "X", tags: Array.from({ length: 31 }, (_, i) => `t${i}`) }],
    ["tag de 61", { name: "X", tags: ["a".repeat(61)] }],
  ])("adicionar recusa %s, e não enfileira nada", async (_nome, dados) => {
    await expect(repo.adicionar(ANA, dados as { name: string })).rejects.toThrow();
    expect(await fila.pendentesDe(ANA)).toHaveLength(0);
    expect(await repo.listar(ANA)).toHaveLength(0);
  });

  it("a recusa diz qual campo, para a tela saber onde apontar", async () => {
    await expect(repo.adicionar(ANA, { name: "" })).rejects.toMatchObject({ campo: "nome" });
    await expect(repo.adicionar(ANA, { name: "X", chapter: -1 })).rejects.toMatchObject({
      campo: "capitulo",
    });
  });

  it("mudarCampos recusa a nota fora da escala do banco", async () => {
    const obra = await repo.adicionar(ANA, { name: "X" });
    await fila.limparConta(ANA);

    await expect(repo.mudarCampos(ANA, obra.id, { rating: 11 })).rejects.toMatchObject({
      campo: "nota",
    });
    expect(await fila.pendentesDe(ANA)).toHaveLength(0);
    expect(await repo.mudarCampos(ANA, obra.id, { rating: 10 })).toEqual({});
  });

  it("o nome entra aparado, e não com o espaço que a pessoa digitou", async () => {
    const obra = await repo.adicionar(ANA, { name: "  Berserk  " });
    expect(obra.name).toBe("Berserk");
    expect((await fila.pendentesDe(ANA))[0]?.campos.name).toBe("Berserk");
  });

  it("as tags da criação sobem como lista e ficam na estante", async () => {
    const obra = await repo.adicionar(ANA, { name: "X", tags: ["shounen"] });
    expect((await repo.porId(ANA, obra.id))?.tags).toEqual(["shounen"]);
    expect((await fila.pendentesDe(ANA))[0]?.campos.tags).toEqual(["shounen"]);
  });

  it("o status escolhido na criação é o que vai, e não 'lendo' sempre", async () => {
    const obra = await repo.adicionar(ANA, { name: "X", status: "comecar" });
    expect(obra.status).toBe("comecar");
    expect((await fila.pendentesDe(ANA))[0]?.campos.status).toBe("comecar");
  });
});

describe("a capa vinda do catálogo", () => {
  let banco: ReturnType<typeof bancoDeTeste>;
  let fila: ReturnType<typeof criarFila>;
  let repo: ReturnType<typeof criarRepositorio>;

  beforeEach(async () => {
    banco = bancoDeTeste();
    let n = 0;
    fila = criarFila(banco, () => 1_000_000);
    repo = criarRepositorio(
      banco,
      fila,
      () => 1_000_000,
      () => uuidDeTeste((n += 1))
    );
    await fila.preparar();
    await repo.preparar();
  });

  afterEach(() => banco.fechar());

  it("a capa escolhida fica na estante E vai na fila", async () => {
    const capa = "https://image.tmdb.org/t/p/w500/a.jpg";
    const obra = await repo.adicionar(ANA, { name: "Breaking Bad", coverUrl: capa });

    expect((await repo.porId(ANA, obra.id))?.coverUrl).toBe(capa);
    expect((await fila.pendentesDe(ANA))[0]?.campos.cover_url).toBe(capa);
  });

  it("sem capa a coluna vai nula, e não vazia", async () => {
    const obra = await repo.adicionar(ANA, { name: "Sem capa" });
    expect((await repo.porId(ANA, obra.id))?.coverUrl).toBe(null);
    expect((await fila.pendentesDe(ANA))[0]?.campos.cover_url).toBe(null);
  });
});

// ---------- um status que o app não conhece (ADR 0023) ----------
// Com a estante descendo do servidor, um status de uma web mais nova chega
// antes da versão do app que o conhece. O card desenha pela tabela de
// status, e um valor fora dela quebrava a tela inteira.
describe("um status que o app não conhece", () => {
  let banco: ReturnType<typeof bancoDeTeste>;
  let fila: ReturnType<typeof criarFila>;
  let repo: ReturnType<typeof criarRepositorio>;
  const ID = uuidDeTeste(500);

  beforeEach(async () => {
    banco = bancoDeTeste();
    let n = 0;
    fila = criarFila(banco, () => 1_000_000);
    repo = criarRepositorio(
      banco,
      fila,
      () => 1_000_000,
      () => uuidDeTeste((n += 1))
    );
    await fila.preparar();
    await repo.preparar();
    // Como a descida grava: o valor cru do servidor, sem interpretar.
    await banco.executar(
      `insert into obras (id, user_id, name, status, updated_at) values (?, ?, ?, ?, ?)`,
      [ID, ANA, "Vinda do futuro", "abandonado", 1]
    );
  });

  afterEach(() => banco.fechar());

  it("é lido como 'lendo', que é onde a web o faz cair", async () => {
    expect((await repo.porId(ANA, ID))?.status).toBe("lendo");
  });

  it("aparece na aba Lendo, e não só em Todos", async () => {
    expect((await repo.listar(ANA, { aba: "lendo" })).map((o) => o.id)).toEqual([ID]);
    expect(await repo.listar(ANA, { aba: "comecar" })).toHaveLength(0);
    expect(await repo.listar(ANA, { aba: "dropado" })).toHaveLength(0);
  });

  it("o valor cru continua no SQLite — só a leitura o interpreta", async () => {
    const linha = await banco.primeira<{ status: string }>(
      "select status from obras where id = ?",
      [ID]
    );
    expect(linha?.status).toBe("abandonado");
  });

  it("mexer em outra coisa não sobe o status, e o servidor fica com o dele", async () => {
    await repo.mudarCampos(ANA, ID, { rating: 8 });
    const [op] = await fila.pendentesDe(ANA);
    expect(op?.campos).toEqual({ rating: 8 });
  });

  it("o status conhecido continua sendo o que é", async () => {
    await banco.executar("update obras set status = 'dropado' where id = ?", [ID]);
    expect((await repo.porId(ANA, ID))?.status).toBe("dropado");
    expect(await repo.listar(ANA, { aba: "lendo" })).toHaveLength(0);
  });

  it("'toString' não é status — `in` diria que é", async () => {
    await banco.executar("update obras set status = 'toString' where id = ?", [ID]);
    expect((await repo.porId(ANA, ID))?.status).toBe("lendo");
  });
});

// ---------- Passo 9a: a estante filtra pela regra da web (ADR 0027) ----------
describe("a coluna serie chega a um aparelho que já tinha a tabela", () => {
  it("o preparar a acrescenta, mantém as linhas, e pode rodar de novo", async () => {
    const banco = bancoDeTeste();
    // A tabela como a versão anterior do app a criava: sem `serie`.
    await banco.executar(
      `create table obras (
         id text not null, user_id text not null, name text not null,
         chapter real not null default 0, last_chapter real,
         status text not null default 'lendo', tipo text not null default 'manga',
         cover_url text, favorite integer not null default 0, rating real,
         tags text not null default '[]', updated_at integer not null,
         primary key (id, user_id))`
    );
    await banco.executar(`insert into obras (id, user_id, name, updated_at) values (?, ?, ?, ?)`, [
      uuidDeTeste(900),
      ANA,
      "De antes",
      1,
    ]);
    const fila = criarFila(banco, () => 1_000_000);
    const repo = criarRepositorio(
      banco,
      fila,
      () => 1_000_000,
      () => uuidDeTeste(901)
    );
    await fila.preparar();
    await repo.preparar();
    await repo.preparar();

    const colunas = await banco.todas<{ name: string }>("pragma table_info(obras)");
    expect(colunas.filter((c) => c.name === "serie")).toHaveLength(1);
    const [obra] = await repo.todas(ANA);
    expect(obra).toMatchObject({ name: "De antes", serie: null });
    banco.fechar();
  });
});

describe("arquivadas, ordem de entrada e pasta", () => {
  let banco: ReturnType<typeof bancoDeTeste>;
  let fila: ReturnType<typeof criarFila>;
  let repo: ReturnType<typeof criarRepositorio>;

  const servidor = (n: number, campos: Record<string, unknown>) => ({
    id: uuidDeTeste(n),
    name: `Obra ${n}`,
    chapter: 0,
    lastChapter: null,
    status: "lendo",
    tipo: "manga",
    coverUrl: null,
    favorite: false,
    rating: null,
    tags: [] as string[],
    serie: null,
    primeiroCapitulo: null,
    releituras: [] as string[],
    finalizacoes: [] as string[],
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
    fila = criarFila(banco, () => 1_000_000);
    repo = criarRepositorio(
      banco,
      fila,
      () => 1_000_000,
      () => uuidDeTeste((n += 1))
    );
    await fila.preparar();
    await repo.preparar();
    await repo.receberDoServidor(ANA, [
      servidor(11, { name: "Ativa velha", atualizadaEm: 1_000 }),
      servidor(12, { name: "Arquivada lendo", tags: ["_arquivada"], atualizadaEm: 9_000 }),
      servidor(13, { name: "Favorita velha", favorite: true, atualizadaEm: 500 }),
      // O id maior entra PRIMEIRO: sem o `id` no desempate, o SQLite devolveria
      // na ordem de inserção e o teste de ordem não veria a diferença.
      servidor(15, { name: "Empate A", atualizadaEm: 5_000, serie: "Musashi" }),
      servidor(14, { name: "Empate B", atualizadaEm: 5_000 }),
    ]);
  });

  afterEach(() => banco.fechar());

  it("a estante, a Pilha e o Ler não veem a arquivada", async () => {
    const nomes = (await repo.listar(ANA, { aba: "lendo" })).map((o) => o.name);
    expect(nomes).not.toContain("Arquivada lendo");
    expect(await repo.listar(ANA)).toHaveLength(4);
  });

  it("'ver arquivadas' mostra só elas, e `todas` vê as cinco", async () => {
    expect((await repo.listar(ANA, { mostrarArquivadas: true })).map((o) => o.name)).toEqual([
      "Arquivada lendo",
    ]);
    expect(await repo.todas(ANA)).toHaveLength(5);
  });

  // A ordem de entrada é a da web: updated_at decrescente e depois id.
  // Ela desempata as ordenações, então tem de ser a mesma.
  it("entrada em updated_at decrescente e id; em Recentes a favorita sobe", async () => {
    expect((await repo.todas(ANA)).map((o) => o.name)).toEqual([
      "Arquivada lendo",
      "Empate B",
      "Empate A",
      "Ativa velha",
      "Favorita velha",
    ]);
    expect((await repo.listar(ANA)).map((o) => o.name)).toEqual([
      "Favorita velha",
      "Empate B",
      "Empate A",
      "Ativa velha",
    ]);
  });

  it("a pasta que desceu do servidor é achada pela busca", async () => {
    expect((await repo.listar(ANA, { busca: "musa" })).map((o) => o.name)).toEqual(["Empate A"]);
  });

  it("a pasta que muda no servidor muda aqui na descida seguinte", async () => {
    await repo.receberDoServidor(ANA, [
      servidor(15, { name: "Empate A", atualizadaEm: 6_000, serie: "Kojiro" }),
    ]);
    expect(await repo.listar(ANA, { busca: "musa" })).toHaveLength(0);
    expect((await repo.listar(ANA, { busca: "koji" })).map((o) => o.name)).toEqual(["Empate A"]);
  });

  it("arquivar é a tag reservada, e ela sobe como tag", async () => {
    const [ativa] = await repo.listar(ANA, { busca: "Ativa velha" });
    await repo.mudarCampos(ANA, ativa!.id, { tags: [...ativa!.tags, "_arquivada"] });
    expect(await repo.listar(ANA, { busca: "Ativa velha" })).toHaveLength(0);
    const pendentes = await fila.pendentesDe(ANA);
    expect(pendentes.at(-1)?.campos).toEqual({ tags: ["_arquivada"] });
  });
});
