import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  filaAdd,
  filaLer,
  filaConta,
  filaLimpar,
  filaEnviar,
  ehTemporario,
  idTemporario,
  idRealDe,
  filaTamanho,
} from "./fila";

describe("fila offline", () => {
  beforeEach(() => {
    filaConta("u1");
    filaLimpar();
  });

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

    const atualizar = vi.fn(async (id) => {
      if (id === "o2") throw new Error("falhou");
    });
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

// ---------- Reenviar não pode criar cópia ----------
// Se a gravação chega ao banco mas a RESPOSTA se perde (rede caindo no
// milissegundo errado), a fila guarda a operação e reenvia. Sem um id
// decidido no aparelho, o reenvio criava uma SEGUNDA obra igual.
describe("insert reenviado depois de resposta perdida", () => {
  beforeEach(() => localStorage.clear());

  const duplicata = () =>
    Object.assign(new Error("duplicate key value violates unique constraint"), { code: "23505" });

  it("o id vai junto no insert, decidido no aparelho", async () => {
    const tmp = idTemporario();
    filaAdd({ t: "insert", tmp, obra: { name: "Berserk" } });

    const criar = vi.fn(async (o) => ({ ...o, id: o.id }));
    await filaEnviar({ criar, atualizar: vi.fn(), remover: vi.fn() });

    expect(criar.mock.calls[0][0].id).toBe(idRealDe(tmp));
  });

  it("chave duplicada conta como enviado, sem criar a cópia", async () => {
    const tmp = idTemporario();
    filaAdd({ t: "insert", tmp, obra: { name: "Berserk" } });

    const criar = vi.fn(async () => {
      throw duplicata();
    });
    const r = await filaEnviar({ criar, atualizar: vi.fn(), remover: vi.fn() });

    expect(criar).toHaveBeenCalledTimes(1);
    expect(r.enviados).toBe(1);
    expect(r.remapeados[tmp]).toBe(idRealDe(tmp));
    expect(filaTamanho()).toBe(0); // saiu da fila: não tenta de novo
  });

  it("falha de rede continua guardada para a próxima vez", async () => {
    const tmp = idTemporario();
    filaAdd({ t: "insert", tmp, obra: { name: "Berserk" } });

    const criar = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    await filaEnviar({ criar, atualizar: vi.fn(), remover: vi.fn() });

    expect(filaTamanho()).toBe(1);
  });

  // Fila gravada por uma versão ANTIGA do app: "tmp_<data>_<aleatório>"
  // não é uuid, e mandar isso como id faria o Postgres recusar a linha.
  it("fila antiga, sem uuid, sai sem id — como era antes", async () => {
    filaAdd({ t: "insert", tmp: "tmp_1754000000000_ab12x", obra: { name: "Antiga" } });

    const criar = vi.fn(async (o) => ({ ...o, id: "id-do-banco" }));
    await filaEnviar({ criar, atualizar: vi.fn(), remover: vi.fn() });

    expect("id" in criar.mock.calls[0][0]).toBe(false);
  });

  it("id temporário antigo é reconhecido como temporário", () => {
    expect(ehTemporario("tmp_1754000000000_ab12x")).toBe(true);
    expect(idRealDe("tmp_1754000000000_ab12x")).toBe(null);
    expect(idRealDe(idTemporario())).toMatch(/^[0-9a-f-]{36}$/);
  });
});
