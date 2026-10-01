import { act, renderHook } from "@testing-library/react-native";

import type { DepsDaConferida } from "@/recursos/novidades/conferir";
import { useConferida } from "@/recursos/novidades/useConferida";

// ---------- quando a conferida roda (ADR 0032) ----------
const mockRede = { isConnected: true };
jest.mock("@react-native-community/netinfo", () => ({
  __esModule: true,
  default: { fetch: async () => mockRede },
}));
jest.mock("@/dados/local", () => ({ local: { ler: async () => null, gravar: async () => {} } }));
jest.mock("@/recursos/estante/contexto", () => ({ obterRepositorio: async () => ({}) }));
jest.mock("@/recursos/catalogo/contexto", () => ({ ambienteDaContagem: () => ({}) }));
jest.mock("@/recursos/catalogo/contagem", () => ({ contarCapitulos: jest.fn() }));
const mockConferir = jest.fn();
jest.mock("@/recursos/novidades/conferir", () => ({
  conferirNovidades: (...args: unknown[]) => mockConferir(...args),
}));
const mockAvisar = jest.fn();
jest.mock("@/recursos/estante/avisos", () => {
  const real = jest.requireActual("@/recursos/estante/avisos") as Record<string, unknown>;
  return { ...real, avisarEstante: (u: string) => mockAvisar(u) };
});

// O aviso de verdade, para disparar os ouvintes: o do módulo está trocado
// pelo de mentira (que só registra quem a conferida avisou).
const avisarEstante = (
  jest.requireActual("@/recursos/estante/avisos") as { avisarEstante: (u: string) => void }
).avisarEstante;

const passar = async (ms: number) => {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
  // a rodada é assíncrona: deixa as promessas andarem
  await act(async () => {});
};

beforeEach(() => {
  jest.useFakeTimers();
  mockConferir.mockReset();
  mockAvisar.mockReset();
  mockRede.isConnected = true;
});
afterEach(() => jest.useRealTimers());

describe("a conferida na raiz do app", () => {
  it("espera a tela carregar, roda uma vez, e avisa a estante quando algo mudou", async () => {
    mockConferir.mockResolvedValue({
      conferidas: 3,
      comNovidade: 1,
      atualizadas: 0,
      completa: true,
    });
    renderHook(() => useConferida("ana"));
    await passar(3_999);
    expect(mockConferir).not.toHaveBeenCalled();
    await passar(1);
    expect(mockConferir).toHaveBeenCalledTimes(1);
    expect(mockConferir.mock.calls[0]?.[0]).toBe("ana");
    expect(mockAvisar).toHaveBeenCalledWith("ana");
  });

  it("sem nada novo, a estante não é incomodada", async () => {
    mockConferir.mockResolvedValue({
      conferidas: 3,
      comNovidade: 0,
      atualizadas: 0,
      completa: true,
    });
    renderHook(() => useConferida("ana"));
    await passar(4_000);
    expect(mockAvisar).not.toHaveBeenCalled();
  });

  it("sem rede, não roda", async () => {
    mockRede.isConnected = false;
    renderHook(() => useConferida("ana"));
    await passar(4_000);
    expect(mockConferir).not.toHaveBeenCalled();
  });

  it("sem conta, não roda", async () => {
    renderHook(() => useConferida(null));
    await passar(4_000);
    expect(mockConferir).not.toHaveBeenCalled();
  });

  it("a estante que desceu agenda outra tentativa (a trava do dia decide)", async () => {
    mockConferir.mockResolvedValue(null);
    renderHook(() => useConferida("ana"));
    await passar(4_000);
    act(() => avisarEstante("ana"));
    await passar(4_000);
    expect(mockConferir).toHaveBeenCalledTimes(2);
    // a descida de outra conta não conta
    act(() => avisarEstante("bruno"));
    await passar(4_000);
    expect(mockConferir).toHaveBeenCalledTimes(2);
  });

  it("desmontou: a rodada em curso é mandada parar", async () => {
    let deps: DepsDaConferida | undefined;
    mockConferir.mockImplementation(async (_u: string, d: DepsDaConferida) => {
      deps = d;
      return null;
    });
    const { unmount } = renderHook(() => useConferida("ana"));
    await passar(4_000);
    unmount();
    expect(deps?.continuar()).toBe(false);
  });

  it("um erro da rodada não escapa", async () => {
    mockConferir.mockRejectedValue(new Error("banco"));
    renderHook(() => useConferida("ana"));
    await passar(4_000);
    expect(mockAvisar).not.toHaveBeenCalled();
  });
});
