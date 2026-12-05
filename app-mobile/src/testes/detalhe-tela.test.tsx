import { fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { Alert, Linking, StyleSheet, type AlertButton } from "react-native";

import { IconeLapis } from "@/componentes/Icones";
import { ProvedorDeTema } from "@/design/tema";
import { ALTURA_DO_CONTROLE } from "@/design/tokens";
import type { Obra } from "@/recursos/estante/repositorio";

// ---------- o detalhe leva à edição e abre o link (ADR 0034) ----------
const mockEmpurrar = jest.fn();
const mockVoltar = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockEmpurrar, back: mockVoltar }),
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
  apagar: jest.fn(),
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
  // Medidos na prévia com 43: um ponto abaixo do alvo. Agora têm o piso do
  // controle (Passo 16t, ADR 0070).
  it("arquivar e apagar têm a altura do controle", async () => {
    await abrir();
    for (const nome of ["Arquivar obra", "Apagar obra"]) {
      const botao = screen.getByRole("button", { name: nome });
      expect(StyleSheet.flatten(botao.props.style).minHeight).toBe(ALTURA_DO_CONTROLE);
    }
  });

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

// ---------- a leitura que falhou não vira "a obra sumiu" (ADR 0063) ----------
// No APK de 04/12, a conexão do aparelho morreu e a Obra dizia "não está
// mais na estante" de uma obra que estava lá.
describe("a obra que não pôde ser lida", () => {
  const montar = () =>
    render(
      <ProvedorDeTema>
        <Detalhe />
      </ProvedorDeTema>
    );

  test("diz que não pôde ler, e não que a obra saiu da estante", async () => {
    mockRepo.porId.mockRejectedValueOnce(new Error("Access to closed resource"));
    montar();
    expect(
      await screen.findByText("Não foi possível ler esta obra no aparelho agora.")
    ).toBeTruthy();
    expect(screen.queryByText("Esta obra não está mais na estante deste aparelho.")).toBeNull();
  });

  test("o Tentar de novo lê outra vez e mostra a obra", async () => {
    mockRepo.porId.mockRejectedValueOnce(new Error("Access to closed resource"));
    montar();
    await screen.findByText("Não foi possível ler esta obra no aparelho agora.");
    mockRepo.porId.mockResolvedValueOnce(obra());
    fireEvent.press(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(await screen.findByText("Editar a obra")).toBeTruthy();
    expect(screen.queryByText("Não foi possível ler esta obra no aparelho agora.")).toBeNull();
  });

  test("a obra que de fato sumiu continua com a frase dela", async () => {
    mockRepo.porId.mockResolvedValueOnce(null);
    montar();
    expect(
      await screen.findByText("Esta obra não está mais na estante deste aparelho.")
    ).toBeTruthy();
  });
});

// ---------- apagar só volta quando apagou ----------
// Antes a tela voltava mesmo com a exclusão recusada: o aviso do erro
// sumia junto, e a obra que continuava lá parecia apagada.
describe("apagar a obra", () => {
  const confirmar = () => {
    const alerta = jest.spyOn(Alert, "alert");
    fireEvent.press(screen.getByText("Apagar obra"));
    const botoes = alerta.mock.calls[0]?.[2] as AlertButton[];
    botoes.find((b) => b.text === "Apagar")?.onPress?.();
  };

  test("apagou: volta", async () => {
    await abrir();
    mockRepo.apagar.mockResolvedValueOnce(undefined);
    mockRepo.porId.mockResolvedValue(null);
    confirmar();
    await waitFor(() => expect(mockVoltar).toHaveBeenCalledTimes(1));
  });

  test("não apagou: fica na tela, com o erro à vista", async () => {
    await abrir();
    mockRepo.apagar.mockRejectedValueOnce(new Error("disco cheio"));
    confirmar();
    expect(
      await screen.findByText("Não foi possível salvar a alteração. Tente de novo.")
    ).toBeTruthy();
    expect(mockVoltar).not.toHaveBeenCalled();
  });
});
