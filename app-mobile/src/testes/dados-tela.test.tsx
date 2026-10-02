import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Platform } from "react-native";

import { ProvedorDeTema } from "@/design/tema";

// ---------- a tela Dados e backup (Passo 12f, ADR 0042) ----------
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
  useFocusEffect: (efeito: () => void | (() => void)) =>
    jest.requireActual<typeof import("react")>("react").useEffect(efeito, [efeito]),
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
jest.mock("@/dados/useUserId", () => ({ useUserId: () => "ana" }));

type ObraDeMentira = { name: string };
let mockObras: ObraDeMentira[] = [];
jest.mock("@/recursos/estante/contexto", () => ({
  obterRepositorio: async () => ({ todas: async () => mockObras }),
}));
const mockEntregar = jest.fn();
jest.mock("@/recursos/backup/entregar", () => ({
  entregarArquivo: (nome: string, texto: string) => mockEntregar(nome, texto),
}));
const mockMarcar = jest.fn();
jest.mock("@/recursos/conquistas/contagens", () => ({
  marcarBackup: (u: string) => mockMarcar(u),
}));
const mockAviso = jest.fn();
jest.mock("@/seguranca/logger", () => ({
  registrar: { erro: jest.fn(), aviso: (...a: unknown[]) => mockAviso(...a), info: jest.fn() },
}));

const Dados = (jest.requireActual("../../app/dados") as { default: () => React.ReactElement })
  .default;

// Uma obra completa o bastante para virar linha de backup.
const obra = (name: string) => ({
  name,
  link: null,
  chapter: 3,
  status: "lendo",
  favorite: false,
  rating: null,
  coverUrl: null,
  tags: [],
  lastChapter: null,
  primeiroCapitulo: null,
  serie: null,
  pubStatus: null,
  tipo: "manga",
  temporada: null,
  volumes: [],
  releituras: [],
  finalizacoes: [],
  resenha: null,
  resenhaSpoiler: false,
  nota: null,
});

async function montar() {
  render(
    <ProvedorDeTema>
      <Dados />
    </ProvedorDeTema>
  );
  await waitFor(() => expect(screen.getByText(/neste aparelho|está vazia/)).toBeTruthy());
}

// O primeiro render paga a transformação dos módulos com o cache frio (ver
// perfil-tela.test.tsx); o aquecimento fica fora do prazo dos testes.
beforeAll(async () => {
  const { unmount } = render(
    <ProvedorDeTema>
      <Dados />
    </ProvedorDeTema>
  );
  await waitFor(() => expect(screen.getByText(/neste aparelho|está vazia/)).toBeTruthy());
  unmount();
}, 30_000);

beforeEach(() => {
  jest.clearAllMocks();
  mockObras = [obra("Berserk"), obra("Vagabond")];
  mockEntregar.mockResolvedValue("salvo");
  mockMarcar.mockResolvedValue(undefined);
});

const exportar = () => screen.getByRole("button", { name: "Exportar a estante" });

it("diz quantas obras saem, e avisa que as anotações privadas vão junto", async () => {
  await montar();
  expect(screen.getByText("2 obras neste aparelho.")).toBeTruthy();
  expect(screen.getByText("O arquivo leva as suas anotações privadas, em texto.")).toBeTruthy();
});

it("uma obra, no singular; nenhuma, a estante vazia", async () => {
  mockObras = [obra("Berserk")];
  await montar();
  expect(screen.getByText("1 obra neste aparelho.")).toBeTruthy();
});

it("salvo: diz quantas saíram e abre a Precavido", async () => {
  await montar();
  await act(async () => {
    fireEvent.press(exportar());
  });
  const [nome, texto] = mockEntregar.mock.calls[0] as [string, string];
  expect(nome).toMatch(/^estanty-\d{4}-\d{2}-\d{2}\.json$/);
  expect(JSON.parse(texto)).toMatchObject({ app: "Estanty", total: 2 });
  await waitFor(() => expect(screen.getByText("Exportadas 2 obras.")).toBeTruthy());
  expect(mockMarcar).toHaveBeenCalledWith("ana");
});

it("desistiu: nada foi salvo, e a Precavido fica fechada", async () => {
  mockEntregar.mockResolvedValueOnce("cancelado");
  await montar();
  await act(async () => {
    fireEvent.press(exportar());
  });
  await waitFor(() =>
    expect(screen.getByText("Nada foi salvo: o arquivo não saiu do aparelho.")).toBeTruthy()
  );
  expect(mockMarcar).not.toHaveBeenCalled();
});

it("estante vazia: a frase da web, sem abrir nada", async () => {
  mockObras = [];
  await montar();
  expect(screen.getByText("A estante deste aparelho está vazia.")).toBeTruthy();
  await act(async () => {
    fireEvent.press(exportar());
  });
  await waitFor(() => expect(screen.getByRole("alert")).toBeTruthy());
  expect(screen.getByText("Nada para exportar ainda.")).toBeTruthy();
  expect(mockEntregar).not.toHaveBeenCalled();
});

it("a falha diz que nada foi salvo, e o botão volta", async () => {
  mockEntregar.mockRejectedValueOnce(new Error("disco cheio"));
  await montar();
  await act(async () => {
    fireEvent.press(exportar());
  });
  await waitFor(() =>
    expect(screen.getByText("Não deu para exportar agora. Nada foi salvo.")).toBeTruthy()
  );
  expect(mockAviso).toHaveBeenCalledWith("não deu para exportar a estante", expect.any(Error));
  expect(exportar().props.accessibilityState).toEqual({ disabled: false });
});

it("um arquivo por vez", async () => {
  let soltar: (v: string) => void = () => {};
  mockEntregar.mockImplementationOnce(
    () =>
      new Promise<string>((r) => {
        soltar = r;
      })
  );
  await montar();
  fireEvent.press(exportar());
  await waitFor(() => expect(mockEntregar).toHaveBeenCalledTimes(1));
  expect(screen.getByLabelText("Exportando")).toBeTruthy();
  // o segundo toque, com a folha ainda aberta, não manda outro arquivo
  fireEvent.press(screen.getByLabelText("Exportando"));
  await act(async () => {
    soltar("salvo");
  });
  expect(mockEntregar).toHaveBeenCalledTimes(1);
  await waitFor(() => expect(screen.getByText("Exportadas 2 obras.")).toBeTruthy());
  // e o próximo vale
  await act(async () => {
    fireEvent.press(exportar());
  });
  expect(mockEntregar).toHaveBeenCalledTimes(2);
});

it("a frase de onde o arquivo vai é a do sistema", async () => {
  jest.replaceProperty(Platform, "OS", "android");
  await montar();
  expect(screen.getByText("Você escolhe a pasta onde o arquivo fica.")).toBeTruthy();
});

it("no iOS, a folha", async () => {
  jest.replaceProperty(Platform, "OS", "ios");
  await montar();
  expect(screen.getByText(/^Abre a folha do sistema/)).toBeTruthy();
});
