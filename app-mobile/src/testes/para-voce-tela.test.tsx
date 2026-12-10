import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { StyleSheet, type ViewStyle } from "react-native";

import { ProvedorDeTema } from "@/design/tema";
import { cores } from "@/design/tokens";
import type { SugestaoComNota } from "@/nucleo/catalogo/mesclar";
import type { FontesDoParaVoce } from "@/recursos/descobrir/paraVoce";
import type { FonteDaDescoberta } from "@/recursos/descobrir/servico";
import type { Obra } from "@/recursos/estante/repositorio";
import { uuidDeTeste } from "@/testes/uuid-de-teste";

// ---------- "Recomendadas" na tela (ADR 0033) ----------
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
  useFocusEffect: (efeito: () => void) => {
    (jest.requireActual("react") as typeof import("react")).useEffect(efeito, []);
  },
}));
jest.mock("expo-haptics", () => ({
  selectionAsync: jest.fn(),
  notificationAsync: jest.fn(),
  NotificationFeedbackType: { Success: "success" },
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

const mockRepo = { todas: jest.fn(), adicionar: jest.fn() };
jest.mock("@/recursos/estante/contexto", () => ({ obterRepositorio: async () => mockRepo }));

const mockMarcas = new Map<string, string>();
let mockGravarFalha = false;
// A gaveta pode demorar a abrir: o teste segura a leitura quando precisa.
let mockGaveta: Promise<void> = Promise.resolve();
jest.mock("@/dados/local", () => ({
  local: {
    ler: async (k: string) => {
      await mockGaveta;
      return mockMarcas.get(k) ?? null;
    },
    gravar: async (k: string, v: string) => {
      if (mockGravarFalha) throw new Error("disco cheio");
      mockMarcas.set(k, v);
    },
    apagar: async (k: string) => void mockMarcas.delete(k),
  },
}));

let mockFonte: FonteDaDescoberta;
let mockFontes: FontesDoParaVoce;
jest.mock("@/recursos/descobrir/contexto", () => ({
  fonteDaDescoberta: () => mockFonte,
  fontesDoParaVoce: () => mockFontes,
}));

const VINCULO = uuidDeTeste(951);

const sug = (
  id: string,
  titulo: string,
  extra: Partial<SugestaoComNota> = {}
): SugestaoComNota => ({
  id,
  titulo,
  total: 100,
  pub: "lancamento",
  capa: "https://capa",
  ano: 2020,
  sinopse: "Uma história longa.",
  generos: ["Fantasy"],
  altTitles: [],
  adulto: false,
  ids: { anilist: id },
  nota: 8.5,
  ...extra,
});

const obra = (campos: Partial<Obra>): Obra =>
  ({ id: "o", name: "x", tipo: "manga", rating: null, tags: [], midiaId: null, ...campos }) as Obra;

// Fantasia com nota alta, em mangá: "Porque você avaliou bem obras de
// Fantasia", a regra inteira numa frase só.
const FANTASIA = [
  obra({ id: "a1", name: "Berserk", rating: 9, tags: ["Fantasia"] }),
  obra({ id: "a2", name: "Frieren", rating: 10, tags: ["Fantasia"] }),
  obra({ id: "a3", name: "Mushoku", rating: 8, tags: ["Fantasia"] }),
];

function fontes(respostas: Partial<Record<string, SugestaoComNota[]>> = {}) {
  const pedidos: string[] = [];
  const f: FontesDoParaVoce = {
    idsDoAniList: async () => new Map(),
    parecidasCom: async () => [],
    popularesPorGenero: async (g, tipo, _n, p) => {
      pedidos.push(`${tipo}:${g}:p${p}`);
      return respostas[`${tipo}:${g}`] ?? [];
    },
    popularesPorGeneroTmdb: async (g, tipo, _n, p) => {
      pedidos.push(`${tipo}:${g}:p${p}`);
      return respostas[`${tipo}:${g}`] ?? [];
    },
    espera: () => 0,
  };
  return { f, pedidos };
}

const fonteDoBanco = (midiaId: string | null = VINCULO) =>
  ({
    rpc: jest.fn(async () => ({ data: [], error: null })),
    midia: jest.fn(async () => ({ data: null, error: null })),
    midias: jest.fn(async () => ({ data: [], error: null })),
    invocar: jest.fn(async () => ({ data: { midia_id: midiaId }, error: null })),
  }) satisfies FonteDaDescoberta;

const DESCOBRIR = () =>
  (jest.requireActual("../../app/(abas)/descobrir") as { default: () => React.ReactElement })
    .default;
const montar = () => {
  const Descobrir = DESCOBRIR();
  return render(
    <ProvedorDeTema>
      <Descobrir />
    </ProvedorDeTema>
  );
};

beforeEach(() => {
  jest.clearAllMocks();
  mockMarcas.clear();
  mockGravarFalha = false;
  mockGaveta = Promise.resolve();
  mockRepo.todas.mockResolvedValue(FANTASIA);
  mockRepo.adicionar.mockResolvedValue({});
  mockFonte = fonteDoBanco();
});

describe("Recomendadas", () => {
  it("diz a regra uma vez, e cada card diz o que é", async () => {
    mockFontes = fontes({
      "manga:Fantasy": [sug("1", "Claymore"), sug("2", "Berserk"), sug("3", "Vagabond")],
    }).f;
    montar();
    expect(await screen.findByText("Claymore")).toBeTruthy();
    expect(screen.getByText("Recomendadas")).toBeTruthy();
    expect(
      screen.getByText("De mangá/manhwa, a partir do que você já tem e avaliou bem.")
    ).toBeTruthy();
    expect(screen.getByText("Porque você avaliou bem obras de Fantasia")).toBeTruthy();
    // Berserk já está na estante: não volta como sugestão
    expect(screen.queryByLabelText("Não tenho interesse em Berserk")).toBeNull();
    expect(screen.getAllByText("100 cap. · 2020 · ★ 8.5").length).toBe(2);
  });

  it("dispensar esconde, guarda no aparelho e oferece a volta", async () => {
    mockFontes = fontes({ "manga:Fantasy": [sug("1", "Claymore"), sug("3", "Vagabond")] }).f;
    montar();
    fireEvent.press(await screen.findByLabelText("Não tenho interesse em Claymore"));
    expect(await screen.findByText('"Claymore" não aparece mais aqui.')).toBeTruthy();
    expect(screen.queryByText("Claymore")).toBeNull();
    expect(JSON.parse(mockMarcas.get("descoberta:ana") ?? "{}")).toEqual({
      dispensadas: ["1"],
      generos: [],
    });
    fireEvent.press(screen.getByText("Desfazer"));
    expect(await screen.findByText("Claymore")).toBeTruthy();
    await waitFor(() =>
      expect(JSON.parse(mockMarcas.get("descoberta:ana") ?? "{}").dispensadas).toEqual([])
    );
  });

  it("a gravação que falha não promete o que não guardou", async () => {
    mockGravarFalha = true;
    mockFontes = fontes({ "manga:Fantasy": [sug("1", "Claymore")] }).f;
    montar();
    fireEvent.press(await screen.findByLabelText("Não tenho interesse em Claymore"));
    expect(
      await screen.findByText("Não foi possível guardar isso no aparelho. Tente de novo.")
    ).toBeTruthy();
    expect(screen.getByText("Claymore")).toBeTruthy();
    expect(screen.queryByText('"Claymore" não aparece mais aqui.')).toBeNull();
  });

  it("adicionar vincula ao catálogo antes, e a obra nasce com o vínculo", async () => {
    mockFontes = fontes({ "manga:Fantasy": [sug("77", "Claymore")] }).f;
    montar();
    fireEvent.press(await screen.findByLabelText("Adicionar Claymore na Fila"));
    await waitFor(() =>
      expect(mockRepo.adicionar).toHaveBeenCalledWith("ana", {
        name: "Claymore",
        tipo: "manga",
        status: "comecar",
        coverUrl: "https://capa",
        midiaId: VINCULO,
      })
    );
    expect(mockFonte.invocar).toHaveBeenCalledWith("catalogo-verificado", {
      ids: { anilist: "77" },
      tipo: "manga",
    });
    expect(await screen.findByText('"Claymore" entrou na Fila.')).toBeTruthy();
  });

  it("sem vínculo, a obra entra do mesmo jeito; e o vínculo que revela a obra não duplica", async () => {
    mockFonte = fonteDoBanco(null);
    mockFontes = fontes({ "manga:Fantasy": [sug("77", "Claymore")] }).f;
    const { unmount } = montar();
    fireEvent.press(await screen.findByLabelText("Adicionar Claymore na Fila"));
    await waitFor(() =>
      expect(mockRepo.adicionar).toHaveBeenCalledWith(
        "ana",
        expect.objectContaining({ midiaId: null })
      )
    );
    unmount();

    // O vínculo aponta para uma obra que já está na estante com outro nome.
    mockRepo.adicionar.mockClear();
    mockFonte = fonteDoBanco(VINCULO);
    const comOutroNome = [...FANTASIA, obra({ id: "o9", name: "Kureimoa", midiaId: VINCULO })];
    mockRepo.todas.mockResolvedValueOnce(FANTASIA);
    mockRepo.todas.mockResolvedValueOnce(FANTASIA);
    mockRepo.todas.mockResolvedValue(comOutroNome);
    montar();
    fireEvent.press(await screen.findByLabelText("Adicionar Claymore na Fila"));
    await waitFor(() => expect(mockFonte.invocar).toHaveBeenCalled());
    await act(async () => {});
    expect(mockRepo.adicionar).not.toHaveBeenCalled();
  });

  it("a ficha da sugestão chega pronta, com a nota e a fonte dela", async () => {
    mockFontes = fontes({ "manga:Fantasy": [sug("1", "Claymore")] }).f;
    montar();
    fireEvent.press(await screen.findByLabelText("Ver a ficha de Claymore"));
    const ficha = await screen.findByLabelText("Ficha de Claymore");
    expect(within(ficha).getByText("Nota 8.5 de 10 no AniList")).toBeTruthy();
    expect(within(ficha).getByText("Uma história longa.")).toBeTruthy();
    expect(within(ficha).getByText("Fantasia")).toBeTruthy();
    // não há linha no banco para perguntar
    expect(mockFonte.midia).not.toHaveBeenCalled();
  });

  it("Trocar pede a página seguinte", async () => {
    const { f, pedidos } = fontes({ "manga:Fantasy": [sug("1", "Claymore")] });
    mockFontes = f;
    montar();
    await screen.findByText("Claymore");
    fireEvent.press(screen.getByLabelText("Trocar as sugestões"));
    await waitFor(() => expect(pedidos).toContain("manga:Fantasy:p2"));
  });

  it("dois tipos: o filtro mostra só um, sem perguntar de novo", async () => {
    mockRepo.todas.mockResolvedValue([
      ...FANTASIA,
      obra({ id: "s1", name: "Dark", tipo: "serie", rating: 9, tags: ["Fantasia"] }),
    ]);
    const { f, pedidos } = fontes({
      "manga:Fantasy": [sug("1", "Claymore")],
      "serie:10765": [sug("t1", "The Witcher")],
    });
    mockFontes = f;
    montar();
    expect(await screen.findByText("The Witcher")).toBeTruthy();
    expect(screen.getByText("Claymore")).toBeTruthy();
    expect(
      screen.getByText("De mangá/manhwa e série/tv, a partir do que você já tem e avaliou bem.")
    ).toBeTruthy();
    const antes = pedidos.length;
    fireEvent.press(screen.getByLabelText("Série/TV"));
    expect(screen.queryByText("Claymore")).toBeNull();
    expect(screen.getByText("The Witcher")).toBeTruthy();
    expect(pedidos.length).toBe(antes);
  });

  it("vazio diz que vazio é; a pausa do catálogo diz que é pausa", async () => {
    mockFontes = fontes({ "manga:Fantasy": [sug("2", "Berserk")] }).f;
    const { unmount } = montar();
    expect(
      await screen.findByText(
        "Sem sugestão nova por ora — você já tem (ou já dispensou) o que este gênero devolveu."
      )
    ).toBeTruthy();
    expect(screen.getByText("Buscar novas sugestões")).toBeTruthy();
    unmount();
    mockFontes = { ...fontes().f, espera: () => 30 };
    montar();
    expect(
      await screen.findByText(
        "O catálogo pediu uma pausa de 30s. As sugestões voltam daqui a pouco."
      )
    ).toBeTruthy();
  });

  it("tudo caiu: erro com Tentar novamente", async () => {
    mockFontes = {
      ...fontes().f,
      popularesPorGenero: async () => {
        throw new Error("sem rede");
      },
    };
    montar();
    expect(await screen.findByText("Não foi possível carregar as sugestões.")).toBeTruthy();
    expect(screen.getByLabelText("Tentar carregar as sugestões de novo")).toBeTruthy();
  });

  it("o tipo sem gênero na fonte diz que não houve o que perguntar", async () => {
    mockRepo.todas.mockResolvedValue([
      obra({ id: "s1", name: "A", tipo: "serie", tags: ["Sobrenatural"] }),
      obra({ id: "s2", name: "B", tipo: "serie", tags: ["Sobrenatural"] }),
    ]);
    mockFontes = fontes().f;
    montar();
    expect(
      await screen.findByText(
        "Nenhum gênero da sua estante existe no catálogo de série/tv — não houve o que perguntar aqui. Os outros tipos continuam valendo."
      )
    ).toBeTruthy();
    // Trocar não mudaria nada: some
    expect(screen.queryByLabelText("Trocar as sugestões")).toBeNull();
  });
});

describe("o que a seção espera antes de perguntar", () => {
  it("com gêneros escolhidos, a estante não pergunta pelos dela antes de a gaveta abrir", async () => {
    mockMarcas.set("descoberta:ana", '{"dispensadas":[],"generos":["Terror"]}');
    let abrir: () => void = () => {};
    mockGaveta = new Promise<void>((r) => {
      abrir = r;
    });
    const { f, pedidos } = fontes({ "manga:Horror": [sug("h1", "Uzumaki")] });
    mockFontes = f;
    montar();
    // a estante já chegou; a gaveta, não
    await waitFor(() => expect(mockRepo.todas).toHaveBeenCalled());
    await act(async () => {});
    expect(pedidos).toEqual([]);
    await act(async () => abrir());
    expect(await screen.findByText("Uzumaki")).toBeTruthy();
    expect(pedidos.some((p) => p.includes("Fantasy"))).toBe(false);
  });

  it("a estante ainda não lida não vira pergunta no tipo padrão", async () => {
    mockMarcas.set("descoberta:ana", '{"dispensadas":[],"generos":["Terror"]}');
    let entregar: (obras: Obra[]) => void = () => {};
    mockRepo.todas.mockImplementationOnce(
      () =>
        new Promise<Obra[]>((r) => {
          entregar = r;
        })
    );
    const { f, pedidos } = fontes({ "anime:Horror": [sug("h1", "Another")] });
    mockFontes = f;
    montar();
    expect(await screen.findByText("carregando as sugestões…")).toBeTruthy();
    await act(async () => {});
    expect(pedidos).toEqual([]);
    mockRepo.todas.mockResolvedValue([obra({ id: "x", name: "Mob", tipo: "anime" })]);
    await act(async () => entregar([obra({ id: "x", name: "Mob", tipo: "anime" })]));
    expect(await screen.findByText("Another")).toBeTruthy();
    expect(pedidos).toEqual(["anime:Horror:p1"]);
  });
});

describe("sem base: o convite", () => {
  it("escolher um gênero guarda a escolha e a lista aparece, em mangá", async () => {
    mockRepo.todas.mockResolvedValue([]);
    const { f, pedidos } = fontes({ "manga:Horror": [sug("h1", "Uzumaki")] });
    mockFontes = f;
    montar();
    expect(await screen.findByText("O que você quer ver por aqui?")).toBeTruthy();
    expect(pedidos).toEqual([]);
    fireEvent.press(screen.getByLabelText("Terror"));
    expect(await screen.findByText("Uzumaki")).toBeTruthy();
    expect(screen.getByText("Porque você escolheu Terror")).toBeTruthy();
    expect(JSON.parse(mockMarcas.get("descoberta:ana") ?? "{}").generos).toEqual(["Terror"]);
    // os chips continuam ali, para trocar
    expect(screen.getByLabelText("Terror")).toBeTruthy();
  });

  // Passo 16c, ADR 0058: o chip leve, com o toque de 48 de altura mesmo
  // com o desenho menor. Desde a ADR 0062 é o `.chip` do Steely: a
  // superfície com a linha fina, e cheio de vermelho quando escolhido.
  it("o chip do gênero acende quando é escolhido, e o toque continua com 48", async () => {
    mockRepo.todas.mockResolvedValue([]);
    mockFontes = fontes({ "manga:Horror": [sug("h1", "Uzumaki")] }).f;
    montar();
    await screen.findByLabelText("Terror");
    const estilo = () =>
      StyleSheet.flatten(screen.getByLabelText("Terror").props.style as ViewStyle);
    expect(estilo()).toMatchObject({
      backgroundColor: cores.claro.surface,
      borderColor: cores.claro.ink,
    });
    expect(screen.getByLabelText("Terror").props.accessibilityState).toMatchObject({
      selected: false,
    });
    const { hitSlop } = screen.getByLabelText("Terror").props as {
      hitSlop: { top: number; bottom: number };
    };
    expect((estilo().minHeight as number) + hitSlop.top + hitSlop.bottom).toBeGreaterThanOrEqual(
      48
    );
    let fileira = screen.getByLabelText("Terror").parent;
    while (fileira && StyleSheet.flatten(fileira.props.style as ViewStyle)?.rowGap === undefined) {
      fileira = fileira.parent;
    }
    const { rowGap } = StyleSheet.flatten(fileira?.props.style as ViewStyle);
    expect(hitSlop.top + hitSlop.bottom).toBeLessThanOrEqual(rowGap as number);
    fireEvent.press(screen.getByLabelText("Terror"));
    await screen.findByText("Uzumaki");
    // Acende na tinta, como o `.chip.on` do site — e não no vermelho, que
    // ali não dizia nada (ADR 0075). A borda continua na tinta.
    expect(estilo()).toMatchObject({
      backgroundColor: cores.claro.ink,
      borderColor: cores.claro.ink,
    });
    expect(screen.getByLabelText("Terror").props.accessibilityState).toMatchObject({
      selected: true,
    });
    expect(
      StyleSheet.flatten(screen.getByLabelText("Ação").props.style as ViewStyle).backgroundColor
    ).toBe(cores.claro.surface);
  });

  it("o terceiro gênero troca o mais antigo", async () => {
    mockRepo.todas.mockResolvedValue([]);
    mockMarcas.set("descoberta:ana", '{"dispensadas":[],"generos":["Ação","Drama"]}');
    mockFontes = fontes().f;
    montar();
    fireEvent.press(await screen.findByLabelText("Terror"));
    await waitFor(() =>
      expect(JSON.parse(mockMarcas.get("descoberta:ana") ?? "{}").generos).toEqual([
        "Drama",
        "Terror",
      ])
    );
  });
});

// ---------- a estante que não pôde ser lida (ADR 0063) ----------
// No APK de 04/12 a seção ficou em "carregando as sugestões…" para sempre:
// a estante lida com erro nunca virava "lida".
describe("a estante que não pôde ser lida", () => {
  it("diz que não leu, em vez de carregar para sempre, e o Tentar de novo lê outra vez", async () => {
    mockFontes = fontes({ "manga:Fantasy": [sug("1", "Claymore")] }).f;
    mockRepo.todas.mockRejectedValueOnce(new Error("Access to closed resource"));
    montar();
    expect(
      await screen.findByText(/Não foi possível ler a sua estante neste aparelho, e sem ela/)
    ).toBeTruthy();
    expect(screen.queryByText("carregando as sugestões…")).toBeNull();

    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: "Tentar de novo" }));
    });
    await waitFor(() =>
      expect(screen.queryByText(/Não foi possível ler a sua estante neste aparelho/)).toBeNull()
    );
    expect(mockRepo.todas).toHaveBeenCalledTimes(2);
  });
});

describe("o desenho da espera e do convite", () => {
  it("esperando a estante, a frase vem com dois esqueletos da sugestão, fora do leitor de tela", async () => {
    mockRepo.todas.mockImplementationOnce(() => new Promise<Obra[]>(() => {}));
    mockFontes = fontes({}).f;
    montar();
    expect(await screen.findByText("carregando as sugestões…")).toBeTruthy();
    expect(screen.queryByTestId("esqueleto-da-sugestao-0")).toBeNull();
    for (const i of [0, 1]) {
      const esqueleto = screen.getByTestId(`esqueleto-da-sugestao-${i}`, {
        includeHiddenElements: true,
      });
      expect(esqueleto.props.importantForAccessibility).toBe("no-hide-descendants");
      const capa = esqueleto.findAll(
        (n) =>
          typeof n.type === "string" &&
          StyleSheet.flatten(n.props.style as ViewStyle)?.width === 56 &&
          StyleSheet.flatten(n.props.style as ViewStyle)?.height === 84
      );
      expect(capa.length).toBeGreaterThanOrEqual(1);
    }
  });

  it("o convite fica num cartão discreto, com a frase e os gêneros dentro", async () => {
    mockRepo.todas.mockResolvedValue([]);
    mockFontes = fontes({}).f;
    montar();
    expect(await screen.findByText("O que você quer ver por aqui?")).toBeTruthy();
    const convite = screen.getByTestId("convite-do-para-voce");
    expect(within(convite).getByText(/Escolha até 2 gêneros/)).toBeTruthy();
    expect(within(convite).getByLabelText("Terror")).toBeTruthy();
    const cartao = convite.parent?.parent;
    expect(StyleSheet.flatten(cartao?.props.style as ViewStyle)).toMatchObject({
      borderWidth: 1,
      borderColor: cores.claro.contorno,
    });
  });
});
