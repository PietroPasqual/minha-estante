import { describe, it, expect, beforeEach, vi } from "vitest";
import { filaAdd, filaEnviar, filaLer, filaLimpar, idTemporario, filaConta } from "./fila";

// ---------- O quarto tipo de operação ----------
// Ler offline nunca chegava à tabela `leituras`: a gravação do capítulo
// caía na fila e era reenviada, mas `registrarLeituraNoBanco` era um
// `.catch(() => {})` que morria ali. Quem lia 30 capítulos no metrô via
// `obras.chapter` subir 30 e o histórico ganhar nada — a sequência 🔥 e
// o mapa de calor já mentiam por causa disso.
beforeEach(() => {
  filaConta("u1");
  localStorage.clear();
  filaLimpar();
});

const funcoes = () => ({
  criar: vi.fn(async (o) => ({ ...o, id: "real-1" })),
  atualizar: vi.fn(async () => ({})),
  remover: vi.fn(async () => {}),
  leitura: vi.fn(async () => {}),
});

describe("a fila guarda a leitura, não só o capítulo", () => {
  it("envia obra_id, delta e o instante em que aconteceu", async () => {
    filaAdd({ t: "leitura", id: "obra-1", delta: 30, quando: "2026-08-06T22:00:00.000Z" });
    const f = funcoes();
    const r = await filaEnviar(f);

    expect(r.enviados).toBe(1);
    // O quarto argumento é a chave de idempotência, sorteada no
    // `filaAdd` — o valor não é previsível, mas a presença dele é o que
    // impede duas abas de gravarem a mesma leitura duas vezes.
    expect(f.leitura).toHaveBeenCalledWith(
      "obra-1",
      30,
      "2026-08-06T22:00:00.000Z",
      expect.any(String)
    );
    expect(filaLer()).toHaveLength(0);
  });

  // O carimbo é o ponto todo desta operação. Sem ele o banco põe `now()`,
  // que é a hora da SINCRONIZAÇÃO — a leitura de sexta no metrô
  // apareceria no mapa de calor na segunda, quando o celular voltou.
  it("o carimbo atravessa a fila sem ser trocado pelo de agora", async () => {
    const sexta = "2026-08-07T23:40:00.000Z";
    filaAdd({ t: "leitura", id: "obra-1", delta: 5, quando: sexta });
    const f = funcoes();
    await filaEnviar(f);
    expect(f.leitura.mock.calls[0][2]).toBe(sexta);
  });

  // Ao contrário do `update`, duas leituras da mesma obra NÃO se fundem:
  // são dois momentos diferentes, e somar os deltas juntaria a leitura de
  // terça com a de quinta num carimbo só.
  it("duas leituras da mesma obra continuam duas", async () => {
    filaAdd({ t: "leitura", id: "obra-1", delta: 3, quando: "2026-08-04T10:00:00.000Z" });
    filaAdd({ t: "leitura", id: "obra-1", delta: 7, quando: "2026-08-06T10:00:00.000Z" });
    expect(filaLer()).toHaveLength(2);

    const f = funcoes();
    await filaEnviar(f);
    expect(f.leitura).toHaveBeenCalledTimes(2);
    expect(f.leitura.mock.calls[0][1]).toBe(3);
    expect(f.leitura.mock.calls[1][1]).toBe(7);
  });

  it("o update continua se fundindo, como sempre foi", async () => {
    filaAdd({ t: "update", id: "obra-1", fields: { chapter: 3 } });
    filaAdd({ t: "update", id: "obra-1", fields: { chapter: 10 } });
    expect(filaLer()).toHaveLength(1);
    expect(filaLer()[0].fields.chapter).toBe(10);
  });
});

describe("leitura de obra que ainda não existe no banco", () => {
  // `leituras.obra_id` tem chave estrangeira. Mandar com id temporário é
  // erro de FK garantido — a leitura espera o insert da obra passar.
  it("espera o id real chegar antes de sair", async () => {
    const tmp = idTemporario();
    filaAdd({ t: "insert", tmp, obra: { name: "Nova" } });
    filaAdd({ t: "leitura", id: tmp, delta: 4, quando: "2026-08-06T10:00:00.000Z" });

    const f = funcoes();
    await filaEnviar(f);

    // o insert devolveu o id real, e a leitura saiu com ELE
    expect(f.leitura).toHaveBeenCalledTimes(1);
    expect(f.leitura.mock.calls[0][0]).toBe("real-1");
    expect(filaLer()).toHaveLength(0);
  });

  it("se o insert falhar, a leitura fica na fila em vez de estourar a FK", async () => {
    const tmp = idTemporario();
    filaAdd({ t: "insert", tmp, obra: { name: "Nova" } });
    filaAdd({ t: "leitura", id: tmp, delta: 4, quando: "2026-08-06T10:00:00.000Z" });

    const f = funcoes();
    f.criar = vi.fn(async () => {
      throw new Error("sem rede");
    });
    await filaEnviar(f);

    expect(f.leitura).not.toHaveBeenCalled();
    expect(filaLer()).toHaveLength(2);
  });
});

describe("apagar a obra descarta as leituras dela", () => {
  // A FK é `on delete cascade`: o banco apagaria a linha logo em
  // seguida. Enviar seria gastar requisição para criar algo condenado.
  it("o delete tira as leituras pendentes junto", () => {
    filaAdd({ t: "leitura", id: "obra-1", delta: 3, quando: "2026-08-06T10:00:00.000Z" });
    filaAdd({ t: "leitura", id: "obra-2", delta: 9, quando: "2026-08-06T10:00:00.000Z" });
    filaAdd({ t: "delete", id: "obra-1" });

    const restante = filaLer();
    expect(restante.filter((x) => x.t === "leitura")).toHaveLength(1);
    expect(restante.find((x) => x.t === "leitura").id).toBe("obra-2");
  });
});

describe("quem envia sem a função de leitura não apaga histórico", () => {
  // Omissão não pode virar perda silenciosa: a operação fica guardada
  // para quando alguém souber enviá-la.
  it("a leitura continua na fila", async () => {
    filaAdd({ t: "leitura", id: "obra-1", delta: 3, quando: "2026-08-06T10:00:00.000Z" });
    const r = await filaEnviar({
      criar: vi.fn(),
      atualizar: vi.fn(),
      remover: vi.fn(),
    });
    expect(r.enviados).toBe(0);
    expect(filaLer()).toHaveLength(1);
  });
});
