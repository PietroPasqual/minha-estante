import { alvoLembrado, esquecerRecargas } from "@/nucleo/resumo";
import { cabeConvite, chaveDoConvite } from "@/recursos/assistindo/convite";
import { gravarAlvo, type ClienteDaMeta } from "@/recursos/leituras/meta";

jest.mock("@/dados/supabase", () => ({ obterCliente: () => ({}) }));
jest.mock("@/dados/local", () => ({ local: {} }));

// ---------- a meta escolhida no primeiro uso ----------
// Muda só o alvo de quem já tem linha; cria zerada para quem não tem. Um
// `upsert` com a semana de hoje carregaria o `lidos` da semana passada.
type Chamada = { metodo: string; args: unknown[] };

function clienteFalso({
  mudou = [true],
  erroAoMudar = null,
  erroAoCriar = null,
}: {
  mudou?: boolean[];
  erroAoMudar?: { code?: string; message?: string } | null;
  erroAoCriar?: { code?: string; message?: string } | null;
} = {}): ClienteDaMeta & { chamadas: Chamada[] } {
  const chamadas: Chamada[] = [];
  let vez = 0;
  return {
    chamadas,
    mudarAlvo: async (...args) => {
      chamadas.push({ metodo: "mudarAlvo", args });
      return { mudou: mudou[vez++] ?? false, error: erroAoMudar };
    },
    criar: async (...args) => {
      chamadas.push({ metodo: "criar", args });
      return { error: erroAoCriar };
    },
  };
}

// Terça, 15/09/2026, meio-dia local: a semana é a da segunda, 14.
const TERCA = new Date(2026, 8, 15, 12);

beforeEach(() => esquecerRecargas());

describe("gravar o alvo", () => {
  it("quem já tem linha: muda só o alvo, e o recibo passa a lembrar dele", async () => {
    const c = clienteFalso();
    await gravarAlvo(c, "ana", 10, TERCA);
    expect(c.chamadas).toEqual([{ metodo: "mudarAlvo", args: ["ana", 10] }]);
    expect(alvoLembrado("ana")).toBe(10);
  });

  it("quem não tem linha: nasce com a semana de agora e zerada", async () => {
    const c = clienteFalso({ mudou: [false] });
    await gravarAlvo(c, "ana", 5, TERCA);
    expect(c.chamadas[1]).toEqual({
      metodo: "criar",
      args: [{ user_id: "ana", alvo: 5, semana: "2026-09-14", lidos: 0 }],
    });
  });

  it("a linha que nasceu no meio (o site aberto junto) só tem o alvo mudado", async () => {
    const c = clienteFalso({ mudou: [false, true], erroAoCriar: { code: "23505" } });
    await gravarAlvo(c, "ana", 20, TERCA);
    expect(c.chamadas.map((x) => x.metodo)).toEqual(["mudarAlvo", "criar", "mudarAlvo"]);
    expect(alvoLembrado("ana")).toBe(20);
  });

  it("a recusa do servidor sobe, e o alvo não é lembrado", async () => {
    await expect(
      gravarAlvo(clienteFalso({ erroAoMudar: { message: "rls" } }), "ana", 10)
    ).rejects.toThrow("rls");
    await expect(
      gravarAlvo(clienteFalso({ mudou: [false], erroAoCriar: { message: "fora" } }), "ana", 10)
    ).rejects.toThrow("fora");
    expect(alvoLembrado("ana")).toBeNull();
  });

  it("fora do limite do banco, nem vai à rede", async () => {
    for (const ruim of [0, -1, 1.5, 10_000]) {
      const c = clienteFalso();
      await expect(gravarAlvo(c, "ana", ruim)).rejects.toThrow("alvo fora do limite");
      expect(c.chamadas).toEqual([]);
    }
  });
});

describe("o convite do Visto Automático", () => {
  const base = {
    disponivel: true,
    acesso: false,
    dispensado: false,
    obras: [{ tipo: "manga" as const }, { tipo: "anime" as const }],
  };

  it("cabe com o módulo, sem acesso, sem dispensa e com algo para assistir", () => {
    expect(cabeConvite(base)).toBe(true);
    for (const tipo of ["serie", "dorama", "filme"] as const) {
      expect(cabeConvite({ ...base, obras: [{ tipo }] })).toBe(true);
    }
  });

  it("não cabe em nenhum outro caso", () => {
    expect(cabeConvite({ ...base, disponivel: false })).toBe(false);
    expect(cabeConvite({ ...base, acesso: true })).toBe(false);
    expect(cabeConvite({ ...base, dispensado: true })).toBe(false);
    // a marca ainda não lida: o convite não pisca para quem já dispensou
    expect(cabeConvite({ ...base, dispensado: null })).toBe(false);
    expect(cabeConvite({ ...base, obras: null })).toBe(false);
    expect(cabeConvite({ ...base, obras: [{ tipo: "manga" }, { tipo: "livro" }] })).toBe(false);
  });

  it("a marca é por conta", () => {
    expect(chaveDoConvite("ana")).not.toBe(chaveDoConvite("bia"));
  });
});
