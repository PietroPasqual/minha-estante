import { act, renderHook } from "@testing-library/react-native";

// ---------- três estados, e o primeiro já certo (Passo 14a, ADR 0048) ----------
// Sem configuração, "sem sessão" é a resposta definitiva desde o primeiro
// desenho — antes o efeito a gravava logo depois, e a tela desenhava duas
// vezes. Com configuração, "ainda não sei" até o cofre responder.
const mockConfig = { ok: true };
jest.mock("@/dados/config", () => ({ config: mockConfig }));
let mockResponder: (s: unknown) => void = () => {};
let mockMudou: (evento: string, s: unknown) => void = () => {};
const mockSoltar = jest.fn();
const mockObterCliente = jest.fn();
jest.mock("@/dados/supabase", () => ({
  obterCliente: () => (
    mockObterCliente(),
    {
      auth: {
        getSession: () =>
          new Promise((r) => {
            mockResponder = (s) => r({ data: { session: s } });
          }),
        onAuthStateChange: (f: (e: string, s: unknown) => void) => {
          mockMudou = f;
          return { data: { subscription: { unsubscribe: mockSoltar } } };
        },
      },
    }
  ),
}));

const { useSessao } = jest.requireActual<typeof import("@/dados/useSessao")>("@/dados/useSessao");

beforeEach(() => {
  mockConfig.ok = true;
  mockSoltar.mockClear();
  mockObterCliente.mockClear();
});

it("sem configuração: pronto e sem sessão desde o primeiro desenho", () => {
  mockConfig.ok = false;
  const { result } = renderHook(() => useSessao());
  expect(result.current).toEqual({ userId: null, email: null, pronto: true });
  // e o cliente, que sem configuração não existe, nem é procurado
  expect(mockObterCliente).not.toHaveBeenCalled();
});

it("com configuração: ainda não sei, até o cofre responder", async () => {
  const { result } = renderHook(() => useSessao());
  expect(result.current).toEqual({ userId: null, email: null, pronto: false });
  await act(async () => {
    mockResponder({ user: { id: "ana", email: "ana@exemplo.invalid" } });
  });
  expect(result.current).toEqual({ userId: "ana", email: "ana@exemplo.invalid", pronto: true });
});

it("o cofre vazio é sem sessão, e pronto", async () => {
  const { result } = renderHook(() => useSessao());
  await act(async () => {
    mockResponder(null);
  });
  expect(result.current).toEqual({ userId: null, email: null, pronto: true });
});

it("sair muda a sessão, e desmontar solta a escuta", async () => {
  const { result, unmount } = renderHook(() => useSessao());
  await act(async () => {
    mockResponder({ user: { id: "ana", email: "a@b.c" } });
  });
  await act(async () => {
    mockMudou("SIGNED_OUT", null);
  });
  expect(result.current).toEqual({ userId: null, email: null, pronto: true });
  unmount();
  expect(mockSoltar).toHaveBeenCalledTimes(1);
});
