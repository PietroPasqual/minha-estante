import { describe, it, expect, beforeEach, vi } from "vitest";

let banco = null;
const gravar = vi.fn();
let adiarProximaGravacao = null; // { promise } | null — usado só no teste da corrida
let sinalLeitura = null; // função chamada assim que uma leitura (buscarPerfil) roda

vi.mock("../lib/supabase", () => ({
  sb: {
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => {
            if (sinalLeitura) {
              sinalLeitura();
              sinalLeitura = null;
            }
            return { data: banco, error: null };
          },
        }),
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
      // salvarTitulo grava só a coluna, direto — sem passar por `upsert`.
      update: (campos) => ({
        eq: () => ({
          select: () => ({
            maybeSingle: async () => {
              gravar({ ...campos });
              banco = { ...(banco || {}), ...campos };
              return { data: banco, error: null };
            },
          }),
        }),
      }),
    }),
  },
}));

import { salvarPerfil, salvarTitulo } from "./perfilService";

beforeEach(() => {
  banco = null;
  gravar.mockClear();
  adiarProximaGravacao = null;
  sinalLeitura = null;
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

// ---------- salvarTitulo precisa da MESMA fila ----------
// Grava só a coluna `titulo`, direto — mas se isso não passar pela fila,
// um salvarPerfil que já tinha lido o perfil ANTES do título mudar
// termina de gravar DEPOIS, e o upsert dele (com o `atual` desatualizado)
// apaga o título recém-escrito. Ver o comentário em perfilService.js.
describe("salvarTitulo", () => {
  it("não é sobrescrito por um salvarPerfil cuja leitura já tinha acontecido antes dele gravar", async () => {
    let liberarGravacao;
    adiarProximaGravacao = { promise: new Promise((r) => (liberarGravacao = r)) };

    const leituraFeita = new Promise((r) => (sinalLeitura = r));
    const a = salvarPerfil("u1", { visibilidade: "publico" });
    await leituraFeita; // `a` já leu o perfil (sem título) e está preso na gravação

    const b = salvarTitulo("u1", "Lendário");

    liberarGravacao();
    await Promise.all([a, b]);

    expect(banco).toEqual({
      user_id: "u1",
      visibilidade: "publico",
      titulo: "Lendário",
    });
  });

  it("duas trocas de título do mesmo usuário não se atropelam", async () => {
    await Promise.all([salvarTitulo("u1", "Primeira página"), salvarTitulo("u1", "Lendário")]);
    expect(gravar).toHaveBeenCalledTimes(2);
  });
});
