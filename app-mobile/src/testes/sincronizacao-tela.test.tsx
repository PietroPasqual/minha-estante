import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import type { ReactTestInstance } from "react-test-renderer";

import { Cartao } from "@/componentes/Cartao";
import { ProvedorDeTema } from "@/design/tema";
import { borda, cores } from "@/design/tokens";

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

describe("o desenho do diagnóstico", () => {
  const estilo = (no: ReactTestInstance) => StyleSheet.flatten(no.props.style);
  const faixa = () => screen.getByTestId("faixa-da-saude", { includeHiddenElements: true });

  it.each([
    [QUADRO, "Há alterações paradas, que não sobem sozinhas", cores.claro.red],
    [
      { pendentes: 3, quarentena: 0, esperandoBackoff: 1, deOutraConta: 0 },
      "Há alterações esperando para subir",
      cores.claro.gold,
    ],
    [
      { pendentes: 0, quarentena: 0, esperandoBackoff: 0, deOutraConta: 4 },
      "Tudo o que é seu já subiu",
      cores.claro.green,
    ],
  ])("a faixa de saúde diz o estado da fila (%o)", async (quadro, frase, corDaFaixa) => {
    mockDiagnostico.mockResolvedValue(quadro);
    montar();
    expect(await screen.findByText(frase)).toBeTruthy();
    expect(estilo(faixa())).toMatchObject({ width: 4, backgroundColor: corDaFaixa });
    expect(estilo(screen.getByTestId("saude-da-fila"))).toMatchObject({
      backgroundColor: cores.claro.surface2,
    });
  });

  it("antes de ler, ou com a leitura que falha, não há faixa", async () => {
    mockDiagnostico.mockRejectedValueOnce(new Error("banco"));
    montar();
    expect(screen.queryByTestId("saude-da-fila")).toBeNull();
    const aviso = await screen.findByTestId("aviso-do-formulario");
    expect(aviso).toBeTruthy();
    expect(screen.getByText("Não foi possível ler a fila agora.").props.accessibilityRole).toBe(
      "alert"
    );
    expect(screen.queryByTestId("saude-da-fila")).toBeNull();
  });

  it("os números têm a cor da gravidade, e as métricas têm linha fina entre elas", async () => {
    montar();
    await screen.findByText("Há alterações paradas, que não sobem sozinhas");
    expect(estilo(screen.getByText("4")).color).toBe(cores.claro.ink);
    expect(estilo(screen.getByText("1")).color).toBe(cores.claro.badgeRatingInk);
    expect(estilo(screen.getByText("2")).color).toBe(cores.claro.red);
    expect(estilo(screen.getByTestId("metrica-esperando a vez")).borderTopWidth).toBe(0);
    for (const nome of ["aguardando nova tentativa", "paradas"]) {
      expect(estilo(screen.getByTestId(`metrica-${nome}`))).toMatchObject({
        borderTopWidth: borda.fina,
        borderTopColor: cores.claro.linha,
      });
    }
  });

  it("o zero fica apagado, qualquer que seja a gravidade", async () => {
    mockDiagnostico.mockResolvedValue({
      pendentes: 0,
      quarentena: 0,
      esperandoBackoff: 0,
      deOutraConta: 0,
    });
    montar();
    await screen.findByText("Tudo o que é seu já subiu");
    for (const zero of screen.getAllByText("0")) {
      expect(estilo(zero).color).toBe(cores.claro.muted);
    }
  });

  it("o toque fica na peça de dentro", async () => {
    montar();
    await screen.findByText("paradas");
    expect(estilo(screen.getByRole("button", { name: "Tentar agora" })).backgroundColor).toBe(
      undefined
    );
    expect(estilo(screen.getByTestId("fundo-de-tentar-agora"))).toMatchObject({
      backgroundColor: cores.claro.red,
      opacity: 1,
    });
    expect(estilo(screen.getByTestId("fundo-de-copiar-detalhes")).backgroundColor).toBe(
      cores.claro.surface2
    );
  });
});
