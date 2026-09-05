import { beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.hoisted(() => vi.fn());
const from = vi.hoisted(() => vi.fn());
vi.mock("../lib/supabase", () => ({ sb: { rpc, from } }));

import { criarGrupo } from "./socialService";

// ---------- criar grupo eram três idas, e a terceira era compensação ----------
// insert em `grupos`, insert em `grupo_membros`, e — se o segundo
// falhasse — delete do grupo recém-criado. A compensação também pode
// falhar: rede caindo entre as duas chamadas, ou a aba fechando. Aí
// sobra um grupo sem membro nenhum, invisível até para o dono, porque o
// `listarGrupos` parte de `grupo_membros`.

const GRUPO = { id: "g1", nome: "Leitura", emoji: "📚", dono: "u1" };

// O caminho antigo, para os testes que precisam dele.
const caminhoAntigo = ({ membrosFalham = false, deleteFalha = false } = {}) => {
  const apagados = [];
  from.mockImplementation((tabela) => {
    if (tabela === "grupos") {
      return {
        insert: () => ({ select: () => ({ single: async () => ({ data: GRUPO, error: null }) }) }),
        delete: () => ({
          eq: async (_c, id) => {
            apagados.push(id);
            return { error: deleteFalha ? { message: "rede caiu" } : null };
          },
        }),
      };
    }
    return {
      insert: async () => ({ error: membrosFalham ? { code: "42501" } : null }),
    };
  });
  return apagados;
};

beforeEach(() => {
  rpc.mockReset();
  from.mockReset();
});

describe("quando o banco tem a função", () => {
  it("cria em UMA chamada, sem passo de compensação", async () => {
    rpc.mockResolvedValue({ data: GRUPO, error: null });
    const g = await criarGrupo("Leitura", "📚", "u1", ["amigo1"]);
    expect(g).toEqual(GRUPO);
    expect(rpc).toHaveBeenCalledWith("criar_grupo", {
      p_nome: "Leitura",
      p_emoji: "📚",
      p_convidados: ["amigo1"],
    });
    expect(
      from,
      "voltou ao caminho de três idas mesmo com a função disponível"
    ).not.toHaveBeenCalled();
  });

  // Recusar UM convidado derruba tudo — é o que "nada deve ficar salvo"
  // significa, e é o servidor que garante isso agora.
  it("convidado recusado sobe como erro, sem tentar o caminho antigo", async () => {
    rpc.mockResolvedValue({
      data: null,
      error: { code: "42501", message: "só amigos aceitos podem entrar no grupo" },
    });
    await expect(criarGrupo("X", "🚫", "u1", ["nao-amigo"])).rejects.toMatchObject({
      code: "42501",
    });
    expect(
      from,
      "tentar de novo pelo caminho antigo daria o mesmo erro DEPOIS de criar o grupo"
    ).not.toHaveBeenCalled();
  });
});

describe("quando o banco ainda não tem a função", () => {
  it.each([
    { code: "42883", message: "function public.criar_grupo does not exist" },
    { code: "PGRST202", message: "Could not find the function" },
  ])("cai para o caminho antigo com %o", async (erro) => {
    rpc.mockResolvedValue({ data: null, error: erro });
    caminhoAntigo();
    const g = await criarGrupo("Leitura", "📚", "u1", ["amigo1"]);
    expect(g).toEqual(GRUPO);
    expect(from).toHaveBeenCalledWith("grupos");
    expect(from).toHaveBeenCalledWith("grupo_membros");
  });

  // O comportamento antigo continua valendo enquanto ele existir: se os
  // membros forem recusados, o grupo criado é apagado.
  it("e o caminho antigo continua compensando como antes", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "42883" } });
    caminhoAntigo({ membrosFalham: true });
    await expect(criarGrupo("X", "🚫", "u1", ["nao-amigo"])).rejects.toMatchObject({
      code: "42501",
    });
    expect(from).toHaveBeenCalledWith("grupos");
  });
});
