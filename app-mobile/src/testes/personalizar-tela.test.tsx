import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { StyleSheet, type ViewStyle } from "react-native";

import { ProvedorDeTema } from "@/design/tema";
import { borda, cores } from "@/design/tokens";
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
  lerBanner: async () => null,
  clienteDeFotos: () => mockFotos,
}));
const mockFotos = {
  lerBytes: jest.fn(async () => new ArrayBuffer(10)),
  enviar: jest.fn(async (..._a: unknown[]) => ({ error: null })),
  urlPublica: jest.fn(
    (b: string, c: string) => `https://x.supabase.co/storage/v1/object/public/${b}/${c}`
  ),
  listar: jest.fn(async () => []),
  remover: jest.fn(async () => ({})),
  gravar: jest.fn(async () => ({ error: null, data: { user_id: "ana" } })),
};
let mockEscolha: unknown = { estado: "cancelada" };
jest.mock("@/recursos/perfil/seletor", () => ({
  escolherImagem: async () => mockEscolha,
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

describe("foto e banner", () => {
  beforeEach(() => {
    mockEscolha = {
      estado: "escolhida",
      imagem: { uri: "file:///f.jpg", tipo: "image/jpeg", tamanho: 1000 },
    };
  });

  it("troca a foto pela galeria: sobe, grava a URL e avisa o topo", async () => {
    await montar();
    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: "Trocar a foto" }));
    });
    expect(mockFotos.enviar).toHaveBeenCalledWith(
      "avatars",
      expect.stringMatching(/^ana\/\d+-\w+\.jpg$/),
      expect.any(ArrayBuffer),
      "image/jpeg"
    );
    expect(mockFotos.gravar).toHaveBeenCalledWith(
      "ana",
      "avatar_url",
      expect.stringContaining("/avatars/ana/")
    );
    expect(screen.getByText("Foto atualizada.")).toBeTruthy();
    expect(mockGuardarAparencia).toHaveBeenCalled();
  });

  it("cancelar o seletor não faz nada; a câmera sem permissão explica", async () => {
    await montar();
    mockEscolha = { estado: "cancelada" };
    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: "Trocar a foto" }));
    });
    expect(mockFotos.enviar).not.toHaveBeenCalled();
    mockEscolha = { estado: "sem-permissao" };
    await act(async () => {
      fireEvent.press(screen.getAllByRole("button", { name: "Tirar foto" })[0]!);
    });
    expect(screen.getByText(/Sem acesso à câmera/)).toBeTruthy();
  });

  it("o banner sobe para o balde dos banners", async () => {
    await montar();
    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: "Trocar o banner" }));
    });
    expect(mockFotos.enviar.mock.calls.at(-1)?.[0]).toBe("banners");
    expect(screen.getByText("Banner atualizado.")).toBeTruthy();
  });
});

describe("o desenho da tela", () => {
  const estilo = (no: { props: Record<string, unknown> }) =>
    StyleSheet.flatten(no.props.style as ViewStyle);

  it("carregando, mostra o esqueleto da tela com o nome de sempre", async () => {
    render(
      <ProvedorDeTema>
        <Personalizar />
      </ProvedorDeTema>
    );
    const carregando = screen.getByLabelText("Carregando");
    const pecas = carregando.findAll(
      (n) =>
        typeof n.type === "string" && n.props.importantForAccessibility === "no-hide-descendants"
    );
    expect(pecas.length).toBeGreaterThanOrEqual(8);
    await waitFor(() => expect(screen.queryByLabelText("Carregando")).toBeNull());
  });

  it("a prévia diz que é prévia e mostra o status na caixa do Perfil", async () => {
    mockLinha = {
      ...LINHA,
      status_emoji: "📖",
      status_texto: "lendo Berserk",
      status_expira_em: null,
    };
    await montar();
    expect(estilo(screen.getByTestId("rotulo-da-previa"))).toMatchObject({
      color: cores.claro.red,
      fontSize: 11,
      textTransform: "uppercase",
    });
    expect(screen.getByText("Prévia do perfil")).toBeTruthy();
    expect(estilo(screen.getByTestId("status-da-previa"))).toMatchObject({
      borderLeftWidth: borda.enfase,
      borderLeftColor: cores.claro.red,
      backgroundColor: cores.claro.surface2,
    });
    expect(
      within(screen.getByTestId("status-da-previa")).getByText("📖 lendo Berserk")
    ).toBeTruthy();
  });

  it("a moldura trancada tem a barrinha dourada do progresso; a liberada não", async () => {
    await montar();
    const barra = screen.getByTestId("progresso-de-Grade", { includeHiddenElements: true });
    expect(barra.props.importantForAccessibility).toBe("no-hide-descendants");
    expect(estilo(barra)).toMatchObject({ height: 4, backgroundColor: cores.claro.linha });
    expect(
      estilo(screen.getByTestId("preenchimento-de-Grade", { includeHiddenElements: true }))
    ).toMatchObject({ width: "10%", backgroundColor: cores.claro.gold });
    expect(screen.queryByTestId("progresso-de-Anel", { includeHiddenElements: true })).toBeNull();
  });

  it("o toque acende a peça de dentro, e o botão guarda o tamanho, o papel e o estado", async () => {
    await montar();
    const anel = screen.getByRole("button", { name: "Anel" });
    expect(estilo(anel)).toMatchObject({ minHeight: 48, borderWidth: borda.padrao });
    expect(estilo(anel).backgroundColor).toBeUndefined();
    expect(estilo(screen.getByTestId("fundo-de-Anel")).backgroundColor).toBe(cores.claro.surface);
    const emoji = screen.getByRole("radio", { name: "Emoji 📖" });
    expect(estilo(emoji)).toMatchObject({ width: 48, height: 48 });
    expect(emoji.props.accessibilityState).toMatchObject({ checked: false });
    expect(estilo(screen.getByTestId("fundo-do-emoji-📖")).backgroundColor).toBe(
      cores.claro.surface
    );
    const padrao = screen.getByRole("radio", { name: "Padrão" });
    expect(estilo(padrao).minHeight).toBe(44);
    expect(estilo(screen.getByTestId("fundo-da-cor-Padrão")).backgroundColor).toBeDefined();
  });
});
