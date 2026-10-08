import { beforeEach, expect, it, vi } from "vitest";
import { filaAdd, filaConta, filaEnviar, filaLer, filaGravar, idTemporario } from "./fila";
beforeEach(() => {
  localStorage.clear();
  filaConta("synthetic-user");
});
const fns = () => ({
  criar: vi.fn(),
  atualizar: vi.fn(async () => {}),
  remover: vi.fn(),
  atividade: vi.fn(async () => {}),
});
it.each(["recusa", "backoff", "quarentena"])(
  "atividade espera alteração anterior em %s, sem bloquear outra obra",
  async (modo) => {
    filaAdd({ t: "update", id: "work-a", fields: { status: "finalizado" } });
    filaAdd({ t: "atividade", obra_id: "work-a", tipo: "finalizou", dados: {} });
    filaAdd({ t: "atividade", obra_id: "work-b", tipo: "iniciou", dados: {} });
    const f = fns();
    if (modo === "recusa") f.atualizar.mockRejectedValueOnce({ code: "42501" });
    else
      filaGravar(
        filaLer().map((o) =>
          o.t === "update"
            ? {
                ...o,
                ...(modo === "backoff"
                  ? { proximaTentativa: Date.now() + 60000 }
                  : { quarentena: true }),
              }
            : o
        )
      );
    await filaEnviar(f);
    expect(f.atividade).toHaveBeenCalledTimes(1);
    expect(f.atividade.mock.calls[0][0].obra_id).toBe("work-b");
    expect(filaLer().some((o) => o.t === "atividade" && o.obra_id === "work-a")).toBe(true);
    filaGravar(filaLer().map((o) => ({ ...o, quarentena: false, proximaTentativa: 0 })));
    await filaEnviar(f);
    expect(f.atividade).toHaveBeenCalledTimes(2);
    expect(filaLer()).toEqual([]);
  }
);
it("recupera a anotação separada quando o insert já chegou sem resposta", async () => {
  const tmp = idTemporario();
  filaAdd({
    t: "insert",
    tmp,
    obra: { name: "Synthetic work", notes: "Synthetic note", notes_publica: false },
  });
  const f = fns();
  f.criar.mockRejectedValue({ code: "23505" });
  await filaEnviar(f);
  expect(f.atualizar).toHaveBeenCalledWith(tmp.slice(4), {
    notes: "Synthetic note",
    notes_publica: false,
  });
  expect(filaLer()).toEqual([]);
});
it("repete edições fundidas após insert sem sobrescrever outros campos remotos", async () => {
  const tmp = idTemporario();
  filaAdd({ t: "insert", tmp, obra: { name: "Old title", chapter: 0 } });
  filaAdd({ t: "update", id: tmp, fields: { chapter: 4 } });
  const remota = { name: "Remote edit", chapter: 0 };
  const f = fns();
  f.criar.mockRejectedValue({ code: "23505" });
  f.atualizar.mockImplementation(async (_id, campos) => Object.assign(remota, campos));
  await filaEnviar(f);
  expect(f.atualizar).toHaveBeenCalledWith(tmp.slice(4), { chapter: 4 });
  expect(remota).toEqual({ name: "Remote edit", chapter: 4 });
  expect(filaLer()).toEqual([]);
});
it("não descarta a criação nem publica se recuperar a anotação falhar", async () => {
  const tmp = idTemporario();
  filaAdd({ t: "insert", tmp, obra: { name: "Synthetic work", notes: "Synthetic note" } });
  filaAdd({ t: "atividade", obra_id: tmp, tipo: "adicionou", dados: {} });
  const f = fns();
  f.criar.mockRejectedValue({ code: "23505" });
  f.atualizar.mockRejectedValueOnce(new Error("network"));
  await filaEnviar(f);
  expect(filaLer()).toHaveLength(2);
  expect(f.atividade).not.toHaveBeenCalled();
  filaGravar(filaLer().map((o) => ({ ...o, proximaTentativa: 0 })));
  await filaEnviar(f);
  expect(filaLer()).toEqual([]);
  expect(f.atividade).toHaveBeenCalledTimes(1);
});
it("não inicia recuperação de anotação na sessão que substituiu a original", async () => {
  const tmp = idTemporario();
  filaAdd({ t: "insert", tmp, obra: { name: "Synthetic work", notes: "Synthetic note" } });
  const f = fns();
  f.criar.mockImplementation(async () => {
    filaConta("other-user");
    throw { code: "23505" };
  });
  await filaEnviar(f);
  expect(f.atualizar).not.toHaveBeenCalled();
  expect(filaLer("synthetic-user")).toHaveLength(1);
  expect(filaLer("other-user")).toEqual([]);
});
it("excluir criação nunca enviada só cancela a fila", async () => {
  const tmp = idTemporario();
  filaAdd({ t: "insert", tmp, obra: { name: "Synthetic work" } });
  filaAdd({ t: "delete", id: tmp });
  expect(filaLer()).toEqual([]);
});
it.each(["online", "fila"])(
  "excluir criação ambígua de %s remove pelo ID real sem recriar",
  async (origem) => {
    const tmp = idTemporario();
    filaAdd({ t: "insert", tmp, obra: { name: "Synthetic work" }, tentado: origem === "online" });
    const f = fns();
    const remotas = new Set([tmp.slice(4)]);
    if (origem === "fila") {
      f.criar.mockRejectedValue(new Error("network"));
      await filaEnviar(f);
      expect(filaLer()[0].tentado).toBe(true);
    }
    filaAdd({ t: "delete", id: tmp });
    expect(filaLer()).toEqual([expect.objectContaining({ t: "delete", id: tmp.slice(4) })]);
    f.criar.mockClear();
    f.remover.mockImplementation(async (id) => remotas.delete(id));
    await filaEnviar(f);
    expect(f.criar).not.toHaveBeenCalled();
    expect(remotas.size).toBe(0);
    expect(filaLer()).toEqual([]);
  }
);
it("excluir durante insert que falha não fica preso na quarentena", async () => {
  const tmp = idTemporario();
  filaAdd({ t: "insert", tmp, obra: { name: "Synthetic work" } });
  const f = fns();
  f.criar.mockImplementation(async () => {
    filaAdd({ t: "delete", id: tmp });
    throw { code: "42501" };
  });
  await filaEnviar(f);
  expect(filaLer()).toHaveLength(2);
  await filaEnviar(f);
  expect(f.criar).toHaveBeenCalledTimes(1);
  expect(f.remover).toHaveBeenCalledWith(tmp.slice(4));
  expect(filaLer()).toEqual([]);
});
it("cancelar criação não apaga nem reescreve operações de outro dono com mesmo tmp", async () => {
  const tmp = idTemporario();
  filaAdd({ t: "insert", tmp, obra: { name: "Synthetic work" }, tentado: true });
  // Representa o delete adicionado durante o envio, mais dados de outra
  // conta que a segunda guarda deve preservar sem executar.
  const [ins] = filaLer();
  const estrangeiras = [
    { t: "update", id: tmp, userId: "other", n: ins.n + 2, fields: {} },
    { t: "atividade", obra_id: tmp, userId: "other", n: ins.n + 3 },
    { t: "delete", id: tmp, userId: "other", n: ins.n + 4 },
  ];
  filaGravar([
    ins,
    { t: "delete", id: tmp, userId: "synthetic-user", n: ins.n + 1 },
    ...estrangeiras,
  ]);
  await filaEnviar(fns());
  expect(filaLer()).toEqual(estrangeiras);
});
