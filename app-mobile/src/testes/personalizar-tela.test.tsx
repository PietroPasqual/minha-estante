import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import { ProvedorDeTema } from "@/design/tema";
import type { Stats } from "@/nucleo/conquistas";

// ---------- a tela Personalizar (Passo 16o, ADR 0069) ----------
jest.mock("expo-router", () => ({
  useRouter: () => ({ back: jest.fn(), push: jest.fn(), dismissTo: jest.fn() }),
  useFocusEffect: (efeito: () => void | (() => void)) =>
    jest.requireActual<typeof import("react")>("react").useEffect(efeito, [efeito]),
  Stack: { Screen: () => null },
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
jest.mock("@/recursos/molduras/arquivos", () => ({ lerArte: async () => null }));

let mockStats: Partial<Stats> | null = { totalObras: 1 };
jest.mock("@/recursos/conquistas/useConquistasDaConta", () => ({
  useConquistasDaConta: () => ({
    stats: mockStats,
    leituras: [],
    todas: [{ id: "o1", name: "Berserk", status: "lendo", tags: [] }],
  }),
}));
jest.mock("@/nucleo/lendoAgora", () => ({
  obraEmLeitura: (todas: { name: string }[]) => todas[0] ?? null,
}));

type Linha = Record<string, unknown> | null;
let mockLinha: Linha = null;
let mockSemRede = false;
let mockCedidas: string[] = [];
const mockGravar = jest.fn();
jest.mock("@/recursos/perfil/contexto", () => ({
  fonteDoPerfil: () => ({
    ler: async () => {
      if (mockSemRede) throw new TypeError("Network request failed");
      return { data: mockLinha, error: null };
    },
    gravar: (u: string, campos: object, colunas: string) => mockGravar(u, campos, colunas),
  }),
  cedidasDaConta: async () => mockCedidas,
  nomeDaSessao: async () => "Ana Clara",
  leiturasDoPerfil: async () => [],
}));
const mockGuardarAparencia = jest.fn();
jest.mock("@/recursos/perfil/aparencia", () => ({
  guardarAparencia: (...a: unknown[]) => mockGuardarAparencia(...a),
}));
jest.mock("@/dados/local", () => ({
  local: { ler: async () => null, gravar: async () => {}, apagar: async () => {} },
}));
const mockAviso = jest.fn();
jest.mock("@/seguranca/logger", () => ({
  registrar: { aviso: (...a: unknown[]) => mockAviso(...a), erro: jest.fn(), info: jest.fn() },
}));

const Personalizar = (
  jest.requireActual("../../app/personalizar") as { default: () => React.ReactElement }
).default;

const LINHA = {
  user_id: "ana",
  display_name: "Ana",
  username: "ana_le",
  titulo: null,
  insignias: [],
  mostrar_nivel: true,
  avatar_url: null,
  moldura: null,
  moldura_cor: null,
  cor_destaque: null,
  status_emoji: null,
  status_texto: null,
  status_expira_em: null,
};

async function montar() {
  render(
    <ProvedorDeTema>
      <Personalizar />
    </ProvedorDeTema>
  );
  await waitFor(() => expect(screen.queryByLabelText("Carregando")).toBeNull());
}

beforeEach(() => {
  jest.clearAllMocks();
  mockLinha = { ...LINHA };
  mockSemRede = false;
  mockCedidas = [];
  mockStats = { totalObras: 1 };
  mockGravar.mockImplementation(async (_u: string, campos: object) => {
    mockLinha = { ...(mockLinha ?? {}), ...campos };
    return { data: mockLinha, error: null };
  });
});

describe("a moldura", () => {
  it("a liberada grava na hora e avisa o topo; a trancada mostra como se ganha", async () => {
    await montar();
    expect(screen.getByRole("button", { name: "Sem moldura", selected: true })).toBeTruthy();
    const grade = screen.getByRole("button", { name: "Grade, trancada" });
    expect(grade.props.accessibilityHint).toBe("Colecionador: 10 obras na estante (1/10)");
    expect(grade.props.accessibilityState.disabled).toBe(true);
    // as de presente não aparecem para quem não as ganhou
    expect(screen.queryByRole("button", { name: /^Inverno/ })).toBeNull();

    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: "Anel" }));
    });
    expect(mockGravar).toHaveBeenCalledWith("ana", { moldura: "anel" }, expect.any(String));
    expect(screen.getByRole("button", { name: "Anel", selected: true })).toBeTruthy();
    expect(mockGuardarAparencia).toHaveBeenCalledWith("ana", {
      origem: "servidor",
      perfil: expect.objectContaining({ moldura: "anel" }),
    });
    // com moldura, a cor dela aparece
    expect(screen.getByRole("header", { name: "Cor da moldura" })).toBeTruthy();
  });

  it("a de presente aparece para quem a ganhou", async () => {
    mockCedidas = ["inverno"];
    await montar();
    expect(screen.getByRole("button", { name: "Inverno" })).toBeTruthy();
  });

  it("a Soneca e a Orelhas aparecem abertas e gravam", async () => {
    await montar();
    expect(screen.getByRole("button", { name: "Orelhas" })).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: "Soneca" }));
    });
    expect(mockGravar).toHaveBeenCalledWith("ana", { moldura: "soneca" }, expect.any(String));
    expect(screen.getByRole("button", { name: "Soneca", selected: true })).toBeTruthy();
  });

  it("a gravação recusada vira frase, e a escolha não muda", async () => {
    mockGravar.mockResolvedValue({ data: null, error: { code: "42501", message: "rls" } });
    await montar();
    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: "Anel" }));
    });
    expect(screen.getByRole("button", { name: "Sem moldura", selected: true })).toBeTruthy();
    expect(mockAviso).toHaveBeenCalledWith("não deu para salvar a moldura", expect.anything());
  });
});

describe("as cores", () => {
  it("a cor do perfil grava o id da paleta, e Padrão volta ao nada", async () => {
    await montar();
    expect(screen.queryByRole("header", { name: "Cor da moldura" })).toBeNull();
    const [primeira] = screen.getAllByRole("radio", { name: "Oceano" });
    await act(async () => {
      fireEvent.press(primeira as never);
    });
    expect(mockGravar).toHaveBeenCalledWith("ana", { cor_destaque: "oceano" }, expect.any(String));
    await act(async () => {
      fireEvent.press(screen.getByRole("radio", { name: "Padrão" }));
    });
    expect(mockGravar).toHaveBeenLastCalledWith("ana", { cor_destaque: null }, expect.any(String));
  });
});

describe("o status", () => {
  it("a sugestão da obra em leitura preenche, e publicar grava com o prazo", async () => {
    await montar();
    expect(
      screen.getByRole("button", { name: "Publicar status" }).props.accessibilityState.disabled
    ).toBe(true);
    fireEvent.press(screen.getByRole("button", { name: "📖 lendo Berserk" }));
    fireEvent.press(screen.getByRole("radio", { name: "Para sempre" }));
    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: "Publicar status" }));
    });
    expect(mockGravar).toHaveBeenCalledWith(
      "ana",
      { status_emoji: "📖", status_texto: "lendo Berserk", status_expira_em: null },
      expect.any(String)
    );
    expect(screen.getByText("Status publicado.")).toBeTruthy();
    // na prévia e no botão da sugestão
    expect(screen.getAllByText("📖 lendo Berserk")).toHaveLength(2);
    expect(screen.queryByText("Sem status")).toBeNull();
  });

  it("o prazo de hoje vai como instante; tirar limpa os três", async () => {
    await montar();
    fireEvent.press(screen.getByRole("radio", { name: "Emoji ☕" }));
    fireEvent.changeText(screen.getByLabelText("Frase"), "no café");
    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: "Publicar status" }));
    });
    const [, campos] = mockGravar.mock.calls[0] as [string, Record<string, string>];
    expect(campos.status_emoji).toBe("☕");
    expect(Number.isNaN(Date.parse(campos.status_expira_em as string))).toBe(false);
    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: "Tirar o status" }));
    });
    expect(mockGravar).toHaveBeenLastCalledWith(
      "ana",
      { status_emoji: null, status_texto: null, status_expira_em: null },
      expect.any(String)
    );
    expect(screen.getByText("Sem status")).toBeTruthy();
  });
});

describe("sem perfil", () => {
  it("sem linha no servidor, diz que o perfil está sendo criado", async () => {
    mockLinha = null;
    await montar();
    expect(screen.getByText(/ainda está sendo criado/)).toBeTruthy();
  });

  it("sem rede, pede a internet", async () => {
    mockSemRede = true;
    await montar();
    expect(screen.getByText(/precisa falar com o servidor/)).toBeTruthy();
  });
});
