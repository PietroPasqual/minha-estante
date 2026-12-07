import type { Local } from "@/dados/local";
import { faxinaDaConta } from "@/recursos/auth/contexto";
import { gravarNaConta, lerDaConta } from "@/recursos/descobrir/preferencias";

// ---------- o que a pessoa dispensou e escolheu, no aparelho (ADR 0033) ----------
const mockMarcas = new Map<string, string>();
const mockApagadas: string[] = [];
jest.mock("@/dados/local", () => ({
  local: {
    ler: async (k: string) => mockMarcas.get(k) ?? null,
    gravar: async (k: string, v: string) => void mockMarcas.set(k, v),
    apagar: async (k: string) => {
      mockApagadas.push(k);
      mockMarcas.delete(k);
    },
  },
}));
jest.mock("@/dados/supabase", () => ({
  cofre: {},
  CHAVE_DA_SESSAO: "sessao",
  obterCliente: () => ({}),
}));
const mockLimparEstante = jest.fn(async () => {});
const mockLimparFila = jest.fn(async () => {});
jest.mock("@/recursos/estante/contexto", () => ({
  obterRepositorio: async () => ({ limparConta: mockLimparEstante }),
}));
jest.mock("@/sync/contexto", () => ({ obterFila: async () => ({ limparConta: mockLimparFila }) }));

function armazem(): Local & { dados: Map<string, string> } {
  const dados = new Map<string, string>();
  return {
    dados,
    ler: async (k) => dados.get(k) ?? null,
    gravar: async (k, v) => void dados.set(k, v),
    apagar: async (k) => void dados.delete(k),
  };
}

beforeEach(() => {
  mockMarcas.clear();
  mockApagadas.length = 0;
});

describe("a gaveta da conta", () => {
  it("grava limpo (200 dispensadas, 2 gêneros) e lê de volta", async () => {
    const a = armazem();
    const muitas = Array.from({ length: 205 }, (_, i) => String(i));
    const limpo = await gravarNaConta("ana", { dispensadas: muitas, generos: ["A", "B", "C"] }, a);
    expect(limpo.dispensadas).toHaveLength(200);
    expect(limpo.dispensadas[0]).toBe("5");
    expect(limpo.generos).toEqual(["A", "B"]);
    expect(await lerDaConta("ana", a)).toEqual(limpo);
    // outra conta, outra gaveta
    expect(await lerDaConta("bruno", a)).toEqual({ dispensadas: [], generos: [] });
  });

  it("ler que falha é nada guardado; gravar que falha SOBE", async () => {
    const quebrado: Local = {
      ler: async () => {
        throw new Error("disco");
      },
      gravar: async () => {
        throw new Error("disco cheio");
      },
      apagar: async () => {},
    };
    expect(await lerDaConta("ana", quebrado)).toEqual({ dispensadas: [], generos: [] });
    await expect(gravarNaConta("ana", { dispensadas: ["1"] }, quebrado)).rejects.toThrow(
      "disco cheio"
    );
  });

  it("o padrão é a tabela de marcas do app", async () => {
    await gravarNaConta("ana", { generos: ["Drama"] });
    expect(mockMarcas.get("descoberta:ana")).toBe('{"dispensadas":[],"generos":["Drama"]}');
    expect(await lerDaConta("ana")).toEqual({ dispensadas: [], generos: ["Drama"] });
  });
});

describe("apagar a conta leva as marcas dela", () => {
  // Passo 12i (ADR 0045): o tema é de quem usa o aparelho, e não da conta —
  // como o `me-theme` da web, que a faxina de lá também não leva.
  it("e deixa o tema escolhido, que é do aparelho", async () => {
    mockMarcas.set("aparelho:tema", "escuro");
    await faxinaDaConta().tudoDaConta("ana");
    expect(mockMarcas.get("aparelho:tema")).toBe("escuro");
    expect(mockApagadas).not.toContain("aparelho:tema");
  });

  it("as preferências, a conferida, o aviso do link, as marcas das conquistas e o perfil guardado, e nada de outra conta", async () => {
    mockMarcas.set("descoberta:ana", "{}");
    mockMarcas.set("novidades:ultima-rodada:ana", "2026-10-01");
    mockMarcas.set("aviso-link-antigo:ana", "1");
    mockMarcas.set("conquistas:contagens:ana", "{}");
    mockMarcas.set("conquistas:coruja:ana", "1");
    mockMarcas.set("conquistas:backup:ana", "1");
    mockMarcas.set("perfil:linha:ana", "{}");
    mockMarcas.set("perfil:totais:ana", "{}");
    mockMarcas.set("assistindo:vinculos:ana", "{}");
    mockMarcas.set("assistindo:vinculos:bruno", "{}");
    mockMarcas.set("descoberta:bruno", "{}");
    mockMarcas.set("aviso-link-antigo:bruno", "1");
    mockMarcas.set("conquistas:coruja:bruno", "1");
    mockMarcas.set("perfil:linha:bruno", "{}");
    await faxinaDaConta().tudoDaConta("ana");
    expect(mockApagadas).toEqual([
      "descoberta:ana",
      "novidades:ultima-rodada:ana",
      "aviso-link-antigo:ana",
      "conquistas:contagens:ana",
      "conquistas:coruja:ana",
      "conquistas:backup:ana",
      "perfil:linha:ana",
      "perfil:totais:ana",
      "assistindo:vinculos:ana",
    ]);
    expect([...mockMarcas.keys()]).toEqual([
      "assistindo:vinculos:bruno",
      "descoberta:bruno",
      "aviso-link-antigo:bruno",
      "conquistas:coruja:bruno",
      "perfil:linha:bruno",
    ]);
    expect(mockLimparEstante).toHaveBeenCalledWith("ana");
    expect(mockLimparFila).toHaveBeenCalledWith("ana");
  });
});
