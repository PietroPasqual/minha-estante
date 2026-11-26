import { marcarTodasAsNotasDaConta } from "@/recursos/estante/contexto";

// Os `jest.mock` abaixo sobem para antes deste import (babel-jest).
// ---------- a ligação do lote com as peças de verdade (Passo 12e, ADR 0041) ----------
const mockChamadas: unknown[][] = [];
jest.mock("@/dados/supabase", () => {
  const consulta: Record<string, unknown> = {};
  for (const m of ["update", "eq", "select"]) {
    consulta[m] = (...a: unknown[]) => {
      mockChamadas.push([m, ...a]);
      return consulta;
    };
  }
  consulta.then = (ok: (v: unknown) => void) => ok({ data: [{ obra_id: "a" }], error: null });
  return {
    obterCliente: () => ({ from: (t: string) => (mockChamadas.push(["from", t]), consulta) }),
  };
});
jest.mock("@/dados/banco", () => ({ banco: {} }));
jest.mock("expo-crypto", () => ({ randomUUID: () => "u-1" }));
jest.mock("@/sync/contexto", () => ({
  obterFila: async () => ({
    tomarTrava: async (nome: string, dono: string) => (
      mockChamadas.push(["trava", nome, dono]),
      true
    ),
    soltarTrava: async (nome: string, dono: string) =>
      void mockChamadas.push(["solta", nome, dono]),
  }),
}));
jest.mock("@/recursos/estante/repositorio", () => ({
  criarRepositorio: () => ({
    preparar: async () => {},
    marcarNotas: async (u: string, p: boolean) => void mockChamadas.push(["aparelho", u, p]),
  }),
}));

it("só o outro estado, da própria conta, e só o obra_id de volta — dentro da trava", async () => {
  expect(await marcarTodasAsNotasDaConta("ana", false)).toBe(1);
  expect(mockChamadas).toEqual([
    ["trava", "sync:fila", "notas-em-lote:u-1"],
    ["from", "obras_notas"],
    ["update", { publica: false }],
    ["eq", "user_id", "ana"],
    ["eq", "publica", true],
    ["select", "obra_id"],
    ["aparelho", "ana", false],
    ["solta", "sync:fila", "notas-em-lote:u-1"],
  ]);
});
