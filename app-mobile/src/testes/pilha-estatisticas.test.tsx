import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import { ProvedorDeTema } from "@/design/tema";
import type { Obra } from "@/recursos/estante/repositorio";

// ---------- a Pilha leva às Estatísticas (Passo 12a, ADR 0037) ----------
// Só o caminho novo: os cartões da Pilha têm testes próprios
// (`CartoesDaPilha`), e o resto da tela é a montagem deles.
const mockPush = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn() }),
  useFocusEffect: (efeito: () => void | (() => void)) =>
    jest.requireActual<typeof import("react")>("react").useEffect(efeito, [efeito]),
}));
jest.mock("expo-haptics", () => ({ selectionAsync: jest.fn() }));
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

let mockObras: Obra[] = [];
jest.mock("@/recursos/estante/contexto", () => ({
  obterRepositorio: async () => ({
    todas: async () => mockObras,
    listar: async () => [],
    leituras: { desde: async () => [], recentes: async () => [] },
  }),
}));
jest.mock("@/recursos/estante/avisos", () => ({ ouvirEstante: () => () => {} }));
jest.mock("@/recursos/leituras/contexto", () => ({ recarregarHistoria: async () => null }));
jest.mock("@/recursos/sessao/contexto", () => ({
  obterRepositorioDaSessao: async () => ({ ler: async () => ({ sessao: null }) }),
}));
jest.mock("@/sync/contexto", () => ({
  obterFila: async () => ({ diagnostico: async () => ({ pendentes: 0, quarentena: 0 }) }),
}));

const Pilha = (
  jest.requireActual("../../app/(abas)/index") as { default: () => React.ReactElement }
).default;

const obra: Obra = {
  id: "o1",
  name: "Berserk",
  chapter: 10,
  lastChapter: null,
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
  atualizadaEm: 0,
};

const montar = () =>
  render(
    <ProvedorDeTema>
      <Pilha />
    </ProvedorDeTema>
  );

beforeEach(() => {
  jest.clearAllMocks();
});

it("com estante, o caminho para as estatísticas aparece e leva até elas", async () => {
  mockObras = [obra];
  montar();
  // antes de a estante ser lida, nada: ainda não se sabe se há o que contar
  expect(screen.queryByText("Ver estatísticas →")).toBeNull();
  fireEvent.press(await screen.findByText("Ver estatísticas →"));
  expect(mockPush).toHaveBeenCalledWith("/estatisticas");
});

it("no primeiro uso, não: não há o que contar", async () => {
  mockObras = [];
  montar();
  await waitFor(() => expect(screen.getByText(/Trazer minha lista do AniList/)).toBeTruthy());
  expect(screen.queryByText("Ver estatísticas →")).toBeNull();
});
