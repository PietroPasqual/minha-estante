import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import type { ReactTestInstance } from "react-test-renderer";

import { Cartao } from "@/componentes/Cartao";
import { ProvedorDeTema } from "@/design/tema";

const cartaoDe = (no: ReactTestInstance) => {
  let atual: ReactTestInstance | null = no;
  while (atual && atual.type !== Cartao) atual = atual.parent;
  return atual;
};

// ---------- a tela Sincronização (Passo 14a, ADR 0048) ----------
// A carga do quadro passou a mudar o estado só nos `.then` (o aviso
// `set-state-in-effect`); estes casos fixam o que a tela faz com ela.
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
  Stack: { Screen: () => null },
}));
jest.mock(
  "react-native-safe-area-context",
  () =>
    (
      jest.requireActual("react-native-safe-area-context/jest/mock") as {
        default: Record<string, unknown>;
      }
    ).default
);
jest.mock("expo-clipboard", () => ({ setStringAsync: jest.fn(async () => true) }));
let mockUserId: string | null = "ana";
jest.mock("@/dados/useUserId", () => ({ useUserId: () => mockUserId }));
const mockDiagnostico = jest.fn();
jest.mock("@/sync/contexto", () => ({
  obterFila: async () => ({ diagnostico: (...a: unknown[]) => mockDiagnostico(...a) }),
}));
const mockDisparar = jest.fn();
jest.mock("@/sync/useSincronizacao", () => ({
  useSincronizacao: () => ({ disparar: mockDisparar }),
}));
const mockErro = jest.fn();
jest.mock("@/seguranca/logger", () => ({
  registrar: { erro: (...a: unknown[]) => mockErro(...a), aviso: jest.fn(), info: jest.fn() },
}));

const Sincronizacao = (
  jest.requireActual("../../app/sincronizacao") as { default: () => React.ReactElement }
).default;

const QUADRO = { pendentes: 5, quarentena: 2, esperandoBackoff: 1, deOutraConta: 0 };

function montar() {
  render(
    <ProvedorDeTema>
      <Sincronizacao />
    </ProvedorDeTema>
  );
}

beforeAll(async () => {
  mockDiagnostico.mockResolvedValue(QUADRO);
  const { unmount } = render(
    <ProvedorDeTema>
      <Sincronizacao />
    </ProvedorDeTema>
  );
  await waitFor(() => expect(screen.getByText("paradas")).toBeTruthy());
  unmount();
}, 30_000);

beforeEach(() => {
  jest.clearAllMocks();
  mockUserId = "ana";
  mockDiagnostico.mockResolvedValue(QUADRO);
});

it("lê o quadro da conta aberta e mostra cada número", async () => {
  montar();
  // esperando a vez = pendentes − aguardando nova tentativa
  await waitFor(() => expect(screen.getByText("4")).toBeTruthy());
  expect(mockDiagnostico).toHaveBeenCalledWith("ana");
  expect(screen.getByText("1")).toBeTruthy();
  expect(screen.getByText("2")).toBeTruthy();
});

it("o quadro só informa: borda fina (ADR 0078)", async () => {
  montar();
  const linha = await screen.findByText("esperando a vez");
  expect(cartaoDe(linha)?.props.discreto).toBe(true);
});

it("sem conta, não lê nada", async () => {
  mockUserId = null;
  montar();
  await act(async () => {});
  expect(mockDiagnostico).not.toHaveBeenCalled();
});

it("a leitura que falha diz o porquê e vai ao registro", async () => {
  mockDiagnostico.mockRejectedValueOnce(new Error("banco"));
  montar();
  await waitFor(() => expect(screen.getByText("Não foi possível ler a fila agora.")).toBeTruthy());
  expect(mockErro).toHaveBeenCalledWith(
    "não foi possível ler o diagnóstico da fila",
    expect.any(Error)
  );
});

it("tentar agora dispara a subida e relê; a releitura que dá certo apaga o erro", async () => {
  mockDiagnostico.mockRejectedValueOnce(new Error("banco"));
  montar();
  await waitFor(() => expect(screen.getByText("Não foi possível ler a fila agora.")).toBeTruthy());
  mockDiagnostico.mockResolvedValueOnce({ ...QUADRO, quarentena: 7 });
  await act(async () => {
    fireEvent.press(screen.getByText("Tentar agora"));
  });
  expect(mockDisparar).toHaveBeenCalledWith("manual");
  await waitFor(() => expect(screen.getByText("7")).toBeTruthy());
  expect(screen.queryByText("Não foi possível ler a fila agora.")).toBeNull();
});

// ---------- os alvos de toque (Passo 14e, ADR 0052) ----------
// Os botões tinham só o tamanho do texto. Agora: 48 nos dois principais.
// O "Voltar" do fim da tela saiu no Passo 16a (ADR 0056): o do topo faz o
// mesmo, e dois botões com o mesmo nome confundem o leitor de tela.
it("os dois botões têm alvo de 48, e há um só Voltar", async () => {
  montar();
  await waitFor(() => expect(screen.getByText("4")).toBeTruthy());
  const altura = (nome: string) =>
    Number(
      StyleSheet.flatten(screen.getByRole("button", { name: nome }).props.style)?.minHeight ?? 0
    );
  expect(altura("Tentar agora")).toBeGreaterThanOrEqual(48);
  expect(altura("Copiar detalhes")).toBeGreaterThanOrEqual(48);
  expect(screen.getAllByRole("button", { name: "Voltar" })).toHaveLength(1);
});
