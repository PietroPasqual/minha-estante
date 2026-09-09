import { beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.hoisted(() => vi.fn(async () => ({ error: null })));
const from = vi.hoisted(() => vi.fn());
vi.mock("../lib/supabase", () => ({ sb: { rpc, from } }));

import { BloqueioIndisponivel, bloquear, desbloquear, meusBloqueios } from "./bloqueioService";

const ausente = { code: "PGRST202", message: "Could not find the function" };

beforeEach(() => {
  rpc.mockReset();
  rpc.mockResolvedValue({ error: null });
  from.mockReset();
});

describe("bloquear", () => {
  // O ponto do arquivo: não existe insert direto em `bloqueios`, porque
  // bloquear desfaz amizade e seguir na mesma transação. Se este teste
  // passar a ver um `from("bloqueios").insert`, a atomicidade se perdeu.
  it("passa pela função do banco, e não por insert direto", async () => {
    await bloquear("u2");
    expect(rpc).toHaveBeenCalledWith("bloquear", { p_alvo: "u2" });
    expect(from).not.toHaveBeenCalled();
  });

  it("função ausente é 'não instalado', não 'falhou'", async () => {
    rpc.mockResolvedValue({ error: ausente });
    await expect(bloquear("u2")).rejects.toBeInstanceOf(BloqueioIndisponivel);
  });

  // O `raise exception` do Postgres chega cru, com o texto do banco.
  // Pôr isso na tela vaza nome de tabela e fala como servidor.
  it("traduz o erro do banco em vez de mostrá-lo cru", async () => {
    rpc.mockResolvedValue({ error: { message: "nao da para bloquear a si mesmo" } });
    await expect(bloquear("eu")).rejects.toThrow("Não dá para bloquear você mesmo.");
  });

  it("e um erro que não reconhece não vira texto de banco na tela", async () => {
    rpc.mockResolvedValue({ error: { message: 'relation "public.bloqueios" does not exist' } });
    // Cai no ramo de "ainda não instalado" — que é o que essa mensagem
    // realmente significa — e nunca no texto cru.
    await expect(bloquear("u2")).rejects.toBeInstanceOf(BloqueioIndisponivel);
  });

  it("erro desconhecido vira frase genérica", async () => {
    rpc.mockResolvedValue({ error: { message: "deadlock detected on pg_toast_123" } });
    await expect(bloquear("u2")).rejects.toThrow("Não consegui completar. Tente de novo.");
  });
});

describe("desbloquear", () => {
  it("apaga a própria linha, sem filtrar por bloqueador", async () => {
    const eq = vi.fn(async () => ({ error: null }));
    const del = vi.fn(() => ({ eq }));
    from.mockReturnValue({ delete: del });

    await desbloquear("u2");
    expect(from).toHaveBeenCalledWith("bloqueios");
    // Um `eq` só, e é o do alvo. Filtrar por `bloqueador` aqui daria a
    // impressão de que é este filtro que protege — e ele viaja num
    // pedido que qualquer pessoa reescreve. Quem protege é a política.
    expect(eq).toHaveBeenCalledTimes(1);
    expect(eq).toHaveBeenCalledWith("bloqueado", "u2");
  });
});

describe("meusBloqueios", () => {
  const consulta = (resposta) => {
    const cadeia = { select: vi.fn(() => cadeia), order: vi.fn(async () => resposta) };
    from.mockReturnValue(cadeia);
    return cadeia;
  };

  it("devolve as linhas", async () => {
    consulta({ data: [{ bloqueado: "u2", created_at: "2026-09-09" }], error: null });
    expect(await meusBloqueios()).toEqual([{ bloqueado: "u2", created_at: "2026-09-09" }]);
  });

  // Uma tela de "Bloqueados" que explode num servidor sem o SQL rodado
  // é pior que uma tela vazia — e este é o único caminho para
  // desbloquear alguém.
  it("sem a tabela, devolve lista vazia em vez de explodir", async () => {
    consulta({ data: null, error: ausente });
    expect(await meusBloqueios()).toEqual([]);
  });
});
