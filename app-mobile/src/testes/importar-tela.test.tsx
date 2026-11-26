import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import { PrimeiroUso } from "@/componentes/CartoesDaPilha";
import { ProvedorDeTema } from "@/design/tema";
import type { Entrada } from "@/nucleo/importar";

// ---------- a tela Importar lista (ADR 0035) ----------
const mockVoltar = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ back: mockVoltar, push: jest.fn() }),
  Stack: { Screen: () => null },
}));
jest.mock("expo-haptics", () => ({
  notificationAsync: jest.fn(),
  NotificationFeedbackType: { Success: "success" },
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
const mockRepo = { todas: jest.fn(), importar: jest.fn() };
jest.mock("@/recursos/estante/contexto", () => ({ obterRepositorio: async () => mockRepo }));
jest.mock("@/recursos/catalogo/contexto", () => ({ ambienteDoCatalogo: async () => ({ a: 1 }) }));
const mockLer = jest.fn();
jest.mock("@/recursos/importar/anilist", () => ({
  lerListaDoAniList: (...args: unknown[]) => mockLer(...args),
}));
let mockDesceu = true;
jest.mock("@/recursos/estante/descer", () => ({ jaDesceu: () => mockDesceu }));
const mockAvisar = jest.fn();
jest.mock("@/recursos/estante/avisos", () => ({ avisarEstante: (u: string) => mockAvisar(u) }));
const mockDisparar = jest.fn();
jest.mock("@/sync/useSincronizacao", () => ({
  useSincronizacao: () => ({ disparar: mockDisparar }),
}));

const entrada = (titulo: string, campos: Partial<Entrada> = {}): Entrada => ({
  fonte: "anilist",
  idExterno: titulo,
  titulo,
  titulos: [titulo],
  tipo: "manga",
  statusExterno: "CURRENT",
  progresso: 10,
  total: 100,
  nota: 0,
  pub: null,
  capa: null,
  notas: "",
  generos: [],
  ...campos,
});

const Importar = (jest.requireActual("../../app/importar") as { default: () => React.ReactElement })
  .default;

const montar = () =>
  render(
    <ProvedorDeTema>
      <Importar />
    </ProvedorDeTema>
  );

async function previa(nick = "fulano") {
  montar();
  fireEvent.changeText(screen.getByLabelText("Seu usuário no AniList"), nick);
  fireEvent.press(screen.getByText("Ver prévia"));
}

beforeEach(() => {
  jest.clearAllMocks();
  mockDesceu = true;
  mockRepo.todas.mockResolvedValue([{ name: "Monster", tipo: "manga" }]);
  mockRepo.importar.mockResolvedValue({ criadas: 2, falhas: 0 });
});

describe("importar do AniList", () => {
  it("a prévia separa o novo do que já está, e só grava o que ficou marcado", async () => {
    mockLer.mockResolvedValue([
      entrada("Berserk"),
      entrada("Mob", { tipo: "anime", statusExterno: "COMPLETED", total: 12 }),
      entrada("Vagabond", { total: 0 }),
      entrada("Monster"),
    ]);
    await previa("@fulano");
    expect(mockLer).toHaveBeenCalledWith("@fulano", { a: 1 });
    expect(await screen.findByText(/obras para importar · 1 já está na estante/)).toBeTruthy();
    expect(screen.getByText("1 já está na estante (não será importada)")).toBeTruthy();
    // o progresso de cada uma, e a finalizada no fim
    expect(screen.getByLabelText("Mob, Finalizado, 12/12 ep.")).toBeTruthy();
    expect(screen.getByLabelText("Vagabond, Lendo, 10 cap.")).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Vagabond, Lendo, 10 cap."));
    expect(screen.getByLabelText("Vagabond, Lendo, 10 cap.").props.accessibilityState).toEqual({
      checked: false,
    });
    fireEvent.press(screen.getByText("Importar 2"));
    await waitFor(() => expect(mockRepo.importar).toHaveBeenCalled());
    expect((mockRepo.importar.mock.calls[0]?.[1] as { name: string }[]).map((o) => o.name)).toEqual(
      ["Berserk", "Mob"]
    );
    expect(await screen.findByText("2 obras importadas · 1 já estava.")).toBeTruthy();
    expect(mockAvisar).toHaveBeenCalledWith("ana");
    expect(mockDisparar).toHaveBeenCalledWith("manual");
    fireEvent.press(screen.getByText("Fechar"));
    expect(mockVoltar).toHaveBeenCalled();
  });

  it("marcar e desmarcar todas", async () => {
    mockLer.mockResolvedValue([entrada("A"), entrada("B")]);
    await previa();
    fireEvent.press(await screen.findByText("Desmarcar todas"));
    expect(screen.getByText("Importar").props).toBeTruthy();
    fireEvent.press(screen.getByText("Marcar todas"));
    expect(screen.getByText("Importar 2")).toBeTruthy();
  });

  it("antes da estante descer, não lê a lista: pede a sincronização e explica", async () => {
    mockDesceu = false;
    await previa();
    expect(await screen.findByText(/Sua estante ainda está chegando do servidor/)).toBeTruthy();
    expect(mockDisparar).toHaveBeenCalledWith("manual");
    expect(mockLer).not.toHaveBeenCalled();
  });

  it("a frase do AniList chega à tela", async () => {
    mockLer.mockRejectedValue(new Error("Esse usuário não existe no AniList. Confira o @."));
    await previa("ninguem");
    expect(
      await screen.findByText("Esse usuário não existe no AniList. Confira o @.")
    ).toBeTruthy();
  });

  it("tudo já estava: nada a importar", async () => {
    mockLer.mockResolvedValue([entrada("Monster")]);
    await previa();
    expect(
      await screen.findByText("Tudo dessa lista já está na sua estante. Nada a importar.")
    ).toBeTruthy();
    fireEvent.press(screen.getByText("Importar"));
    expect(mockRepo.importar).not.toHaveBeenCalled();
  });

  it("a lista que não deu nada é dita", async () => {
    mockLer.mockResolvedValue([entrada("")]);
    await previa();
    expect(await screen.findByText("Não achei obras nessa lista.")).toBeTruthy();
  });

  it("as que falharam são contadas, e a tela diz o que fazer", async () => {
    mockLer.mockResolvedValue([entrada("A"), entrada("B")]);
    mockRepo.importar.mockResolvedValue({ criadas: 1, falhas: 1 });
    await previa();
    fireEvent.press(await screen.findByText("Importar 2"));
    expect(await screen.findByText("1 obra importada · 1 falhou.")).toBeTruthy();
    expect(screen.getByText(/As que falharam não entraram/)).toBeTruthy();
  });

  it("um erro do banco não some: vira falha de todas", async () => {
    mockLer.mockResolvedValue([entrada("A")]);
    mockRepo.importar.mockRejectedValue(new Error("disco"));
    await previa();
    fireEvent.press(await screen.findByText("Importar 1"));
    expect(await screen.findByText("0 obras importadas · 1 falhou.")).toBeTruthy();
    expect(mockAvisar).not.toHaveBeenCalled();
  });

  it("mostra o andamento enquanto grava", async () => {
    mockLer.mockResolvedValue([entrada("A"), entrada("B")]);
    let terminar: (r: { criadas: number; falhas: number }) => void = () => {};
    mockRepo.importar.mockImplementation(
      (_u: string, _o: unknown[], aoAndar: (f: number, t: number) => void) =>
        new Promise((r) => {
          aoAndar(1, 2);
          terminar = r;
        })
    );
    await previa();
    fireEvent.press(await screen.findByText("Importar 2"));
    expect(await screen.findByText("1 de 2")).toBeTruthy();
    await act(async () => terminar({ criadas: 2, falhas: 0 }));
    expect(await screen.findByText("2 obras importadas.")).toBeTruthy();
  });
});

describe("a porta no primeiro uso", () => {
  it("o cartão oferece trazer a lista", () => {
    const aoImportar = jest.fn();
    render(
      <ProvedorDeTema>
        <PrimeiroUso aoAdicionar={jest.fn()} aoImportar={aoImportar} />
      </ProvedorDeTema>
    );
    fireEvent.press(screen.getByText("Trazer minha lista do AniList"));
    expect(aoImportar).toHaveBeenCalled();
  });
});
