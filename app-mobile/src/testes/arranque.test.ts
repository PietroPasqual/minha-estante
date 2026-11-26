// O `arrancar` confere a instalação antes de qualquer leitura da sessão.
// Quando a conferência falha, ele não sabe se o cofre traz a sessão de
// uma instalação anterior — e então apaga, em vez de arriscar.
const mockConfig = { ok: true };
jest.mock("@/dados/config", () => ({ config: mockConfig }));

const mockApagar = jest.fn<Promise<void>, [string]>();
jest.mock("@/dados/supabase", () => ({
  CHAVE_DA_SESSAO: "sessao",
  cofre: { ler: jest.fn(), gravar: jest.fn(), apagar: (c: string) => mockApagar(c) },
}));

jest.mock("@/dados/local", () => ({ local: { ler: jest.fn(), gravar: jest.fn() } }));
jest.mock("expo-crypto", () => ({ randomUUID: () => "id-novo" }));

const mockConferir = jest.fn();
jest.mock("@/seguranca/instalacao", () => ({
  CHAVE_DA_MARCA: "marca",
  conferirInstalacao: (...args: unknown[]) => mockConferir(...args),
}));
jest.mock("@/seguranca/logger", () => ({ registrar: { erro: jest.fn(), aviso: jest.fn() } }));

const { arrancar } = jest.requireActual<typeof import("@/dados/arranque")>("@/dados/arranque");

beforeEach(() => {
  mockConfig.ok = true;
  mockApagar.mockReset().mockResolvedValue(undefined);
  mockConferir.mockReset();
});

it("conferência certa: devolve o que ela disse e não apaga nada por conta própria", async () => {
  mockConferir.mockResolvedValue({ limpou: false, instalacaoId: "id-velho" });
  await expect(arrancar()).resolves.toEqual({ instalacaoId: "id-velho", limpouHeranca: false });
  expect(mockApagar).not.toHaveBeenCalled();
});

it("conferência falhou: apaga a sessão do cofre (na dúvida, fecha)", async () => {
  mockConferir.mockRejectedValue(new Error("o armazenamento local não respondeu"));
  await expect(arrancar()).resolves.toEqual({ instalacaoId: null, limpouHeranca: true });
  expect(mockApagar).toHaveBeenCalledWith("sessao");
});

it("nem apagar deu certo: não estoura, e diz que não limpou", async () => {
  mockConferir.mockRejectedValue(new Error("falhou"));
  mockApagar.mockRejectedValue(new Error("o cofre também falhou"));
  await expect(arrancar()).resolves.toEqual({ instalacaoId: null, limpouHeranca: false });
});

it("sem configuração: não confere nem apaga", async () => {
  mockConfig.ok = false;
  await expect(arrancar()).resolves.toEqual({ instalacaoId: null, limpouHeranca: false });
  expect(mockConferir).not.toHaveBeenCalled();
  expect(mockApagar).not.toHaveBeenCalled();
});
