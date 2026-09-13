import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { filaAdd, filaConta, filaEnviar, filaLer } from "./fila";

const adiada = () => {
  let resolver;
  const promessa = new Promise((r) => (resolver = r));
  return { promessa, resolver };
};

beforeEach(() => {
  localStorage.clear();
  filaConta("A");
});
afterEach(() => {
  delete navigator.locks;
  filaConta(null);
});

it("não envia pela conta nova quando a sessão muda esperando o Web Lock", async () => {
  const espera = adiada();
  navigator.locks = {
    request: async (_nome, tarefa) => {
      await espera.promessa;
      return tarefa();
    },
  };
  filaAdd({ t: "update", id: "obra-A", fields: { chapter: 2 } });
  const atualizar = vi.fn(async () => {});
  const envio = filaEnviar({ atualizar });
  filaConta("B");
  filaAdd({ t: "update", id: "obra-B", fields: { chapter: 9 } });
  espera.resolver();
  await envio;
  expect(atualizar).not.toHaveBeenCalled();
  expect(filaLer()).toHaveLength(1);
  filaConta("A");
  expect(filaLer()).toHaveLength(1);
});

it("interrompe o lote e confirma o envio só na fila de origem", async () => {
  const espera = adiada();
  filaAdd({ t: "update", id: "primeira-A", fields: { chapter: 2 } });
  filaAdd({ t: "update", id: "segunda-A", fields: { chapter: 3 } });
  const numero = filaLer()[0].n;
  const atualizar = vi
    .fn()
    .mockImplementationOnce(() => espera.promessa)
    .mockResolvedValue(undefined);
  const envio = filaEnviar({ atualizar });
  filaConta("B");
  const deB = [{ t: "update", id: "obra-B", fields: { chapter: 9 }, userId: "B", n: numero }];
  localStorage.setItem("sync:fila:B", JSON.stringify(deB));
  espera.resolver();
  await envio;
  expect(atualizar).toHaveBeenCalledTimes(1);
  expect(filaLer()).toEqual(deB);
  filaConta("A");
  expect(filaLer().map((o) => o.id)).toEqual(["segunda-A"]);
});

it("uma saída seguida de novo login na mesma conta cancela o lote anterior", async () => {
  const espera = adiada();
  filaAdd({ t: "update", id: "primeira", fields: {} });
  filaAdd({ t: "update", id: "segunda", fields: {} });
  const atualizar = vi
    .fn()
    .mockImplementationOnce(() => espera.promessa)
    .mockResolvedValue(undefined);
  const envio = filaEnviar({ atualizar });
  filaConta(null);
  filaConta("A");
  espera.resolver();
  await envio;
  expect(atualizar).toHaveBeenCalledTimes(1);
  expect(filaLer().map((o) => o.id)).toEqual(["segunda"]);
});
