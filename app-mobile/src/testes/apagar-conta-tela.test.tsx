import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import { ProvedorDeTema } from "@/design/tema";

// ---------- a exclusão leva a cópia pelo próprio app (Passo 12h, ADR 0044) ----------
// Só o passo "Leve uma cópia antes": antes ele mandava para o site; agora
// é o mesmo "Exportar todos os meus dados" da tela Dados e backup.
jest.mock("expo-haptics", () => ({
  selectionAsync: jest.fn(),
  notificationAsync: jest.fn(),
  NotificationFeedbackType: { Warning: "warning", Success: "success" },
}));
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn() }),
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
jest.mock("@/dados/useSessao", () => ({
  useSessao: () => ({ userId: "ana", email: "ana@exemplo.invalid", pronto: true }),
}));
jest.mock("@/recursos/auth/contexto", () => ({
  clienteDeAuth: jest.fn(),
  clienteDeExclusao: jest.fn(),
  faxinaDaConta: jest.fn(),
  faxinaDeSaida: jest.fn(),
}));
jest.mock("@/recursos/auth/servico", () => ({
  apagarConta: jest.fn(),
  limparAConta: jest.fn(),
  reautenticar: jest.fn(),
  sair: jest.fn(),
}));
jest.mock("@/recursos/estante/contexto", () => ({
  obterRepositorio: async () => ({
    todas: async () => [{ id: "1" }],
    leituras: { desde: async () => [] },
  }),
}));
// O componente de verdade é testado em exportar-meus-dados.test.tsx; aqui,
// um de mentira que diz quem o montou e deixa "salvar" a cópia.
const mockMontado = jest.fn();
jest.mock("@/componentes/ExportarMeusDados", () => ({
  ExportarMeusDados: (props: { userId: string; aoSalvar?: () => void }) => {
    const { Pressable, Text } = jest.requireActual<typeof import("react-native")>("react-native");
    mockMontado(props.userId);
    return (
      <Pressable accessibilityRole="button" onPress={() => props.aoSalvar?.()}>
        <Text>salvar a cópia de mentira</Text>
      </Pressable>
    );
  },
}));

const ApagarConta = (
  jest.requireActual("../../app/apagar-conta") as { default: () => React.ReactElement }
).default;

async function irAteACopia() {
  render(
    <ProvedorDeTema>
      <ApagarConta />
    </ProvedorDeTema>
  );
  await waitFor(() => expect(screen.getByText("obra")).toBeTruthy());
  await act(async () => {
    fireEvent.press(screen.getByRole("button", { name: "Continuar" }));
  });
  expect(screen.getByText("Leve uma cópia antes")).toBeTruthy();
}

beforeAll(async () => {
  const { unmount } = render(
    <ProvedorDeTema>
      <ApagarConta />
    </ProvedorDeTema>
  );
  await waitFor(() => expect(screen.getByText("obra")).toBeTruthy());
  unmount();
}, 30_000);

beforeEach(() => jest.clearAllMocks());

it("a cópia sai pelo app, para a conta aberta, e o site não aparece mais", async () => {
  await irAteACopia();
  expect(mockMontado).toHaveBeenCalledWith("ana");
  expect(screen.queryByText("Abrir o site para exportar")).toBeNull();
  expect(screen.queryByText(/O app ainda não exporta/)).toBeNull();
  expect(screen.getByRole("button", { name: "Já tenho a cópia, continuar" })).toBeTruthy();
});

it("sem a cópia salva, continuar é o botão discreto, e ele segue", async () => {
  await irAteACopia();
  await act(async () => {
    fireEvent.press(screen.getByRole("button", { name: "Já tenho a cópia, continuar" }));
  });
  expect(screen.getByText("Confirme que é você")).toBeTruthy();
});

it("com a cópia salva, o continuar vira o principal", async () => {
  await irAteACopia();
  await act(async () => {
    fireEvent.press(screen.getByRole("button", { name: "salvar a cópia de mentira" }));
  });
  expect(screen.queryByRole("button", { name: "Já tenho a cópia, continuar" })).toBeNull();
  await act(async () => {
    fireEvent.press(screen.getByRole("button", { name: "Continuar" }));
  });
  expect(screen.getByText("Confirme que é você")).toBeTruthy();
});

// ---------- o botão de apagar, ocupado (Passo 14c, ADR 0050) ----------
it("apagando, o botão continua dizendo o que é, e diz que está ocupado", async () => {
  const servico = jest.requireMock<{ reautenticar: jest.Mock; apagarConta: jest.Mock }>(
    "@/recursos/auth/servico"
  );
  servico.reautenticar.mockResolvedValue({ erro: null });
  servico.apagarConta.mockReturnValue(new Promise(() => {}));
  await irAteACopia();
  await act(async () => {
    fireEvent.press(screen.getByRole("button", { name: "Já tenho a cópia, continuar" }));
  });
  fireEvent.changeText(screen.getByLabelText("Sua senha"), "segredo123");
  await act(async () => {
    fireEvent.press(screen.getByRole("button", { name: "Conferir" }));
  });
  fireEvent.changeText(
    screen.getByLabelText("Digite o e-mail da conta para confirmar"),
    "ana@exemplo.invalid"
  );
  await act(async () => {
    fireEvent.press(screen.getByRole("button", { name: "Apagar a minha conta" }));
  });
  expect(servico.apagarConta).toHaveBeenCalledTimes(1);
  expect(
    screen.getByRole("button", { name: "Apagar a minha conta", busy: true, disabled: true })
  ).toBeTruthy();
});

// ---------- a trava é uma referência (Passo 14c, ADR 0050) ----------
async function irAteConfirmar() {
  const servico = jest.requireMock<{ reautenticar: jest.Mock; apagarConta: jest.Mock }>(
    "@/recursos/auth/servico"
  );
  servico.reautenticar.mockResolvedValue({ erro: null });
  await irAteACopia();
  await act(async () => {
    fireEvent.press(screen.getByRole("button", { name: "Já tenho a cópia, continuar" }));
  });
  fireEvent.changeText(screen.getByLabelText("Sua senha"), "segredo123");
  const conferir = screen.getByRole("button", { name: "Conferir" });
  await act(async () => {
    fireEvent.press(conferir);
    fireEvent.press(conferir);
  });
  expect(servico.reautenticar).toHaveBeenCalledTimes(1);
  fireEvent.changeText(
    screen.getByLabelText("Digite o e-mail da conta para confirmar"),
    "ana@exemplo.invalid"
  );
  return servico;
}

it("dois toques em apagar, antes de a tela redesenhar, mandam um pedido só", async () => {
  const servico = await irAteConfirmar();
  servico.apagarConta.mockReturnValue(new Promise(() => {}));
  const apagar = screen.getByRole("button", { name: "Apagar a minha conta" });
  await act(async () => {
    fireEvent.press(apagar);
    fireEvent.press(apagar);
  });
  expect(servico.apagarConta).toHaveBeenCalledTimes(1);
});

it("depois de uma falha, a trava solta e dá para tentar de novo", async () => {
  const servico = await irAteConfirmar();
  servico.apagarConta.mockResolvedValue({ estado: "erro", mensagem: "Sem conexão." });
  await act(async () => {
    fireEvent.press(screen.getByRole("button", { name: "Apagar a minha conta" }));
  });
  expect(screen.getByText("Sem conexão.")).toBeTruthy();
  await act(async () => {
    fireEvent.press(screen.getByRole("button", { name: "Apagar a minha conta" }));
  });
  expect(servico.apagarConta).toHaveBeenCalledTimes(2);
});
