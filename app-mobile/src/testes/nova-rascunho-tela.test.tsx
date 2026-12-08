import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import { ProvedorDeTema } from "@/design/tema";
import { chaveDoRascunho, paraGuardar, RASCUNHO_VAZIO } from "@/nucleo/rascunhoObra";

// ---------- o rascunho e o aviso de repetida na Nova obra ----------
const mockVoltar = jest.fn();
const mockPush = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock("expo-router", () => ({
  useLocalSearchParams: () => mockParams,
  useRouter: () => ({ back: mockVoltar, push: mockPush }),
}));
jest.mock("expo-haptics", () => ({
  selectionAsync: jest.fn(),
  notificationAsync: jest.fn(),
  NotificationFeedbackType: { Success: "success", Warning: "warning" },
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
jest.mock("@/dados/useUserId", () => ({ useUserId: () => "ana" }));
const mockMarcas = new Map<string, string>();
jest.mock("@/dados/local", () => ({
  local: {
    ler: async (c: string) => mockMarcas.get(c) ?? null,
    gravar: async (c: string, v: string) => void mockMarcas.set(c, v),
    apagar: async (c: string) => void mockMarcas.delete(c),
  },
}));
const mockRepo = {
  adicionar: jest.fn(),
  mudarCampos: jest.fn(),
  mudarNota: jest.fn(),
  todas: jest.fn(),
};
jest.mock("@/recursos/estante/contexto", () => ({ obterRepositorio: async () => mockRepo }));
jest.mock("@/recursos/catalogo/buscar", () => ({
  MINIMO_DE_LETRAS: 3,
  buscarSugestoesComAviso: async () => ({ lista: [], falhou: false }),
}));
jest.mock("@/recursos/catalogo/contexto", () => ({ ambienteDoCatalogo: async () => ({}) }));
jest.mock("@/recursos/descobrir/contexto", () => ({ fonteDaDescoberta: () => ({}) }));
jest.mock("@/recursos/descobrir/servico", () => ({ vincular: jest.fn() }));

const NovaObra = (
  jest.requireActual("../../app/obra/nova") as { default: () => React.ReactElement }
).default;

const obraDaEstante = (campos: object) => ({
  id: "o1",
  name: "Berserk",
  tipo: "manga",
  midiaId: null,
  tags: [],
  ...campos,
});

const abrir = async () => {
  render(
    <ProvedorDeTema>
      <NovaObra />
    </ProvedorDeTema>
  );
  await act(async () => {});
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers();
  mockParams = {};
  mockMarcas.clear();
  mockRepo.todas.mockResolvedValue([obraDaEstante({})]);
  mockRepo.adicionar.mockResolvedValue({ id: "novo" });
});
afterEach(() => {
  jest.useRealTimers();
});

describe("o rascunho", () => {
  it("o que se digita fica guardado no aparelho, por conta", async () => {
    await abrir();
    fireEvent.changeText(screen.getByLabelText("Nome da obra"), "Frieren");
    await act(async () => {
      jest.advanceTimersByTime(500);
    });
    const guardado = JSON.parse(mockMarcas.get(chaveDoRascunho("ana")) ?? "null") as {
      dados: { nome: string };
    };
    expect(guardado.dados.nome).toBe("Frieren");
  });

  it("formulário vazio não deixa rascunho", async () => {
    await abrir();
    await act(async () => {
      jest.advanceTimersByTime(500);
    });
    expect(mockMarcas.has(chaveDoRascunho("ana"))).toBe(false);
  });

  it("reabrir devolve o que estava digitado, e avisa", async () => {
    mockMarcas.set(
      chaveDoRascunho("ana"),
      paraGuardar({ ...RASCUNHO_VAZIO, nome: "Frieren", tags: "fantasia", total: "28" })
    );
    await abrir();
    await waitFor(() => expect(screen.getByLabelText("Nome da obra").props.value).toBe("Frieren"));
    expect(screen.getByText("Voltei o que você tinha começado.")).toBeTruthy();
    expect(screen.getByLabelText("Tags, separadas por vírgula").props.value).toBe("fantasia");
  });

  it("pré-preenche nome, tipo e status quando vem de /assistindo, sem apagar rascunho anterior", async () => {
    mockMarcas.set(chaveDoRascunho("ana"), paraGuardar({ ...RASCUNHO_VAZIO, nome: "Frieren" }));
    mockParams = { nome: "Duna", tipo: "filme", status: "finalizado" };
    await abrir();
    expect(screen.getByLabelText("Nome da obra").props.value).toBe("Duna");
    expect(screen.queryByText("Voltei o que você tinha começado.")).toBeNull();
    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: /Adicionar/ }));
    });
    expect(mockRepo.adicionar).toHaveBeenCalledWith(
      "ana",
      expect.objectContaining({ name: "Duna", tipo: "filme", status: "finalizado" })
    );
    expect(mockMarcas.has(chaveDoRascunho("ana"))).toBe(true);
  });

  it("'Começar do zero' limpa a tela e apaga o rascunho", async () => {
    mockMarcas.set(chaveDoRascunho("ana"), paraGuardar({ ...RASCUNHO_VAZIO, nome: "Frieren" }));
    await abrir();
    await screen.findByText("Voltei o que você tinha começado.");
    fireEvent.press(screen.getByLabelText("Descartar o rascunho e começar do zero"));
    await act(async () => {
      jest.advanceTimersByTime(500);
    });
    expect(screen.getByLabelText("Nome da obra").props.value).toBe("");
    expect(screen.queryByText("Voltei o que você tinha começado.")).toBeNull();
    expect(mockMarcas.has(chaveDoRascunho("ana"))).toBe(false);
  });

  it("salvar a obra apaga o rascunho, e ele não volta depois", async () => {
    mockMarcas.set(chaveDoRascunho("ana"), paraGuardar({ ...RASCUNHO_VAZIO, nome: "Frieren" }));
    await abrir();
    await screen.findByText("Voltei o que você tinha começado.");
    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: /Adicionar/ }));
    });
    expect(mockRepo.adicionar).toHaveBeenCalled();
    expect(mockVoltar).toHaveBeenCalled();
    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    expect(mockMarcas.has(chaveDoRascunho("ana"))).toBe(false);
  });
});

describe("a obra que já está na estante", () => {
  it("avisa, leva à obra e troca o rótulo do botão", async () => {
    await abrir();
    fireEvent.changeText(screen.getByLabelText("Nome da obra"), " berserk ");
    expect(screen.getByText(/Essa obra já está na sua estante: “Berserk”/)).toBeTruthy();
    expect(screen.getByText("Adicionar mesmo assim")).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Abrir Berserk"));
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/obra/[id]", params: { id: "o1" } });
  });

  it("não bloqueia: adicionar mesmo assim salva", async () => {
    await abrir();
    fireEvent.changeText(screen.getByLabelText("Nome da obra"), "Berserk");
    await act(async () => {
      fireEvent.press(screen.getByText("Adicionar mesmo assim"));
    });
    expect(mockRepo.adicionar).toHaveBeenCalled();
  });

  it("outro tipo com o mesmo nome é outra obra, e não avisa", async () => {
    mockRepo.todas.mockResolvedValue([obraDaEstante({ tipo: "anime" })]);
    await abrir();
    fireEvent.changeText(screen.getByLabelText("Nome da obra"), "Berserk");
    expect(screen.queryByText(/já está na sua estante/)).toBeNull();
    expect(screen.getByText("Adicionar à estante")).toBeTruthy();
  });
});
