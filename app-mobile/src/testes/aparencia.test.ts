import { CHAVE_DO_TEMA, gravarEscolha, lerEscolha } from "@/recursos/aparencia/preferencia";
import {
  ESCOLHAS_DE_TEMA,
  ESCOLHA_PADRAO,
  ROTULOS_DE_TEMA,
  escolhaDeTema,
  esquemaNativo,
  temaDe,
} from "@/nucleo/aparencia";
import type { Local } from "@/dados/local";

// ---------- a Aparência (Passo 12i, ADR 0045) ----------
const mockAviso = jest.fn();
jest.mock("@/seguranca/logger", () => ({
  registrar: { erro: jest.fn(), aviso: (...a: unknown[]) => mockAviso(...a), info: jest.fn() },
}));

beforeEach(() => mockAviso.mockClear());

describe("as escolhas", () => {
  it("três, com o sistema como padrão", () => {
    expect([...ESCOLHAS_DE_TEMA]).toEqual(["sistema", "claro", "escuro"]);
    expect(ESCOLHA_PADRAO).toBe("sistema");
    expect(Object.keys(ROTULOS_DE_TEMA)).toEqual([...ESCOLHAS_DE_TEMA]);
  });

  it.each<[unknown, string]>([
    ["sistema", "sistema"],
    ["claro", "claro"],
    ["escuro", "escuro"],
    // o valor da web, de outra chave, não é desta
    ["dark", "sistema"],
    ["Escuro", "sistema"],
    ["", "sistema"],
    [null, "sistema"],
    [undefined, "sistema"],
    [3, "sistema"],
  ])("guardado %j vale %s", (valor, esperado) => {
    expect(escolhaDeTema(valor)).toBe(esperado);
  });
});

describe("o tema que a tela desenha", () => {
  it.each<[string, string | null | undefined, string]>([
    ["claro", "dark", "claro"],
    ["claro", "light", "claro"],
    ["escuro", "light", "escuro"],
    ["escuro", null, "escuro"],
    ["sistema", "dark", "escuro"],
    ["sistema", "light", "claro"],
    // Android antigo, sem resposta: claro
    ["sistema", null, "claro"],
    ["sistema", undefined, "claro"],
    ["sistema", "unspecified", "claro"],
  ])("escolha %s com o sistema em %s → %s", (escolha, sistema, esperado) => {
    expect(temaDe(escolha as never, sistema)).toBe(esperado);
  });

  it("o que se diz ao sistema: forçar ou devolver a decisão a ele", () => {
    expect(esquemaNativo("claro")).toBe("light");
    expect(esquemaNativo("escuro")).toBe("dark");
    expect(esquemaNativo("sistema")).toBe("unspecified");
  });
});

describe("guardada no aparelho", () => {
  const armazem = (inicial: Record<string, string> = {}) => {
    const marcas = new Map(Object.entries(inicial));
    const a: Local & { marcas: Map<string, string> } = {
      marcas,
      ler: async (c) => marcas.get(c) ?? null,
      gravar: async (c, v) => {
        marcas.set(c, v);
      },
      apagar: async (c) => {
        marcas.delete(c);
      },
    };
    return a;
  };

  it("uma chave do aparelho, sem o id de conta nenhuma", () => {
    expect(CHAVE_DO_TEMA).toBe("aparelho:tema");
  });

  it("lê o que ficou, e o padrão quando não ficou nada", async () => {
    expect(await lerEscolha(armazem({ "aparelho:tema": "escuro" }))).toBe("escuro");
    expect(await lerEscolha(armazem())).toBe("sistema");
    expect(await lerEscolha(armazem({ "aparelho:tema": "roxo" }))).toBe("sistema");
  });

  it("sem o banco, vale o padrão — e a falha vai ao registro", async () => {
    const quebrado: Local = {
      ler: () => Promise.reject(new Error("banco")),
      gravar: jest.fn(),
      apagar: jest.fn(),
    };
    expect(await lerEscolha(quebrado)).toBe("sistema");
    expect(mockAviso).toHaveBeenCalledWith("não deu para ler a escolha do tema", expect.any(Error));
  });

  it("grava a escolha, e a falha sobe para a tela", async () => {
    const a = armazem();
    await gravarEscolha("claro", a);
    expect(a.marcas.get("aparelho:tema")).toBe("claro");
    const quebrado: Local = {
      ler: jest.fn(),
      gravar: () => Promise.reject(new Error("disco")),
      apagar: jest.fn(),
    };
    await expect(gravarEscolha("escuro", quebrado)).rejects.toThrow("disco");
  });
});
