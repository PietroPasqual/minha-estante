import type { Local } from "@/dados/local";
import {
  ALVO_DO_BANCO,
  buscarContagens,
  backupMarcado,
  chaveDaCoruja,
  chaveDoBackup,
  chaveDasContagens,
  contagensDaConta,
  corujaMarcada,
  lerContagens,
  marcarBackup,
  marcarCoruja,
  type FonteDasContagens,
} from "@/recursos/conquistas/contagens";

// ---------- o que as conquistas precisam do servidor (ADR 0038) ----------
const mockAviso = jest.fn();
jest.mock("@/seguranca/logger", () => ({
  registrar: { aviso: (...a: unknown[]) => mockAviso(...a), erro: jest.fn(), info: jest.fn() },
}));

function armazem(falhar: { ler?: boolean; gravar?: boolean } = {}) {
  const dados = new Map<string, string>();
  const a: Local & { dados: Map<string, string> } = {
    dados,
    ler: async (k) => {
      if (falhar.ler) throw new Error("disco");
      return dados.get(k) ?? null;
    },
    gravar: async (k, v) => {
      if (falhar.gravar) throw new Error("cheio");
      dados.set(k, v);
    },
    apagar: async (k) => void dados.delete(k),
  };
  return a;
}

const fonte = (campos: Partial<FonteDasContagens> = {}): FonteDasContagens => ({
  amigos: async () => ({ count: 2, error: null }),
  grupos: async () => ({ count: 1, error: null }),
  importadas: async () => ({ count: 3, error: null }),
  alvo: async () => 50,
  ...campos,
});

const AGORA = () => Date.parse("2026-10-02T12:00:00Z");

beforeEach(() => jest.clearAllMocks());

describe("buscar", () => {
  it("as quatro contagens, e a resposta fica guardada por conta", async () => {
    const a = armazem();
    expect(await buscarContagens(fonte(), "ana", a, AGORA)).toEqual({
      amigos: 2,
      grupos: 1,
      importadas: 3,
      alvo: 50,
      em: "2026-10-02T12:00:00.000Z",
    });
    expect(lerContagens(a.dados.get(chaveDasContagens("ana")) ?? null)).toEqual({
      amigos: 2,
      grupos: 1,
      importadas: 3,
      alvo: 50,
      em: "2026-10-02T12:00:00.000Z",
    });
    expect(chaveDasContagens("ana")).not.toBe(chaveDasContagens("bruno"));
  });

  it("sem linha em `metas`, o alvo é o padrão do banco", async () => {
    const r = await buscarContagens(fonte({ alvo: async () => null }), "ana", armazem(), AGORA);
    expect(r.alvo).toBe(ALVO_DO_BANCO);
    expect(ALVO_DO_BANCO).toBe(30);
  });

  it("uma contagem que falha ou não vem derruba a busca — número inventado não", async () => {
    await expect(
      buscarContagens(
        fonte({ amigos: async () => ({ count: null, error: { message: "rls" } }) }),
        "ana",
        armazem(),
        AGORA
      )
    ).rejects.toThrow("amigos falhou: rls");
    await expect(
      buscarContagens(
        fonte({ grupos: async () => ({ count: null, error: null }) }),
        "ana",
        armazem(),
        AGORA
      )
    ).rejects.toThrow("grupos não veio");
    await expect(
      buscarContagens(
        fonte({ importadas: async () => ({ count: -1, error: null }) }),
        "ana",
        armazem(),
        AGORA
      )
    ).rejects.toThrow("obras importadas não veio");
  });

  it("guardar que falha não estraga a resposta, e fica no log", async () => {
    const r = await buscarContagens(fonte(), "ana", armazem({ gravar: true }), AGORA);
    expect(r.amigos).toBe(2);
    expect(mockAviso).toHaveBeenCalledWith(
      "não deu para guardar as contagens das conquistas",
      expect.anything()
    );
  });
});

describe("o guardado é dado, e não promessa", () => {
  it("torto, incompleto ou negativo é nada", () => {
    expect(lerContagens(null)).toBeNull();
    expect(lerContagens("não é json")).toBeNull();
    expect(
      lerContagens(JSON.stringify({ amigos: 1, grupos: 1, importadas: 1, alvo: 30 }))
    ).toBeNull();
    expect(
      lerContagens(JSON.stringify({ amigos: -1, grupos: 1, importadas: 1, alvo: 30, em: "x" }))
    ).toBeNull();
    expect(
      lerContagens(JSON.stringify({ amigos: 1.5, grupos: 1, importadas: 1, alvo: 30, em: "x" }))
    ).toBeNull();
    for (const campo of ["amigos", "grupos", "importadas", "alvo"]) {
      const c = { amigos: 1, grupos: 1, importadas: 1, alvo: 30, em: "x", [campo]: "2" };
      expect(lerContagens(JSON.stringify(c))).toBeNull();
    }
  });
});

describe("da conta: o servidor, senão o guardado, senão nada", () => {
  it("ao vivo quando o servidor responde", async () => {
    const r = await contagensDaConta(fonte(), "ana", armazem());
    expect(r.aoVivo).toBe(true);
    expect(r.contagens?.importadas).toBe(3);
  });

  it("sem rede, o que ficou da última vez", async () => {
    const a = armazem();
    await buscarContagens(fonte(), "ana", a, AGORA);
    const semRede = fonte({
      amigos: async () => Promise.reject(new Error("Network request failed")),
    });
    const r = await contagensDaConta(semRede, "ana", a);
    expect(r).toEqual({
      contagens: { amigos: 2, grupos: 1, importadas: 3, alvo: 50, em: "2026-10-02T12:00:00.000Z" },
      aoVivo: false,
    });
    expect(mockAviso).toHaveBeenCalledWith(
      "as contagens das conquistas não vieram do servidor",
      expect.anything()
    );
  });

  it("sem rede e sem nada guardado: null, e não zeros", async () => {
    const semRede = fonte({ grupos: async () => Promise.reject(new Error("offline")) });
    expect(await contagensDaConta(semRede, "ana", armazem())).toEqual({
      contagens: null,
      aoVivo: false,
    });
  });

  it("nem o guardado se lê: null, no log", async () => {
    const semRede = fonte({ grupos: async () => Promise.reject(new Error("offline")) });
    expect(await contagensDaConta(semRede, "ana", armazem({ ler: true }))).toEqual({
      contagens: null,
      aoVivo: false,
    });
    expect(mockAviso).toHaveBeenCalledWith(
      "nem as contagens guardadas das conquistas",
      expect.anything()
    );
  });
});

describe("a marca da Coruja", () => {
  it("marcada fica marcada, por conta", async () => {
    const a = armazem();
    expect(await corujaMarcada("ana", a)).toBe(false);
    await marcarCoruja("ana", a);
    expect(await corujaMarcada("ana", a)).toBe(true);
    expect(await corujaMarcada("bruno", a)).toBe(false);
    expect(chaveDaCoruja("ana")).toBe("conquistas:coruja:ana");
  });

  it('só a marca "1" vale: outra coisa guardada não abre a Coruja', async () => {
    const a = armazem();
    a.dados.set(chaveDaCoruja("ana"), "0");
    expect(await corujaMarcada("ana", a)).toBe(false);
  });

  it("ler ou gravar que falha fica no log e não derruba nada", async () => {
    expect(await corujaMarcada("ana", armazem({ ler: true }))).toBe(false);
    await marcarCoruja("ana", armazem({ gravar: true }));
    expect(mockAviso).toHaveBeenCalledWith("não deu para ler a marca da coruja", expect.anything());
    expect(mockAviso).toHaveBeenCalledWith(
      "não deu para guardar a marca da coruja",
      expect.anything()
    );
  });
});

// ---------- a ligação com o cliente de verdade ----------
const mockChamadas: unknown[][] = [];
jest.mock("@/dados/supabase", () => {
  const consulta: Record<string, unknown> = {};
  for (const m of ["select", "eq", "or", "not", "order", "limit", "maybeSingle"]) {
    consulta[m] = (...a: unknown[]) => {
      mockChamadas.push([m, ...a]);
      return consulta;
    };
  }
  consulta.then = (ok: (v: unknown) => void) => ok({ count: 4, error: null, data: { alvo: 40 } });
  return {
    obterCliente: () => ({ from: (t: string) => (mockChamadas.push(["from", t]), consulta) }),
  };
});

describe("a fonte de verdade", () => {
  beforeEach(() => void (mockChamadas.length = 0));
  const { fonteDasContagens } = jest.requireActual<typeof import("@/recursos/conquistas/contexto")>(
    "@/recursos/conquistas/contexto"
  );

  it("amigos: só as aceitas, de qualquer lado, e só o número", async () => {
    expect(await fonteDasContagens().amigos("ana")).toEqual(expect.objectContaining({ count: 4 }));
    expect(mockChamadas).toEqual([
      ["from", "amizades"],
      ["select", "id", { count: "exact", head: true }],
      ["eq", "status", "aceita"],
      ["or", "de.eq.ana,para.eq.ana"],
    ]);
  });

  it("grupos: as filiações da conta", async () => {
    await fonteDasContagens().grupos("ana");
    expect(mockChamadas).toEqual([
      ["from", "grupo_membros"],
      ["select", "grupo_id", { count: "exact", head: true }],
      ["eq", "user_id", "ana"],
    ]);
  });

  it("importadas: com origem num amigo, e sem as arquivadas (tag nula conta)", async () => {
    await fonteDasContagens().importadas("ana");
    expect(mockChamadas).toEqual([
      ["from", "obras"],
      ["select", "id", { count: "exact", head: true }],
      ["eq", "user_id", "ana"],
      ["not", "compartilhada_de", "is", null],
      ["or", "tags.is.null,tags.not.cs.{_arquivada}"],
    ]);
  });
});

// ---------- a Precavido (Passo 12f, ADR 0042) ----------
describe("a marca do backup", () => {
  it('marcada fica marcada, por conta, e só o "1" vale', async () => {
    const a = armazem();
    expect(await backupMarcado("ana", a)).toBe(false);
    await marcarBackup("ana", a);
    expect(await backupMarcado("ana", a)).toBe(true);
    expect(await backupMarcado("bruno", a)).toBe(false);
    expect(chaveDoBackup("ana")).toBe("conquistas:backup:ana");
    a.dados.set(chaveDoBackup("bruno"), "sim");
    expect(await backupMarcado("bruno", a)).toBe(false);
  });

  it("ler ou gravar que falha fica no log e não derruba nada", async () => {
    expect(await backupMarcado("ana", armazem({ ler: true }))).toBe(false);
    await marcarBackup("ana", armazem({ gravar: true }));
    expect(mockAviso).toHaveBeenCalledWith("não deu para ler a marca do backup", expect.anything());
    expect(mockAviso).toHaveBeenCalledWith(
      "não deu para guardar a marca do backup",
      expect.anything()
    );
  });
});
