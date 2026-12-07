import { chaveDoModo, gravarModo, lerModo } from "@/recursos/estante/modo";

const mockMarcas = new Map<string, string>();
jest.mock("@/dados/local", () => ({
  local: {
    ler: async (c: string) => mockMarcas.get(c) ?? null,
    gravar: async (c: string, v: string) => void mockMarcas.set(c, v),
    apagar: async (c: string) => void mockMarcas.delete(c),
  },
}));

beforeEach(() => mockMarcas.clear());

describe("o modo da estante", () => {
  it("guarda e devolve, e cada conta tem o seu", async () => {
    expect(await lerModo("ana")).toBeNull();
    await gravarModo("ana", "grade");
    await gravarModo("bia", "lombada");
    expect(await lerModo("ana")).toBe("grade");
    expect(await lerModo("bia")).toBe("lombada");
    expect(chaveDoModo("ana")).toBe("estante:modo:ana");
  });
  it("valor estranho no banco vira 'não sei'", async () => {
    mockMarcas.set(chaveDoModo("ana"), "tabela");
    expect(await lerModo("ana")).toBeNull();
  });
});
