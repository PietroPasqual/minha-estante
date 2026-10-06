import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import { ProvedorDeTema } from "@/design/tema";

// ---------- a Conta leva às telas da conta ----------
// Até o 12c a Conta não tinha teste próprio: as telas que ela abre tinham.
// Este confere só os caminhos — que cada botão abre a tela que diz abrir.
const mockPush = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush, replace: jest.fn(), back: jest.fn() }),
  useFocusEffect: (efeito: () => void | (() => void)) =>
    jest.requireActual<typeof import("react")>("react").useEffect(efeito, [efeito]),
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
jest.mock("expo-haptics", () => ({ selectionAsync: jest.fn() }));
jest.mock("@/dados/useSessao", () => ({
  useSessao: () => ({ userId: "ana", email: "ana@exemplo.invalid", pronto: true }),
}));
jest.mock("@/recursos/auth/contexto", () => ({
  clienteDeAuth: jest.fn(),
  faxinaDeSaida: jest.fn(),
}));
jest.mock("@/recursos/auth/servico", () => ({
  avisoDePendencias: () => null,
  sair: jest.fn(),
}));
jest.mock("@/sync/contexto", () => ({
  obterFila: async () => ({ diagnostico: async () => ({}) }),
}));
jest.mock("@/seguranca/logger", () => ({
  registrar: { erro: jest.fn(), aviso: jest.fn(), info: jest.fn() },
}));

const Conta = (jest.requireActual("../../app/conta") as { default: () => React.ReactElement })
  .default;

beforeEach(() => jest.clearAllMocks());

it.each([
  ["Nível, título e insígnias", "/perfil"],
  ["Quem vê o seu perfil e a sua estante", "/privacidade"],
  ["Bloqueados", "/bloqueados"],
  ["Estante pública (link só de leitura)", "/compartilhar"],
  ["Importar lista do AniList", "/importar"],
  ["Dados e backup", "/dados"],
  ["Aparência", "/aparencia"],
  ["Versão, termos, privacidade e suporte", "/sobre"],
])("%s abre %s", async (rotulo, rota) => {
  render(
    <ProvedorDeTema>
      <Conta />
    </ProvedorDeTema>
  );
  await waitFor(() => expect(screen.getByText(rotulo)).toBeTruthy());
  fireEvent.press(screen.getByText(rotulo));
  expect(mockPush).toHaveBeenCalledWith(rota);
});
