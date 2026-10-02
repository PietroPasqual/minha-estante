import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import { ProvedorDeTema } from "@/design/tema";

// ---------- a tela de Privacidade (Passo 12d, ADR 0040) ----------
const mockPush = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn() }),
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

let mockLinha: Record<string, unknown> | null = null;
let mockSemRede = false;
const mockLer = jest.fn();
const mockGravar = jest.fn();
jest.mock("@/recursos/perfil/contexto", () => ({
  fonteDoPerfil: () => ({
    ler: (u: string, c: string) => mockLer(u, c),
    gravar: (u: string, campos: object, c: string) => mockGravar(u, campos, c),
    totais: jest.fn(),
  }),
}));

const mockAviso = jest.fn();
jest.mock("@/seguranca/logger", () => ({
  registrar: { erro: jest.fn(), aviso: (...a: unknown[]) => mockAviso(...a), info: jest.fn() },
}));

const Privacidade = (
  jest.requireActual("../../app/privacidade") as { default: () => React.ReactElement }
).default;

const LINHA = {
  user_id: "ana",
  visibilidade: "amigos",
  estante_visivel: "amigos",
  mostrar_nivel: true,
};
const COLUNAS = "user_id,visibilidade,estante_visivel,mostrar_nivel";

async function montar() {
  render(
    <ProvedorDeTema>
      <Privacidade />
    </ProvedorDeTema>
  );
  await waitFor(() => expect(screen.queryByLabelText("Carregando")).toBeNull());
}

// O primeiro render paga a transformação dos módulos com o cache frio (ver
// perfil-tela.test.tsx); o aquecimento fica fora do prazo dos testes.
beforeAll(async () => {
  mockLer.mockResolvedValue({ data: null, error: null });
  const { unmount } = render(
    <ProvedorDeTema>
      <Privacidade />
    </ProvedorDeTema>
  );
  await waitFor(() => expect(screen.queryByLabelText("Carregando")).toBeNull());
  unmount();
}, 30_000);

beforeEach(() => {
  jest.clearAllMocks();
  mockLinha = { ...LINHA };
  mockSemRede = false;
  mockLer.mockImplementation(async () => {
    if (mockSemRede) throw new TypeError("Network request failed");
    return { data: mockLinha, error: null };
  });
  mockGravar.mockImplementation(async (_u: string, campos: object) => {
    mockLinha = { ...(mockLinha ?? {}), ...campos };
    return { data: mockLinha, error: null };
  });
});

const chip = (nome: string) => screen.getByRole("button", { name: nome });
const marcado = (nome: string) => chip(nome).props.accessibilityState?.selected;

describe("o que está valendo", () => {
  it("lê só do servidor, e marca o gravado", async () => {
    await montar();
    expect(mockLer).toHaveBeenCalledWith("ana", COLUNAS);
    expect(marcado("Quem vê seu perfil: Amigos")).toBe(true);
    expect(marcado("Quem vê seu perfil: Qualquer pessoa")).toBe(false);
    expect(marcado("Quem vê sua estante: Amigos")).toBe(true);
    expect(screen.getByRole("switch").props.value).toBe(true);
  });

  it("quem vê o quê, em palavras, com as regras da web", async () => {
    await montar();
    expect(screen.getByText(/vê o perfil e a estante\.$/)).toBeTruthy();
    expect(screen.getByText(/vê o perfil; a estante, não\.$/)).toBeTruthy();
    expect(screen.getByText(/não vê nem o perfil nem a estante\.$/)).toBeTruthy();
    expect(screen.queryByText(/sugerido a quem lê/)).toBeNull();
    expect(screen.queryByText(/link público da estante é separado/)).toBeNull();
  });

  it("os dois públicos: a tela diz que você pode ser sugerido a estranhos", async () => {
    mockLinha = { ...LINHA, visibilidade: "publico", estante_visivel: "publico" };
    await montar();
    expect(screen.getByText(/pode ser sugerido a quem lê as mesmas obras/)).toBeTruthy();
  });

  it("a estante só sua: o link público é outra porta, e a tela leva até ele", async () => {
    mockLinha = { ...LINHA, estante_visivel: "privado" };
    await montar();
    expect(screen.getByText(/link público da estante é separado disto/)).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "Ver o link público →" }));
    expect(mockPush).toHaveBeenCalledWith("/compartilhar");
    // e um amigo não vê mais a estante
    expect(screen.getAllByText(/vê o perfil; a estante, não\.$/)).toHaveLength(2);
  });
});

describe("mudar", () => {
  it("o perfil: só a coluna tocada, e a tela mostra a resposta", async () => {
    await montar();
    await act(async () => {
      fireEvent.press(chip("Quem vê seu perfil: Só eu"));
    });
    expect(mockGravar).toHaveBeenCalledWith("ana", { visibilidade: "privado" }, COLUNAS);
    await waitFor(() => expect(screen.getByText("Seu perfil agora: Só eu.")).toBeTruthy());
    expect(marcado("Quem vê seu perfil: Só eu")).toBe(true);
    // quem só segue deixa de ver o perfil
    expect(screen.getAllByText(/não vê nem o perfil nem a estante\.$/)).toHaveLength(2);
  });

  it("a estante", async () => {
    await montar();
    await act(async () => {
      fireEvent.press(chip("Quem vê sua estante: Qualquer pessoa"));
    });
    expect(mockGravar).toHaveBeenCalledWith("ana", { estante_visivel: "publico" }, COLUNAS);
    await waitFor(() =>
      expect(screen.getByText("Sua estante agora: Qualquer pessoa.")).toBeTruthy()
    );
  });

  it("o nível", async () => {
    await montar();
    await act(async () => {
      fireEvent(screen.getByRole("switch"), "valueChange", false);
    });
    expect(mockGravar).toHaveBeenCalledWith("ana", { mostrar_nivel: false }, COLUNAS);
    await waitFor(() => expect(screen.getByText("O nível saiu do seu perfil.")).toBeTruthy());
    expect(screen.getByRole("switch").props.value).toBe(false);
    await act(async () => {
      fireEvent(screen.getByRole("switch"), "valueChange", true);
    });
    await waitFor(() => expect(screen.getByText("O nível aparece no seu perfil.")).toBeTruthy());
  });

  it("tocar o que já está marcado não grava", async () => {
    await montar();
    fireEvent.press(chip("Quem vê seu perfil: Amigos"));
    expect(mockGravar).not.toHaveBeenCalled();
  });

  it("um toque por vez: o segundo, durante a gravação, não vale", async () => {
    let soltar: (v: unknown) => void = () => {};
    mockGravar.mockImplementationOnce(
      () =>
        new Promise((r) => {
          soltar = r;
        })
    );
    await montar();
    fireEvent.press(chip("Quem vê seu perfil: Só eu"));
    fireEvent.press(chip("Quem vê sua estante: Só eu"));
    // nem o interruptor do nível, que fica desligado enquanto grava
    fireEvent(screen.getByRole("switch"), "valueChange", false);
    expect(mockGravar).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText("Salvando")).toBeTruthy();
    await act(async () => {
      soltar({ data: { ...LINHA, visibilidade: "privado" }, error: null });
    });
    await waitFor(() => expect(screen.getByText("Seu perfil agora: Só eu.")).toBeTruthy());
  });

  it("o banco que recusa: nada mudou, e a tela continua no que vale", async () => {
    mockGravar.mockResolvedValueOnce({
      data: null,
      error: { code: "23514", message: "check", details: "Failing row" },
    });
    await montar();
    await act(async () => {
      fireEvent.press(chip("Quem vê seu perfil: Só eu"));
    });
    await waitFor(() =>
      expect(screen.getByText("O servidor recusou a mudança. Nada mudou.")).toBeTruthy()
    );
    expect(marcado("Quem vê seu perfil: Amigos")).toBe(true);
    expect(mockAviso).toHaveBeenCalledWith("não deu para salvar a privacidade", expect.anything());
  });

  it("a rede que cai na hora de gravar", async () => {
    mockGravar.mockRejectedValueOnce(new TypeError("Network request failed"));
    await montar();
    await act(async () => {
      fireEvent.press(chip("Quem vê sua estante: Só eu"));
    });
    await waitFor(() =>
      expect(
        screen.getByText(
          "Não foi possível salvar a mudança. Nada mudou: confira a internet e tente de novo."
        )
      ).toBeTruthy()
    );
    expect(marcado("Quem vê sua estante: Amigos")).toBe(true);
  });
});

describe("sem o que mostrar", () => {
  it("sem servidor, a tela diz que não sabe — e tenta de novo quando pedem", async () => {
    mockSemRede = true;
    await montar();
    expect(screen.getByText(/sem conexão, ele não sabe o que está valendo/)).toBeTruthy();
    expect(screen.queryByRole("switch")).toBeNull();
    mockSemRede = false;
    fireEvent.press(screen.getByRole("button", { name: "Tentar de novo" }));
    await waitFor(() => expect(screen.getByRole("switch")).toBeTruthy());
    expect(mockLer).toHaveBeenCalledTimes(2);
  });

  it("a conta sem linha: diz o que vale, e não oferece o que criaria um perfil público", async () => {
    mockLinha = null;
    await montar();
    expect(screen.getByText(/O seu perfil ainda não existe no servidor/)).toBeTruthy();
    expect(screen.getByText(/vale como "Amigos"/)).toBeTruthy();
    expect(screen.queryByRole("switch")).toBeNull();
    expect(screen.queryByRole("button", { name: /Quem vê seu perfil/ })).toBeNull();
  });
});
