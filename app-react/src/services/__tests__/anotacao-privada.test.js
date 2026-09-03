import { beforeEach, describe, expect, it, vi } from "vitest";

const from = vi.hoisted(() => vi.fn());
vi.mock("../../lib/supabase", () => ({ sb: { from } }));

import { NotaNaoSalva, atualizarObra, criarObra } from "../estanteService";

// ---------- a anotação falhava em silêncio ----------
// `salvarNota` descartava o `{ error }` do `delete` e do `upsert`. A obra
// gravava, a anotação não, e a tela dizia "Obra atualizada" — o texto que
// a pessoa escreveu sumia sem deixar rastro e sem ninguém saber.
//
// Elas não são uma transação: são duas tabelas e duas requisições. Quando
// a primeira passa e a segunda falha, "salvou" esconde a perda e "não
// salvou" é mentira sobre a obra, que está gravada. Por isso o erro
// carrega a obra.

const obraOk = (linha) => ({
  insert: () => ({ select: () => ({ single: async () => ({ data: linha, error: null }) }) }),
  update: () => ({
    eq: () => ({ select: () => ({ single: async () => ({ data: linha, error: null }) }) }),
  }),
});

const notasCom = (erro) => ({
  delete: () => ({ eq: async () => ({ error: erro }) }),
  upsert: async () => ({ error: erro }),
  select: () => ({ eq: async () => ({ data: [], error: null }) }),
});

const montar = (linha, erroDaNota) => {
  from.mockImplementation((tabela) =>
    tabela === "obras" ? obraOk(linha) : notasCom(erroDaNota)
  );
};

beforeEach(() => from.mockReset());

describe("gravar a anotação", () => {
  it("a obra salva e a anotação também: nada de erro", async () => {
    montar({ id: "o1", user_id: "u1", name: "X" }, null);
    const r = await atualizarObra("o1", { name: "X", notes: "minha anotação" });
    expect(r.notes).toBe("minha anotação");
  });

  it("a anotação falhando NÃO é reportada como sucesso", async () => {
    montar({ id: "o1", user_id: "u1", name: "X" }, { code: "42501", message: "denied" });
    await expect(atualizarObra("o1", { name: "X", notes: "texto" })).rejects.toBeInstanceOf(
      NotaNaoSalva
    );
  });

  // O que separa este erro de "não foi possível salvar": a obra ESTÁ no
  // banco. Quem chamou precisa disso para não reverter a tela nem
  // enfileirar a obra de novo.
  it("o erro carrega a obra que foi gravada", async () => {
    montar({ id: "o1", user_id: "u1", name: "X" }, { message: "boom" });
    const erro = await atualizarObra("o1", { name: "X", notes: "t" }).catch((e) => e);
    expect(erro.obra.id).toBe("o1");
    expect(erro.causa.message).toBe("boom");
  });

  // Apagar a anotação é `delete`, e ele falhava calado do mesmo jeito.
  it("apagar a anotação também responde quando falha", async () => {
    montar({ id: "o1", user_id: "u1", name: "X" }, { message: "boom" });
    await expect(atualizarObra("o1", { name: "X", notes: "" })).rejects.toBeInstanceOf(
      NotaNaoSalva
    );
  });

  it("obra sem o campo `notes` não toca na tabela de anotações", async () => {
    montar({ id: "o1", user_id: "u1", chapter: 5 }, { message: "boom" });
    await expect(atualizarObra("o1", { chapter: 5 })).resolves.toBeTruthy();
    expect(from).not.toHaveBeenCalledWith("obras_notas");
  });

  it("na criação vale a mesma regra", async () => {
    montar({ id: "novo", user_id: "u1", name: "X" }, { message: "boom" });
    const erro = await criarObra({ name: "X", notes: "t" }).catch((e) => e);
    expect(erro).toBeInstanceOf(NotaNaoSalva);
    expect(erro.obra.id, "a obra criada não veio junto do erro").toBe("novo");
  });
});
