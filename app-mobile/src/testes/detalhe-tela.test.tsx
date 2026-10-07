import { fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { Linking } from "react-native";

import { IconeLapis } from "@/componentes/Icones";
import { ProvedorDeTema } from "@/design/tema";
import type { Obra } from "@/recursos/estante/repositorio";

// ---------- o detalhe leva à edição e abre o link (ADR 0034) ----------
const mockEmpurrar = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockEmpurrar, back: jest.fn() }),
  useLocalSearchParams: () => ({ id: "o1" }),
  useFocusEffect: (efeito: () => void) => {
    (jest.requireActual("react") as typeof import("react")).useEffect(efeito, []);
  },
  Stack: { Screen: () => null },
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
const mockRepo = {
  porId: jest.fn(),
  leituras: { todasDaObra: jest.fn(async () => []) },
};
jest.mock("@/recursos/estante/contexto", () => ({ obterRepositorio: async () => mockRepo }));

const obra = (campos: Partial<Obra> = {}): Obra =>
  ({
    id: "o1",
    name: "Berserk",
    chapter: 10,
    lastChapter: 380,
    status: "lendo",
    tipo: "manga",
    coverUrl: null,
    favorite: false,
    rating: null,
    tags: [],
    serie: null,
    primeiroCapitulo: null,
    releituras: [],
    finalizacoes: [],
    criadaEm: null,
    resenha: null,
    resenhaSpoiler: false,
    nota: null,
    notaPublica: false,
    volumes: [],
    temporada: null,
    midiaId: null,
    pubStatus: null,
    link: null,
    atualizadaEm: 1,
    ...campos,
  }) as Obra;

const Detalhe = (jest.requireActual("../../app/obra/[id]") as { default: () => React.ReactElement })
  .default;

async function abrir(campos: Partial<Obra> = {}) {
  mockRepo.porId.mockResolvedValue(obra(campos));
  render(
    <ProvedorDeTema>
      <Detalhe />
    </ProvedorDeTema>
  );
  await screen.findByText("Editar a obra");
}

beforeEach(() => jest.clearAllMocks());

describe("o detalhe", () => {
  it("o botão leva à tela de editar a obra", async () => {
    await abrir();
    // o lápis do "Editar" do site, e não o ✎ (Passo 16d, ADR 0059)
    const botao = screen.getByRole("button", { name: /Editar a obra/ });
    expect(within(botao).UNSAFE_getAllByType(IconeLapis)).toHaveLength(1);
    fireEvent.press(screen.getByText("Editar a obra"));
    expect(mockEmpurrar).toHaveBeenCalledWith({ pathname: "/obra/editar", params: { id: "o1" } });
  });

  it("link que é endereço abre, com o nome do site", async () => {
    const abrirUrl = jest.spyOn(Linking, "openURL").mockResolvedValue(true);
    await abrir({ link: "mangadex.org/title/abc" });
    fireEvent.press(screen.getByLabelText("Abrir mangadex.org, onde você acompanha"));
    expect(abrirUrl).toHaveBeenCalledWith("https://mangadex.org/title/abc");
  });

  it("link que não abre vira aviso, e não some calado", async () => {
    jest.spyOn(Linking, "openURL").mockRejectedValue(new Error("sem app"));
    await abrir({ link: "https://www.crunchyroll.com/x", tipo: "anime" });
    expect(screen.getByText(/Ver ↗/)).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Abrir crunchyroll.com, onde você acompanha"));
    expect(await screen.findByText("Não foi possível abrir o link.")).toBeTruthy();
  });

  it("texto livre é mostrado, e nunca aberto", async () => {
    const abrirUrl = jest.spyOn(Linking, "openURL");
    await abrir({ link: "a banca da esquina" });
    expect(screen.getByText("Onde: a banca da esquina")).toBeTruthy();
    expect(screen.queryByText(/Ler ↗/)).toBeNull();
    await waitFor(() => expect(abrirUrl).not.toHaveBeenCalled());
  });
});
