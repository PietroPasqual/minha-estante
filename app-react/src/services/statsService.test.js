import { describe, it, expect, vi, beforeEach } from "vitest";

// O construtor de consulta do Supabase é um "thenable": tem .then, mas
// NÃO tem .catch nem .finally. Este dublê imita isso de propósito —
// com um mock que devolve Promise de verdade, o bug abaixo passava
// despercebido.
let inserido = null;
vi.mock("../lib/supabase", () => ({
  sb: {
    from: () => ({
      insert: (linha) => {
        inserido = linha;
        // só .then, como o construtor real — sem .catch e sem .finally
        return { then: (ok) => Promise.resolve({ error: null }).then(ok) };
      },
    }),
  },
}));

import { registrarLeituraNoBanco } from "./statsService";

describe("registrar leitura devolve uma Promise de verdade", () => {
  beforeEach(() => {
    inserido = null;
  });

  // Devolver o construtor cru fazia o .catch() de quem chama estourar
  // TypeError. Como isso acontecia ANTES do await que grava o capítulo,
  // marcar um capítulo não chegava ao banco: nem o histórico, nem a obra.
  it("dá para encadear .catch() no resultado", async () => {
    const r = registrarLeituraNoBanco("obra1", 2);
    expect(typeof r.catch).toBe("function");
    await expect(r.catch(() => "tratado")).resolves.not.toThrow;
  });

  it("realmente insere a leitura", async () => {
    await registrarLeituraNoBanco("obra1", 3);
    expect(inserido).toEqual({ obra_id: "obra1", delta: 3 });
  });
});
