import { preencherTemporadas } from "@/recursos/catalogo/temporadas";

const mockCompletar = jest.fn();
jest.mock("@/recursos/catalogo/completar", () => ({
  completarObra: (...args: unknown[]) => mockCompletar(...args),
}));
jest.mock("@/recursos/catalogo/contexto", () => ({
  ambienteDoCatalogo: async () => ({}),
  ambienteDaContagem: () => ({}),
}));

const MAPA = [
  { v: 1, de: 1, ate: 6 },
  { v: 2, de: 7, ate: 12 },
];
const repo = { porId: jest.fn(), mudarCampos: jest.fn() };
const preencher = (tipo: "serie" | "dorama" | "anime" | "filme" = "serie") =>
  preencherTemporadas(repo, "ana", "o1", "Loki", tipo);

beforeEach(() => {
  jest.clearAllMocks();
  repo.porId.mockResolvedValue({ temporada: null, volumes: [] });
  mockCompletar.mockResolvedValue({ estado: "achou", valor: { temporadas: MAPA } });
});

it.each(["serie", "dorama"] as const)("%s: grava o mapa", async (tipo) => {
  await preencher(tipo);
  expect(repo.mudarCampos).toHaveBeenCalledWith("ana", "o1", { volumes: MAPA });
});

it.each(["anime", "filme"] as const)("%s: nem pergunta", async (tipo) => {
  await preencher(tipo);
  expect(mockCompletar).not.toHaveBeenCalled();
  expect(repo.mudarCampos).not.toHaveBeenCalled();
});

it.each([
  ["a obra é uma temporada", { temporada: 2, volumes: [] }],
  ["já tem mapa", { temporada: null, volumes: [{ v: 1, de: 1, ate: 8 }] }],
  ["a obra sumiu", null],
])("não escreve por cima: %s", async (_caso, obra) => {
  repo.porId.mockResolvedValue(obra);
  await preencher();
  expect(repo.mudarCampos).not.toHaveBeenCalled();
});

it.each([
  [{ estado: "falhou" }],
  [{ estado: "nao_achou" }],
  [{ estado: "achou", valor: { temporadas: [] } }],
])("sem temporadas, nada muda: %j", async (resposta) => {
  mockCompletar.mockResolvedValue(resposta);
  await preencher();
  expect(repo.mudarCampos).not.toHaveBeenCalled();
});

it("sem rede, não lança", async () => {
  mockCompletar.mockRejectedValue(new Error("rede"));
  await expect(preencher()).resolves.toBeUndefined();
});
