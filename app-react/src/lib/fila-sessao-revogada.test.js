import { beforeEach, describe, expect, it, vi } from "vitest";
import { filaAdd, filaConta, filaEnviar, filaLer, filaTamanho } from "./fila";

// ---------- a sessão derrubada de fora ----------
// "Sair de todos os outros aparelhos" (PainelSeguranca, item 22 do
// PENDENTE.md) revoga a renovação de sessão dos outros aparelhos no
// servidor. Do lado de cada um deles, isso chega como um `SIGNED_OUT`
// do Auth — o mesmo evento de um token vencido —, e o `setUser(null)`
// do authSlice troca a fila para "ninguém" (`filaConta(null)`).
//
// O que este arquivo guarda é a promessa que a confirmação faz à
// pessoa: o que estava enfileirado sem rede naquele aparelho NÃO some.
// Fica na gaveta da conta, e sai na primeira sincronização depois que
// ela entrar de novo ali.

const A = "conta-a";

const funcoes = () => ({
  criar: vi.fn(async (o) => ({ ...o, id: "real-" + (o.id || "x") })),
  atualizar: vi.fn(async () => {}),
  remover: vi.fn(async () => {}),
  leitura: vi.fn(async () => {}),
  atividade: vi.fn(async () => {}),
});

beforeEach(() => {
  localStorage.clear();
  filaConta(null);
});

describe("a fila sobrevive à sessão revogada de fora", () => {
  it("com a sessão derrubada, a fila fica guardada e não é enviada por ninguém", async () => {
    filaConta(A);
    filaAdd({ t: "update", id: "o1", fields: { chapter: 5 } });

    // o Auth avisou SIGNED_OUT: `setUser(null)` → `filaConta(null)`
    filaConta(null);
    expect(filaTamanho(), "sem conta, a fila de A não pode aparecer").toBe(0);

    const fns = funcoes();
    const r = await filaEnviar(fns);
    expect(fns.atualizar, "enviou sem sessão nenhuma").not.toHaveBeenCalled();
    expect(r.enviados).toBe(0);

    // e continua na gaveta de A
    expect(filaLer(A)).toHaveLength(1);
  });

  it("no login seguinte da mesma conta, a fila é enviada inteira", async () => {
    filaConta(A);
    filaAdd({ t: "update", id: "o1", fields: { chapter: 5 } });
    filaAdd({ t: "leitura", id: "o1", delta: 1 });
    filaConta(null);

    filaConta(A);
    expect(filaTamanho()).toBe(2);
    const fns = funcoes();
    const r = await filaEnviar(fns);
    expect(r.enviados).toBe(2);
    expect(fns.atualizar).toHaveBeenCalledTimes(1);
    expect(filaTamanho(), "sobrou operação depois do envio").toBe(0);
  });
});
