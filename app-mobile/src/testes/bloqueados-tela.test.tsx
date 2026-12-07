import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import { ProvedorDeTema } from "@/design/tema";
import { sumiu } from "@/testes/esperar";

// ---------- a tela Bloqueados (Passo 12j, ADR 0046) ----------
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
const mockListar = jest.fn();
const mockApagar = jest.fn();
jest.mock("@/recursos/bloqueios/contexto", () => ({
  fonteDosBloqueios: () => ({
    listar: (...a: unknown[]) => mockListar(...a),
    desbloquear: (...a: unknown[]) => mockApagar(...a),
  }),
}));
const mockAviso = jest.fn();
jest.mock("@/seguranca/logger", () => ({
  registrar: { erro: jest.fn(), aviso: (...a: unknown[]) => mockAviso(...a), info: jest.fn() },
}));

const Bloqueados = (
  jest.requireActual("../../app/bloqueados") as { default: () => React.ReactElement }
).default;

const UM = "11111111-aaaa-4aaa-8aaa-111111111111";
const DOIS = "22222222-bbbb-4bbb-8bbb-222222222222";
const linhas = [
  { bloqueado: UM, created_at: "2026-09-30T15:00:00.000Z" },
  { bloqueado: DOIS, created_at: "2026-08-01T15:00:00.000Z" },
];

// A pergunta é a `Confirmacao` do app: o título é um cabeçalho e os
// botões são botões de verdade na tela.
const PERGUNTA = "Desbloquear esta pessoa?";
const perguntou = () => screen.queryByRole("header", { name: PERGUNTA }) !== null;
// O botão da confirmação é o último com o nome: o da linha vem antes.
const doCartao = (texto: string) => screen.getAllByRole("button", { name: texto }).at(-1)!;
const tocarNoAlerta = (texto: string) => fireEvent.press(doCartao(texto));

async function montar() {
  render(
    <ProvedorDeTema>
      <Bloqueados />
    </ProvedorDeTema>
  );
  await waitFor(() => sumiu(screen.queryByLabelText("Carregando os bloqueios")));
}

beforeAll(async () => {
  mockListar.mockResolvedValue({ data: [], error: null });
  const { unmount } = render(
    <ProvedorDeTema>
      <Bloqueados />
    </ProvedorDeTema>
  );
  await waitFor(() => expect(screen.getByText("Você não bloqueou ninguém.")).toBeTruthy());
  unmount();
}, 30_000);

beforeEach(() => {
  jest.clearAllMocks();
  mockListar.mockResolvedValue({ data: linhas, error: null });
  mockApagar.mockResolvedValue({ data: [{ bloqueado: UM }], error: null });
});

const desbloquearDe = (prefixo: string) =>
  screen.getByRole("button", { name: new RegExp(`^Desbloquear id ${prefixo}`) });

it("lista quem foi bloqueado, pelo começo do id e o dia, da conta aberta", async () => {
  await montar();
  expect(mockListar).toHaveBeenCalledWith("ana");
  expect(screen.getAllByText("Pessoa bloqueada")).toHaveLength(2);
  expect(screen.getByText(/^id 11111111… · desde \d{2}\/09\/2026$/)).toBeTruthy();
  expect(screen.getByText(/^id 22222222…/)).toBeTruthy();
});

it("ninguém bloqueado: a frase diz", async () => {
  mockListar.mockResolvedValueOnce({ data: [], error: null });
  await montar();
  expect(screen.getByText("Você não bloqueou ninguém.")).toBeTruthy();
});

it("a leitura que falha diz o porquê, vai ao registro e deixa tentar de novo", async () => {
  mockListar.mockResolvedValueOnce({ data: null, error: { message: "Failed to fetch" } });
  render(
    <ProvedorDeTema>
      <Bloqueados />
    </ProvedorDeTema>
  );
  await waitFor(() =>
    expect(screen.getByRole("alert").props.children).toBe(
      "Sem conexão: não deu para ler quem você bloqueou."
    )
  );
  expect(mockAviso).toHaveBeenCalledWith("não deu para ler os bloqueios", expect.any(Error));
  await act(async () => {
    fireEvent.press(screen.getByRole("button", { name: "Tentar de novo" }));
  });
  await waitFor(() => expect(screen.getAllByText("Pessoa bloqueada")).toHaveLength(2));
});

it("desbloquear pergunta antes; cancelar não manda nada", async () => {
  await montar();
  fireEvent.press(desbloquearDe("11111111"));
  expect(perguntou()).toBe(true);
  expect(screen.getByText(/bloquear de novo, por enquanto, só pela web/)).toBeTruthy();
  tocarNoAlerta("Cancelar");
  expect(perguntou()).toBe(false);
  expect(mockApagar).not.toHaveBeenCalled();
});

it("confirmado: desbloqueia pela conta aberta, tira da lista e diz o que acontece", async () => {
  await montar();
  fireEvent.press(desbloquearDe("11111111"));
  await act(async () => {
    tocarNoAlerta("Desbloquear");
  });
  expect(mockApagar).toHaveBeenCalledWith("ana", UM);
  await waitFor(() =>
    expect(
      screen.getByText("Desbloqueada. Vocês voltam a se ver; a amizade e o seguir não voltam.")
    ).toBeTruthy()
  );
  expect(screen.getAllByText("Pessoa bloqueada")).toHaveLength(1);
  expect(screen.queryByText(/^id 11111111/)).toBeNull();
});

it("já desbloqueada em outro lugar: sai da lista com a frase certa", async () => {
  mockApagar.mockResolvedValueOnce({ data: [], error: null });
  await montar();
  fireEvent.press(desbloquearDe("22222222"));
  await act(async () => {
    tocarNoAlerta("Desbloquear");
  });
  await waitFor(() =>
    expect(screen.getByText("Essa pessoa já não estava bloqueada.")).toBeTruthy()
  );
  expect(screen.queryByText(/^id 22222222/)).toBeNull();
});

it("a falha deixa a pessoa na lista, diz o porquê e o botão volta", async () => {
  mockApagar.mockResolvedValueOnce({ data: null, error: { code: "42501" } });
  await montar();
  fireEvent.press(desbloquearDe("11111111"));
  await act(async () => {
    tocarNoAlerta("Desbloquear");
  });
  await waitFor(() =>
    expect(screen.getByRole("alert").props.children).toBe(
      "Não deu para desbloquear. Tente de novo."
    )
  );
  expect(screen.getByText(/^id 11111111/)).toBeTruthy();
  expect(desbloquearDe("11111111").props.accessibilityState).toEqual({ disabled: false });
  expect(mockAviso).toHaveBeenCalledWith("não deu para desbloquear", expect.any(Error));
});

it("um desbloqueio por vez: o segundo toque no alerta não manda outro pedido", async () => {
  let soltar: (v: unknown) => void = () => {};
  mockApagar.mockImplementationOnce(
    () =>
      new Promise((r) => {
        soltar = r;
      })
  );
  await montar();
  fireEvent.press(desbloquearDe("11111111"));
  // O mesmo botão, tocado duas vezes antes de a tela redesenhar.
  const sim = doCartao("Desbloquear");
  await act(async () => {
    fireEvent.press(sim);
    fireEvent.press(sim);
  });
  expect(mockApagar).toHaveBeenCalledTimes(1);
  expect(screen.getByText("Desbloqueando…")).toBeTruthy();
  // e, com um em curso, outra pergunta nem abre
  fireEvent.press(desbloquearDe("22222222"));
  expect(perguntou()).toBe(false);
  await act(async () => {
    soltar({ data: [{ bloqueado: UM }], error: null });
  });
  await waitFor(() => sumiu(screen.queryByText("Desbloqueando…")));
  fireEvent.press(desbloquearDe("22222222"));
  expect(perguntou()).toBe(true);
});
