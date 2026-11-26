import { selecao } from "@/dados/esquema";
import {
  FalhaDosBloqueios,
  desbloquear,
  fraseDoDesbloqueio,
  meusBloqueios,
  rotuloDoBloqueado,
  type FonteDosBloqueios,
} from "@/recursos/bloqueios/servico";

// ---------- quem você bloqueou (Passo 12j, ADR 0046) ----------
const ID = "0f1e2d3c-4b5a-4968-8778-695a4b3c2d1e";

const fonte = (listar: unknown, apagar: unknown = { data: [{ bloqueado: ID }], error: null }) => {
  const f = {
    listar: jest.fn(async () => listar),
    desbloquear: jest.fn(async () => apagar),
  };
  return f as typeof f & FonteDosBloqueios;
};

describe("a lista", () => {
  it("quem e desde quando, na ordem do servidor, e pela conta certa", async () => {
    const f = fonte({
      data: [
        { bloqueado: ID, created_at: "2026-09-30T12:00:00.000Z" },
        { bloqueado: "b2", created_at: "2026-08-01T12:00:00.000Z" },
      ],
      error: null,
    });
    expect(await meusBloqueios(f, "ana")).toEqual([
      { id: ID, desde: "2026-09-30T12:00:00.000Z" },
      { id: "b2", desde: "2026-08-01T12:00:00.000Z" },
    ]);
    expect(f.listar).toHaveBeenCalledWith("ana");
  });

  it("linha sem quem foi bloqueado não vira botão; sem data, fica sem data", async () => {
    const f = fonte({
      data: [
        { created_at: "x" },
        { bloqueado: 3 },
        null,
        { bloqueado: "b3" },
        // uma data que não é texto não vira data nenhuma (como número,
        // `new Date(12345)` seria 1970)
        { bloqueado: "b4", created_at: 12345 },
      ],
      error: null,
    });
    expect(await meusBloqueios(f, "ana")).toEqual([
      { id: "b3", desde: "" },
      { id: "b4", desde: "" },
    ]);
  });

  it("nada é lista vazia", async () => {
    expect(await meusBloqueios(fonte({ data: null, error: null }), "ana")).toEqual([]);
  });

  it("o erro vira frase da tela, e nunca o texto cru do banco", async () => {
    const erro = await meusBloqueios(
      fonte({ data: null, error: { message: 'relation "bloqueios" denied', code: "42501" } }),
      "ana"
    ).catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(FalhaDosBloqueios);
    expect((erro as Error).message).toBe("Não deu para ler quem você bloqueou. Tente de novo.");
    const semRede = await meusBloqueios(
      fonte({ data: null, error: { message: "TypeError: Network request failed" } }),
      "ana"
    ).catch((e: unknown) => e);
    expect((semRede as Error).message).toBe("Sem conexão: não deu para ler quem você bloqueou.");
  });

  it("as colunas pedidas são só quem e quando", () => {
    expect(selecao("bloqueios", "proprias")).toBe("bloqueado,created_at");
  });
});

describe("desbloquear", () => {
  it("a linha apagada confirma o desbloqueio", async () => {
    const f = fonte({ data: [], error: null });
    expect(await desbloquear(f, "ana", ID)).toBe("desbloqueada");
    expect(f.desbloquear).toHaveBeenCalledWith("ana", ID);
  });

  it("nenhuma linha apagada: já não estava bloqueada", async () => {
    expect(await desbloquear(fonte(null, { data: [], error: null }), "ana", ID)).toBe(
      "ja-nao-estava"
    );
    expect(await desbloquear(fonte(null, { data: null, error: null }), "ana", ID)).toBe(
      "ja-nao-estava"
    );
  });

  it("o erro sobe como frase", async () => {
    await expect(
      desbloquear(fonte(null, { data: null, error: { message: "Failed to fetch" } }), "ana", ID)
    ).rejects.toThrow("Sem conexão: não deu para desbloquear.");
    await expect(
      desbloquear(fonte(null, { data: null, error: { code: "42501" } }), "ana", ID)
    ).rejects.toThrow("Não deu para desbloquear. Tente de novo.");
  });

  it("as frases do fim", () => {
    expect(fraseDoDesbloqueio("desbloqueada")).toBe(
      "Desbloqueada. Vocês voltam a se ver; a amizade e o seguir não voltam."
    );
    expect(fraseDoDesbloqueio("ja-nao-estava")).toBe("Essa pessoa já não estava bloqueada.");
  });
});

describe("o que a linha mostra", () => {
  it("o começo do id e o dia do bloqueio, no relógio de quem lê", () => {
    const desde = new Date(2026, 8, 30, 23, 30).toISOString();
    expect(rotuloDoBloqueado({ id: ID, desde })).toEqual({
      nome: "Pessoa bloqueada",
      detalhe: "id 0f1e2d3c… · desde 30/09/2026",
    });
  });

  it("sem data, ou com data estragada, só o id", () => {
    expect(rotuloDoBloqueado({ id: ID, desde: "" }).detalhe).toBe("id 0f1e2d3c…");
    expect(rotuloDoBloqueado({ id: ID, desde: "ontem" }).detalhe).toBe("id 0f1e2d3c…");
  });
});
