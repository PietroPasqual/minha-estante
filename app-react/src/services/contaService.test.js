import { describe, it, expect, beforeEach, vi } from "vitest";

const invoke = vi.hoisted(() => vi.fn());
vi.mock("../lib/supabase", () => ({ sb: { functions: { invoke: (...a) => invoke(...a) } } }));

import { EXCLUSAO_NAO_PUBLICADA, apagarConta } from "./contaService";

// ---------- o caminho que roda HOJE ----------
// A `apagar-conta` está escrita e não publicada: publicar exige a
// service-role key num secret. Então a resposta real desta função, neste
// momento, é a recusa — e ela precisa dizer O QUE falta, e não "algo deu
// errado".
//
// Os testes da tela (`apagar-conta.test.jsx`) dublam este serviço
// inteiro, então nada exercitava a detecção. Este arquivo cobre isso.

const erro = (extra) => ({ data: null, error: Object.assign(new Error("falhou"), extra) });

beforeEach(() => vi.clearAllMocks());

describe("a identidade não viaja no corpo", () => {
  // O `sub` do token é a única fonte, e quem garante isso é a função. Se
  // este serviço mandasse um `user_id`, sugeriria que ele importa.
  it("não manda id nenhum", async () => {
    invoke.mockResolvedValue({ data: { apagado: [], faltou: [] }, error: null });
    await apagarConta();
    expect(invoke).toHaveBeenCalledWith("apagar-conta", { body: {} });
  });

  it("e a função não aceita argumento", () => {
    expect(apagarConta.length).toBe(0);
  });
});

describe("função não publicada é estado esperado, não erro genérico", () => {
  it("404 vira a mensagem certa, com código próprio", async () => {
    invoke.mockResolvedValue(erro({ status: 404 }));
    await expect(apagarConta()).rejects.toMatchObject({ code: EXCLUSAO_NAO_PUBLICADA });
    await expect(apagarConta()).rejects.toThrow(/ainda não foi publicada/i);
  });

  // O cliente do Supabase às vezes põe o status dentro de `context`, e
  // não na raiz — depende de o gateway devolver algo legível.
  it("o 404 escondido no `context` também é reconhecido", async () => {
    invoke.mockResolvedValue(erro({ context: { status: 404 } }));
    await expect(apagarConta()).rejects.toMatchObject({ code: EXCLUSAO_NAO_PUBLICADA });
  });

  it("`FunctionsFetchError` conta como não publicada", async () => {
    invoke.mockResolvedValue(erro({ name: "FunctionsFetchError" }));
    await expect(apagarConta()).rejects.toMatchObject({ code: EXCLUSAO_NAO_PUBLICADA });
  });

  // ---------- e o que NÃO pode ser confundido com isso ----------
  // Dizer "ainda não foi publicada" quando a função existe e recusou o
  // token mandaria a pessoa esperar por algo que já está no ar.
  it("401 NÃO vira `não publicada`", async () => {
    invoke.mockResolvedValue(erro({ status: 401 }));
    await expect(apagarConta()).rejects.not.toMatchObject({ code: EXCLUSAO_NAO_PUBLICADA });
  });

  it("500 também não", async () => {
    invoke.mockResolvedValue(erro({ status: 500 }));
    const e = await apagarConta().catch((x) => x);
    expect(e.code).toBeUndefined();
    expect(e.message).toBe("falhou");
  });
});

describe("o que volta quando dá certo", () => {
  it("devolve o que a função disse", async () => {
    invoke.mockResolvedValue({
      data: { apagado: ["capas_anuladas", "auth"], faltou: ["storage"] },
      error: null,
    });
    await expect(apagarConta()).resolves.toEqual({
      apagado: ["capas_anuladas", "auth"],
      faltou: ["storage"],
    });
  });

  // A tela decide o que dizer olhando `faltou.length`. Se um `undefined`
  // chegasse ali, o `.length` estouraria em cima de alguém que acabou de
  // apagar a conta — e a tela não saberia se apagou ou não.
  it("resposta torta não derruba a tela: as duas listas sempre existem", async () => {
    invoke.mockResolvedValue({ data: {}, error: null });
    await expect(apagarConta()).resolves.toEqual({ apagado: [], faltou: [] });

    invoke.mockResolvedValue({ data: null, error: null });
    await expect(apagarConta()).resolves.toEqual({ apagado: [], faltou: [] });

    invoke.mockResolvedValue({ data: { apagado: "tudo", faltou: 3 }, error: null });
    await expect(apagarConta()).resolves.toEqual({ apagado: [], faltou: [] });
  });
});
