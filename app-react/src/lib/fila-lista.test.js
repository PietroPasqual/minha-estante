import { describe, it, expect, beforeEach, vi } from "vitest";
import { filaAdd, filaEnviar, filaLer, filaLimpar, filaConta } from "./fila";

// ---------- publicar uma lista sem rede ----------
// O evento `listou` é o primeiro do feed que NÃO é sobre uma obra: o
// assunto dele é o nome da coleção, numa coluna própria. A fila
// desmontava e remontava a operação campo a campo, e o campo novo não
// estava na lista — a lista publicada no metrô chegava ao banco como
// `listou` sem assunto, e o CHECK
// `(tipo = 'listou') = (colecao is not null)` recusava a linha. Como o
// erro não é de rede, a operação voltava para a fila e ia apanhar de
// novo em toda sincronização, para sempre.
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
  atividade: vi.fn(async () => {}),
});

describe("o `listou` atravessa a fila inteiro", () => {
  it("a coleção chega do outro lado", async () => {
    filaAdd({
      t: "atividade",
      tipo: "listou",
      obra_id: null,
      colecao: "Berserk",
      dados: {},
      quando: "2026-08-06T22:00:00.000Z",
    });

    const f = funcoes();
    await filaEnviar(f);

    expect(f.atividade).toHaveBeenCalledWith({
      // A chave de idempotência, sorteada no `filaAdd`: é ela que impede
      // duas abas de publicarem o mesmo evento duas vezes no feed.
      id: expect.any(String),
      tipo: "listou",
      obra_id: null,
      colecao: "Berserk",
      dados: {},
      quando: "2026-08-06T22:00:00.000Z",
    });
    expect(filaLer()).toHaveLength(0);
  });

  // O carimbo é o mesmo cuidado dos outros tipos: a lista publicada na
  // sexta sem rede não pode aparecer no feed como se fosse de segunda.
  it("leva o momento em que aconteceu, não o da sincronização", async () => {
    filaAdd({
      t: "atividade",
      tipo: "listou",
      colecao: "A",
      dados: {},
      quando: "2026-08-01T10:00:00.000Z",
    });
    const f = funcoes();
    await filaEnviar(f);
    expect(f.atividade.mock.calls[0][0].quando).toBe("2026-08-01T10:00:00.000Z");
  });

  it("os eventos de obra continuam com coleção nula", async () => {
    filaAdd({
      t: "atividade",
      tipo: "finalizou",
      obra_id: "obra-1",
      dados: {},
      quando: "2026-08-06T22:00:00.000Z",
    });
    const f = funcoes();
    await filaEnviar(f);

    expect(f.atividade.mock.calls[0][0]).toMatchObject({
      tipo: "finalizou",
      obra_id: "obra-1",
      colecao: null,
    });
  });

  // Sem a função de atividade, a operação fica guardada — mesma regra
  // do `leitura`, e é o que impede o evento de se perder em silêncio.
  it("sem a função, a lista continua na fila", async () => {
    filaAdd({ t: "atividade", tipo: "listou", colecao: "A", dados: {}, quando: "x" });
    const { atividade, ...semAtividade } = funcoes();
    await filaEnviar(semAtividade);

    expect(filaLer()).toHaveLength(1);
    expect(filaLer()[0].colecao).toBe("A");
  });
});
