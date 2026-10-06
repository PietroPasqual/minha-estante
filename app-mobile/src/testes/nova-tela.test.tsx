import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import { ProvedorDeTema } from "@/design/tema";
import type { SugestaoComNota } from "@/nucleo/catalogo/mesclar";
import { uuidDeTeste } from "@/testes/uuid-de-teste";

// ---------- a Nova obra vincula a sugestão escolhida (ADR 0031) ----------
// A regra mora em `vinculoDaEscolha` e tem teste próprio; aqui se prova a
// LIGAÇÃO dela na tela: escolher dispara o vínculo, salvar usa o que já
// chegou, e trocar o tipo o descarta.
const mockVoltar = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ back: mockVoltar, push: jest.fn() }) }));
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
const mockRepo = { adicionar: jest.fn() };
jest.mock("@/recursos/estante/contexto", () => ({ obterRepositorio: async () => mockRepo }));
const mockBuscar = jest.fn();
jest.mock("@/recursos/catalogo/buscar", () => ({
  MINIMO_DE_LETRAS: 3,
  buscarSugestoes: (...args: unknown[]) => mockBuscar(...args),
}));
jest.mock("@/recursos/catalogo/contexto", () => ({ ambienteDoCatalogo: async () => ({}) }));
jest.mock("@/recursos/descobrir/contexto", () => ({ fonteDaDescoberta: () => ({}) }));
const mockVincular = jest.fn();
jest.mock("@/recursos/descobrir/servico", () => ({
  vincular: (...args: unknown[]) => mockVincular(...args),
}));

const M1 = uuidDeTeste(901);

const sugestao: SugestaoComNota = {
  id: "anilist:30002",
  titulo: "Berserk",
  capa: null,
  total: 0,
  ids: { anilist: "30002" },
} as unknown as SugestaoComNota;

const NovaObra = (
  jest.requireActual("../../app/obra/nova") as { default: () => React.ReactElement }
).default;

async function escolherBerserk() {
  render(
    <ProvedorDeTema>
      <NovaObra />
    </ProvedorDeTema>
  );
  fireEvent.changeText(screen.getByLabelText("Nome da obra"), "Berserk");
  fireEvent.press(screen.getByLabelText("Buscar no catálogo"));
  fireEvent.press(await screen.findByLabelText("Usar Berserk"));
}

beforeEach(() => {
  jest.clearAllMocks();
  mockBuscar.mockResolvedValue([sugestao]);
  mockRepo.adicionar.mockResolvedValue({});
});

// ---------- o "Buscar", ocupado (Passo 14c, ADR 0050) ----------
it("buscando, o botão diz que está ocupado, e volta quando a busca chega", async () => {
  let entregar: (v: SugestaoComNota[]) => void = () => {};
  mockBuscar.mockReturnValue(
    new Promise((r) => {
      entregar = r;
    })
  );
  render(
    <ProvedorDeTema>
      <NovaObra />
    </ProvedorDeTema>
  );
  fireEvent.changeText(screen.getByLabelText("Nome da obra"), "Berserk");
  const buscar = screen.getByLabelText("Buscar no catálogo");
  // dois toques antes de a tela redesenhar: uma busca só (ADR 0050)
  await act(async () => {
    fireEvent.press(buscar);
    fireEvent.press(buscar);
  });
  expect(mockBuscar).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("button", { name: "Buscar no catálogo", busy: true })).toBeTruthy();
  await act(async () => entregar([sugestao]));
  expect(screen.getByRole("button", { name: "Buscar no catálogo", busy: false })).toBeTruthy();
  // e a trava soltou: buscar de novo busca
  await act(async () => {
    fireEvent.press(screen.getByLabelText("Buscar no catálogo"));
  });
  expect(mockBuscar).toHaveBeenCalledTimes(2);
});

describe("o vínculo na Nova obra", () => {
  it("escolher pede o vínculo; salvar depois que ele chegou leva o midia_id", async () => {
    mockVincular.mockResolvedValue(M1);
    await escolherBerserk();
    expect(mockVincular).toHaveBeenCalledWith({}, sugestao, "manga");
    await act(async () => {});
    fireEvent.press(screen.getByText("Adicionar à estante"));
    await waitFor(() => expect(mockRepo.adicionar).toHaveBeenCalled());
    expect(mockRepo.adicionar.mock.calls[0]?.[1]).toMatchObject({ name: "Berserk", midiaId: M1 });
  });

  it("salvar não espera o vínculo: sem resposta ainda, a obra vai sem ele", async () => {
    mockVincular.mockReturnValue(new Promise(() => {}));
    await escolherBerserk();
    fireEvent.press(screen.getByText("Adicionar à estante"));
    await waitFor(() => expect(mockRepo.adicionar).toHaveBeenCalled());
    expect(mockRepo.adicionar.mock.calls[0]?.[1]).toMatchObject({ midiaId: null });
  });

  // O vínculo é com o registro do MANGÁ: o anime de mesmo nome é outro.
  it("trocar o tipo depois de escolher descarta o vínculo", async () => {
    mockVincular.mockResolvedValue(M1);
    await escolherBerserk();
    await act(async () => {});
    fireEvent.press(screen.getByText("🌸 Anime"));
    fireEvent.press(screen.getByText("Adicionar à estante"));
    await waitFor(() => expect(mockRepo.adicionar).toHaveBeenCalled());
    expect(mockRepo.adicionar.mock.calls[0]?.[1]).toMatchObject({ tipo: "anime", midiaId: null });
  });

  it("tocar no tipo que já está escolhido não descarta nada", async () => {
    mockVincular.mockResolvedValue(M1);
    await escolherBerserk();
    await act(async () => {});
    fireEvent.press(screen.getByText("📚 Mangá/Manhwa"));
    fireEvent.press(screen.getByText("Adicionar à estante"));
    await waitFor(() => expect(mockRepo.adicionar).toHaveBeenCalled());
    expect(mockRepo.adicionar.mock.calls[0]?.[1]).toMatchObject({ midiaId: M1 });
  });
});
