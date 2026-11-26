import {
  privacidadeDaConta,
  privacidadeDaLinha,
  salvarPrivacidade,
} from "@/recursos/perfil/privacidade";
import {
  FalhaDoPerfil,
  SEM_PERFIL,
  type FonteDoPerfil,
  type Resposta,
} from "@/recursos/perfil/servico";

// ---------- a Privacidade e o servidor (Passo 12d, ADR 0040) ----------
const mockAviso = jest.fn();
jest.mock("@/seguranca/logger", () => ({
  registrar: { aviso: (...a: unknown[]) => mockAviso(...a), erro: jest.fn(), info: jest.fn() },
}));

const COLUNAS = "user_id,visibilidade,estante_visivel,mostrar_nivel";
const LINHA = {
  user_id: "ana",
  visibilidade: "publico",
  estante_visivel: "amigos",
  mostrar_nivel: true,
};

const ok = (data: unknown): Resposta => ({ data, error: null });

function fonte(campos: Partial<FonteDoPerfil> = {}) {
  const f = {
    ler: jest.fn(async () => ok(LINHA)),
    gravar: jest.fn(async (_u: string, c: object) => ok({ ...LINHA, ...c })),
    totais: jest.fn(),
    ...campos,
  };
  return f as typeof f & FonteDoPerfil;
}

beforeEach(() => jest.clearAllMocks());

describe("a linha vira os três controles", () => {
  it("o gravado, e o padrão da web só para o que veio torto", () => {
    expect(privacidadeDaLinha(LINHA)).toEqual({
      visibilidade: "publico",
      estante: "amigos",
      mostrarNivel: true,
    });
    expect(
      privacidadeDaLinha({ visibilidade: "PUBLICO", estante_visivel: null, mostrar_nivel: false })
    ).toEqual({ visibilidade: "amigos", estante: "amigos", mostrarNivel: false });
    expect(privacidadeDaLinha({})).toEqual({
      visibilidade: "amigos",
      estante: "amigos",
      mostrarNivel: true,
    });
    expect(privacidadeDaLinha(null)).toBeNull();
    expect(privacidadeDaLinha("linha")).toBeNull();
  });
});

describe("ler", () => {
  it("do servidor, só as três colunas", async () => {
    const f = fonte();
    expect(await privacidadeDaConta(f, "ana")).toEqual({
      origem: "servidor",
      privacidade: { visibilidade: "publico", estante: "amigos", mostrarNivel: true },
    });
    expect(f.ler).toHaveBeenCalledWith("ana", COLUNAS);
  });

  it("a conta sem linha é uma resposta", async () => {
    expect(await privacidadeDaConta(fonte({ ler: async () => ok(null) }), "ana")).toEqual({
      origem: "servidor",
      privacidade: null,
    });
  });

  it("sem servidor, nenhuma — e nada guardado no aparelho para mostrar no lugar", async () => {
    for (const ler of [
      async () => ({ data: null, error: { code: "PGRST000", message: "x" } }),
      async () => {
        throw new TypeError("Network request failed");
      },
    ]) {
      expect(await privacidadeDaConta(fonte({ ler }), "ana")).toEqual({ origem: "nenhuma" });
    }
    expect(mockAviso).toHaveBeenCalledWith("a privacidade não veio do servidor", expect.anything());
  });
});

describe("gravar", () => {
  it.each([
    [{ visibilidade: "privado" as const }, { visibilidade: "privado" }],
    [{ estante_visivel: "publico" as const }, { estante: "publico" }],
    [{ mostrar_nivel: false }, { mostrarNivel: false }],
  ])("%j: só a coluna tocada, e a resposta de volta", async (mudanca, esperado) => {
    const f = fonte();
    expect(await salvarPrivacidade(f, "ana", mudanca)).toEqual({
      visibilidade: "publico",
      estante: "amigos",
      mostrarNivel: true,
      ...esperado,
    });
    expect(f.gravar).toHaveBeenCalledWith("ana", mudanca, COLUNAS);
  });

  it("a conta sem linha não vira sucesso", async () => {
    const f = fonte({ gravar: jest.fn(async () => ok(null)) });
    await expect(salvarPrivacidade(f, "ana", { visibilidade: "privado" })).rejects.toMatchObject({
      codigo: SEM_PERFIL,
    });
  });

  it("a resposta que não traz o valor pedido não é sucesso", async () => {
    const velha = fonte({ gravar: jest.fn(async () => ok(LINHA)) });
    for (const mudanca of [
      { visibilidade: "privado" as const },
      { estante_visivel: "privado" as const },
      { mostrar_nivel: false },
    ]) {
      await expect(salvarPrivacidade(velha, "ana", mudanca)).rejects.toThrow(
        "o servidor não confirmou a mudança"
      );
    }
    // um valor torto não passa por confirmado só porque vira o padrão
    const torta = fonte({
      gravar: jest.fn(async () => ok({ ...LINHA, visibilidade: "AMIGOS" })),
    });
    await expect(salvarPrivacidade(torta, "ana", { visibilidade: "amigos" })).rejects.toThrow(
      "o servidor não confirmou a mudança"
    );
  });

  it("o erro do banco sobe com o código", async () => {
    const f = fonte({
      gravar: jest.fn(async () => ({
        data: null,
        error: { code: "23514", message: "check", details: "Failing row contains (bio)" } as never,
      })),
    });
    const e = (await salvarPrivacidade(f, "ana", { visibilidade: "privado" }).catch(
      (x: unknown) => x
    )) as FalhaDoPerfil;
    expect(e).toBeInstanceOf(FalhaDoPerfil);
    expect(e.codigo).toBe("23514");
    expect(JSON.stringify(e)).not.toContain("bio");
  });
});
