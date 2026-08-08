import { describe, it, expect, vi, beforeEach } from "vitest";

const { rpc, insert, from } = vi.hoisted(() => {
  const insert = vi.fn(async () => ({ error: null }));
  return {
    insert,
    rpc: vi.fn(async () => ({
      data: [{ user_id: "u-amigo", display_name: "Amigo" }],
      error: null,
    })),
    from: vi.fn(() => ({ insert })),
  };
});
vi.mock("../lib/supabase", () => ({ sb: { rpc, from } }));

import { convidarPorNick } from "./socialService";

beforeEach(() => {
  rpc.mockClear();
  insert.mockClear();
  insert.mockResolvedValue({ error: null });
  rpc.mockResolvedValue({ data: [{ user_id: "u-amigo", display_name: "Amigo" }], error: null });
});

// ---------- O defeito que este arquivo existe para não deixar voltar ----------
// `amizades.de` é a ÚNICA coluna de dono do app sem `default auth.uid()`.
// Todas as outras têm (obras.user_id, mensagens.de, seguidores.seguidor,
// atividades.user_id), e por isso o insert delas pode omitir o campo.
//
// Omitindo aqui, o `de` ia nulo, e a política `with check (auth.uid() = de)`
// comparava com nulo — nem verdadeiro nem falso, logo RECUSA. O convite
// morria com "new row violates row-level security policy", que aponta
// para a política em vez de para o valor que faltava.
//
// Reproduzido num PostgreSQL local: `insert into amizades (para) values (…)`
// devolve exatamente aquela mensagem; com o `de` explícito, grava.
describe("convidar pelo @nick", () => {
  it("manda o `de`, e não confia num default que não existe", async () => {
    await convidarPorNick("fulano", "u-eu");
    expect(insert).toHaveBeenCalledWith({ de: "u-eu", para: "u-amigo" });
  });

  it("devolve quem foi achado, para a tela poder dizer o nome", async () => {
    expect(await convidarPorNick("fulano", "u-eu")).toMatchObject({ display_name: "Amigo" });
  });

  // Sem id não há convite possível, e mandar assim mesmo devolveria de
  // novo o erro de RLS — que não diz à pessoa o que fazer.
  it("sem o meu id, avisa em vez de bater na política", async () => {
    await expect(convidarPorNick("fulano", null)).rejects.toThrow(/login/i);
    expect(insert).not.toHaveBeenCalled();
  });

  // A tabela tem chave única em (de, para), então convidar a si mesmo
  // passaria pela política e só falharia no banco, com "duplicate".
  it("convidar a si mesmo é dito na cara", async () => {
    rpc.mockResolvedValue({ data: [{ user_id: "u-eu" }], error: null });
    await expect(convidarPorNick("eu", "u-eu")).rejects.toThrow(/é o seu/);
    expect(insert).not.toHaveBeenCalled();
  });

  it("@ que não existe não vira insert", async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    await expect(convidarPorNick("ninguem", "u-eu")).rejects.toThrow(/Ninguém encontrado/);
    expect(insert).not.toHaveBeenCalled();
  });

  it("convite repetido vira frase, não erro cru do banco", async () => {
    insert.mockResolvedValue({
      error: { message: "duplicate key value violates unique constraint" },
    });
    await expect(convidarPorNick("fulano", "u-eu")).rejects.toThrow(/já têm um convite/);
  });
});
