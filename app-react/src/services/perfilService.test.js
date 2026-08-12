import { describe, it, expect, beforeEach, vi } from "vitest";

let banco = null;
const gravar = vi.fn();
let adiarProximaGravacao = null; // { promise } | null — usado só no teste da corrida

vi.mock("../lib/supabase", () => ({
  sb: {
    from: () => ({
      select: () => ({
        eq: () => ({ maybeSingle: async () => ({ data: banco, error: null }) }),
      }),
      upsert: (linha) => ({
        select: () => ({
          maybeSingle: async () => {
            if (adiarProximaGravacao) {
              const espera = adiarProximaGravacao;
              adiarProximaGravacao = null;
              await espera.promise;
            }
            gravar({ ...linha });
            banco = { ...linha };
            return { data: banco, error: null };
          },
        }),
      }),
    }),
  },
}));

import { salvarPerfil } from "./perfilService";

beforeEach(() => {
  banco = null;
  gravar.mockClear();
  adiarProximaGravacao = null;
});

describe("salvarPerfil", () => {
  it("perfil sem linha ainda, grava só os campos novos com o user_id", async () => {
    await salvarPerfil("u1", { visibilidade: "publico" });
    expect(gravar).toHaveBeenCalledWith({ user_id: "u1", visibilidade: "publico" });
  });

  it("mescla com o que já existia, sem apagar o resto", async () => {
    banco = { user_id: "u1", username: "pietro", share_id: "abc" };
    await salvarPerfil("u1", { visibilidade: "publico" });
    expect(gravar).toHaveBeenCalledWith({
      user_id: "u1",
      username: "pietro",
      share_id: "abc",
      visibilidade: "publico",
    });
  });

  // ---------- a corrida que o ler-então-gravar tinha ----------
  // Duas gravações do MESMO usuário, uma logo atrás da outra — a
  // primeira demora para gravar (simula a rede), e a segunda não pode
  // ler o perfil ANTES de a primeira terminar, senão mescla com um
  // "atual" desatualizado e apaga o campo que a primeira acabou de
  // escrever. Isso é exatamente o que dois interruptores trocados
  // rápido em ConfiguracoesTab.jsx (tipo de evento + visibilidade)
  // fazem.
  it("a segunda gravação espera a primeira terminar — nenhum campo se perde", async () => {
    let liberar;
    adiarProximaGravacao = { promise: new Promise((r) => (liberar = r)) };

    const a = salvarPerfil("u1", { feed_tipos: ["iniciou"] });
    const b = salvarPerfil("u1", { visibilidade: "publico" });

    liberar();
    await Promise.all([a, b]);

    expect(banco).toEqual({
      user_id: "u1",
      feed_tipos: ["iniciou"],
      visibilidade: "publico",
    });
    expect(gravar).toHaveBeenCalledTimes(2);
  });

  it("gravações de usuários diferentes não esperam uma pela outra", async () => {
    await Promise.all([salvarPerfil("u1", { a: 1 }), salvarPerfil("u2", { b: 2 })]);
    expect(gravar).toHaveBeenCalledTimes(2);
  });

  it("uma gravação que falha não trava as gravações seguintes do mesmo usuário", async () => {
    gravar.mockImplementationOnce(() => {
      throw new Error("falhou");
    });

    await expect(salvarPerfil("u1", { a: 1 })).rejects.toThrow();
    await expect(salvarPerfil("u1", { b: 2 })).resolves.toBeTruthy();
  });
});
