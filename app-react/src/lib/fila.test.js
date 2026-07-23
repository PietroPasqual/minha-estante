import { describe, it, expect, beforeEach, vi } from "vitest";
import { filaAdd, filaLer, filaLimpar, filaEnviar, ehTemporario, idTemporario } from "./fila";

describe("fila offline", () => {
  beforeEach(() => filaLimpar());

  it("guarda uma operação simples", () => {
    filaAdd({ t: "update", id: "o1", fields: { chapter: 5 } });
    expect(filaLer()).toHaveLength(1);
  });

  it("funde updates repetidos da mesma obra", () => {
    filaAdd({ t: "update", id: "o1", fields: { chapter: 5 } });
    filaAdd({ t: "update", id: "o1", fields: { chapter: 6 } });
    filaAdd({ t: "update", id: "o1", fields: { favorite: true } });
    const f = filaLer();
    expect(f).toHaveLength(1);
    expect(f[0].fields).toEqual({ chapter: 6, favorite: true });
  });

  it("update de obra ainda não criada entra no próprio insert", () => {
    filaAdd({ t: "insert", tmp: "tmp_1", obra: { name: "X", chapter: 1 } });
    filaAdd({ t: "update", id: "tmp_1", fields: { chapter: 9 } });
    const f = filaLer();
    expect(f).toHaveLength(1);
    expect(f[0].obra.chapter).toBe(9);
  });

  it("criar e apagar a mesma obra offline se anulam", () => {
    filaAdd({ t: "insert", tmp: "tmp_1", obra: { name: "X" } });
    filaAdd({ t: "update", id: "tmp_1", fields: { chapter: 3 } });
    filaAdd({ t: "delete", id: "tmp_1" });
    expect(filaLer()).toHaveLength(0);
  });

  it("apagar obra existente descarta os updates pendentes dela", () => {
    filaAdd({ t: "update", id: "o1", fields: { chapter: 3 } });
    filaAdd({ t: "delete", id: "o1" });
    const f = filaLer();
    expect(f).toHaveLength(1);
    expect(f[0].t).toBe("delete");
  });

  it("envia tudo e devolve o id real do que foi criado", async () => {
    filaAdd({ t: "insert", tmp: "tmp_1", obra: { name: "X" } });
    filaAdd({ t: "update", id: "o2", fields: { chapter: 7 } });
    filaAdd({ t: "delete", id: "o3" });

    const criar = vi.fn(async (o) => ({ ...o, id: "real_1" }));
    const atualizar = vi.fn(async () => ({}));
    const remover = vi.fn(async () => {});

    const r = await filaEnviar({ criar, atualizar, remover });
    expect(r.enviados).toBe(3);
    expect(r.remapeados).toEqual({ tmp_1: "real_1" });
    expect(filaLer()).toHaveLength(0);
  });

  it("o que falhar continua na fila", async () => {
    filaAdd({ t: "update", id: "o1", fields: { chapter: 1 } });
    filaAdd({ t: "update", id: "o2", fields: { chapter: 2 } });

    const atualizar = vi.fn(async (id) => { if (id === "o2") throw new Error("falhou"); });
    const r = await filaEnviar({ criar: vi.fn(), atualizar, remover: vi.fn() });

    expect(r.enviados).toBe(1);
    expect(filaLer()).toHaveLength(1);
    expect(filaLer()[0].id).toBe("o2");
  });

  it("reconhece ids temporários", () => {
    expect(ehTemporario(idTemporario())).toBe(true);
    expect(ehTemporario("abc-123")).toBe(false);
  });
});
