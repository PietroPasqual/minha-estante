import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { Dimensions, FlatList, StyleSheet, type TextStyle, type ViewStyle } from "react-native";

import { IconeClaquete } from "@/componentes/Icones";
import { ProvedorDeTema } from "@/design/tema";
import { cores, familias } from "@/design/tokens";
import { avisarEstante } from "@/recursos/estante/avisos";
import type { Obra } from "@/recursos/estante/repositorio";
import { sumiu } from "@/testes/esperar";
import { State } from "react-native-gesture-handler";
import { fireGestureHandler, getByGestureTestId } from "react-native-gesture-handler/jest-utils";

// ---------- a aba Estante, desenhada inteira (Passo 14d, ADR 0051) ----------
// A regra dos filtros, das pastas e da ordem tem vetor da web; o
// repositório tem SQLite em memória; os componentes (cartões, estrela,
// painel de filtros) têm `estante-tela.test.tsx`. A tela inteira nunca
// tinha sido desenhada. Aqui ela é, com a regra de verdade e o repositório
// simulado: a leitura (e a falha dela), a busca, as abas, os modos, a
// pasta, o +, o favorito, o desfazer, a seleção e o lote.
const mockPush = jest.fn();
let mockAoSair: (() => void) | null = null;
let mockAbasEmFoco = true;
let mockParams: Record<string, string> = {};
jest.mock("expo-router", () => ({
  useLocalSearchParams: () => mockParams,
  useRouter: () => ({ push: mockPush, back: jest.fn() }),
  useNavigation: () => ({
    addListener: (_evento: string, f: () => void) => {
      mockAoSair = f;
      return () => {
        mockAoSair = null;
      };
    },
    getParent: () => ({ isFocused: () => mockAbasEmFoco }),
  }),
  useFocusEffect: (efeito: () => void | (() => void)) => {
    (jest.requireActual("react") as typeof import("react")).useEffect(efeito, [efeito]);
  },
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
jest.mock("expo-haptics", () => ({
  selectionAsync: jest.fn(),
  impactAsync: jest.fn(),
  ImpactFeedbackStyle: { Medium: "medium" },
}));
jest.mock("@/dados/useUserId", () => ({ useUserId: () => "ana" }));
const mockRepo = {
  todas: jest.fn(),
  novidades: jest.fn(),
  avancar: jest.fn(),
  reler: jest.fn(),
  desfazerTodas: jest.fn(async () => undefined),
  mudarCampos: jest.fn(async () => undefined),
  mudarEmLote: jest.fn(),
  arquivarEmLote: jest.fn(),
  pastaEmLote: jest.fn(),
  etiquetarEmLote: jest.fn(),
};
jest.mock("@/recursos/estante/contexto", () => ({ obterRepositorio: async () => mockRepo }));
let mockModoGuardado: string | null = null;
const mockGravarModo = jest.fn(async (..._a: unknown[]) => undefined);
jest.mock("@/recursos/estante/modo", () => ({
  lerModo: async () => mockModoGuardado,
  gravarModo: (...a: unknown[]) => mockGravarModo(...a),
  chaveDoModo: (u: string) => `estante:modo:${u}`,
}));
const mockSincronizar = jest.fn(async () => undefined);
jest.mock("@/sync/useSincronizacao", () => ({ sincronizarAgora: () => mockSincronizar() }));
const mockErro = jest.fn();
jest.mock("@/seguranca/logger", () => ({
  registrar: { erro: (...a: unknown[]) => mockErro(...a), aviso: jest.fn(), info: jest.fn() },
}));

const Estante = (
  jest.requireActual("../../app/(abas)/estante") as { default: () => React.ReactElement }
).default;

const obra = (id: string, name: string, campos: Partial<Obra> = {}): Obra =>
  ({
    id,
    name,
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
    atualizadaEm: 1,
    ...campos,
  }) as Obra;

const BERSERK = obra("o1", "Berserk");
const VAGABOND = obra("o2", "Vagabond", { status: "finalizado" });
const MONSTER = obra("o3", "Monster", { status: "comecar", favorite: true });
const ESTANTE = [BERSERK, VAGABOND, MONSTER];

const cartao = (nome: string) => screen.getByLabelText(new RegExp(`^Abrir ${nome},`));
const semCartao = (nome: string) => sumiu(screen.queryByLabelText(new RegExp(`^Abrir ${nome},`)));

async function abrir(obras: Obra[] = ESTANTE) {
  mockRepo.todas.mockResolvedValue(obras);
  render(
    <ProvedorDeTema>
      <Estante />
    </ProvedorDeTema>
  );
  await waitFor(() => sumiu(screen.queryByText("Carregando…")));
}

beforeAll(async () => {
  mockRepo.novidades.mockResolvedValue({});
  await abrir();
  screen.unmount();
}, 30_000);

// A FlatList desenha as células em lotes, num temporizador de 50 ms. Com o
// relógio falso, ele só anda quando o `waitFor` (ou o fim do caso) o
// avança, dentro do act — e não solto no meio de uma espera.
beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  act(() => jest.runOnlyPendingTimers());
  jest.useRealTimers();
});

beforeEach(() => {
  jest.clearAllMocks();
  mockAbasEmFoco = true;
  mockParams = {};
  mockModoGuardado = null;
  mockRepo.novidades.mockResolvedValue({});
  mockRepo.avancar.mockResolvedValue({ capitulo: 11, mudou: true });
});

const naAbaTodos = () =>
  screen.getAllByRole("button", { name: "Todos" })[0]!.props.accessibilityValue?.text;

describe("a leitura", () => {
  // A contagem é a da aba Todos (Passo 4, ADR 0081): a linha "3 obras"
  // repetia o número e empurrava a primeira obra para baixo.
  it("lê a estante da conta e conta as obras", async () => {
    await abrir();
    expect(mockRepo.todas).toHaveBeenCalledWith("ana");
    expect(naAbaTodos()).toBe("3 obras");
    expect(screen.queryByText("3 obras")).toBeNull();
    for (const nome of ["Berserk", "Vagabond", "Monster"]) expect(cartao(nome)).toBeTruthy();
  });

  // O `.empty` do site (ADR 0074): a caixa tracejada, com o título e a
  // frase. Desde a ADR 0084, o botão leva à próxima ação.
  it("a estante vazia de verdade leva a adicionar, na caixa tracejada", async () => {
    await abrir([]);
    const caixa = screen.getByTestId("caixa-vazia");
    expect(within(caixa).getByRole("header", { name: "Estante vazia" })).toBeTruthy();
    expect(
      within(caixa).getByText("Adicione a primeira obra ou escolha entre as mais populares.")
    ).toBeTruthy();
    expect(StyleSheet.flatten(caixa.props.style as ViewStyle).borderStyle).toBe("dashed");
    expect(naAbaTodos()).toBe("0 obras");
    mockPush.mockClear();
    fireEvent.press(within(caixa).getByRole("button", { name: "Adicionar obra" }));
    expect(mockPush).toHaveBeenCalledWith("/obra/nova");
    // e o outro caminho: escolher entre as populares, sem digitar
    fireEvent.press(within(caixa).getByRole("button", { name: "Explorar populares" }));
    expect(mockPush).toHaveBeenLastCalledWith("/descobrir");
  });

  it("a leitura que falha diz isso, e não que a estante está vazia", async () => {
    mockRepo.todas.mockRejectedValueOnce(new Error("disco"));
    render(
      <ProvedorDeTema>
        <Estante />
      </ProvedorDeTema>
    );
    expect(await screen.findByText("Não foi possível ler a estante deste aparelho.")).toBeTruthy();
    expect(mockErro).toHaveBeenCalledWith("não foi possível ler a estante", expect.any(Error));
    sumiu(screen.queryByText(/Estante vazia/));
    sumiu(screen.queryByText("0 obras"));
    expect(screen.getByText("Estante não lida")).toBeTruthy();
  });

  it("a leitura seguinte que dá certo tira o aviso da falha", async () => {
    mockRepo.todas.mockRejectedValueOnce(new Error("disco"));
    render(
      <ProvedorDeTema>
        <Estante />
      </ProvedorDeTema>
    );
    await screen.findByText("Não foi possível ler a estante deste aparelho.");
    mockRepo.todas.mockResolvedValue(ESTANTE);
    await act(async () => avisarEstante("ana"));
    expect(cartao("Berserk")).toBeTruthy();
    sumiu(screen.queryByText("Não foi possível ler a estante deste aparelho."));
  });

  // ---------- a falha tenta de novo sozinha (Passo 16f, ADR 0061) ----------
  // No terceiro APK, o aviso ficou até a pessoa sair e voltar, enquanto a
  // sincronização gravava depois de uma queda de rede.
  it("a leitura que falha tenta de novo sozinha, e o aviso some quando dá certo", async () => {
    jest.useFakeTimers();
    try {
      mockRepo.todas.mockRejectedValueOnce(new Error("database is locked"));
      render(
        <ProvedorDeTema>
          <Estante />
        </ProvedorDeTema>
      );
      await act(async () => {
        await jest.advanceTimersByTimeAsync(100);
      });
      expect(screen.getByText("Não foi possível ler a estante deste aparelho.")).toBeTruthy();
      mockRepo.todas.mockResolvedValue(ESTANTE);
      await act(async () => {
        await jest.advanceTimersByTimeAsync(1600);
      });
      expect(cartao("Berserk")).toBeTruthy();
      expect(screen.queryByText("Não foi possível ler a estante deste aparelho.")).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });

  it("as tentativas sozinhas param em duas", async () => {
    jest.useFakeTimers();
    try {
      mockRepo.todas.mockRejectedValue(new Error("database is locked"));
      render(
        <ProvedorDeTema>
          <Estante />
        </ProvedorDeTema>
      );
      for (const passo of [100, 1600, 4100, 10000]) {
        await act(async () => {
          await jest.advanceTimersByTimeAsync(passo);
        });
      }
      expect(mockRepo.todas).toHaveBeenCalledTimes(3);
      expect(screen.getByText("Não foi possível ler a estante deste aparelho.")).toBeTruthy();
    } finally {
      jest.useRealTimers();
      mockRepo.todas.mockResolvedValue(ESTANTE);
    }
  });

  it("a falha depois de uma leitura boa mantém as obras e a contagem", async () => {
    await abrir();
    mockRepo.todas.mockRejectedValueOnce(new Error("disco"));
    await act(async () => avisarEstante("ana"));
    expect(screen.getByText("Não foi possível ler a estante deste aparelho.")).toBeTruthy();
    expect(cartao("Berserk")).toBeTruthy();
    expect(naAbaTodos()).toBe("3 obras");
  });

  it("depois da falha, a leitura que acha a estante vazia diz que está vazia", async () => {
    mockRepo.todas.mockRejectedValueOnce(new Error("disco"));
    render(
      <ProvedorDeTema>
        <Estante />
      </ProvedorDeTema>
    );
    await screen.findByText("Estante não lida");
    mockRepo.todas.mockResolvedValue([]);
    await act(async () => avisarEstante("ana"));
    expect(naAbaTodos()).toBe("0 obras");
    expect(screen.getByText(/^Estante vazia/)).toBeTruthy();
  });

  it("a descida de outra conta não relê esta", async () => {
    await abrir();
    mockRepo.todas.mockClear();
    await act(async () => avisarEstante("bia"));
    expect(mockRepo.todas).not.toHaveBeenCalled();
    await act(async () => avisarEstante("ana"));
    expect(mockRepo.todas).toHaveBeenCalledWith("ana");
  });
});

describe("buscar e filtrar", () => {
  it("a busca filtra na memória, sem voltar ao banco", async () => {
    await abrir();
    mockRepo.todas.mockClear();
    fireEvent.changeText(screen.getByLabelText("Buscar na estante"), "berserk");
    expect(cartao("Berserk")).toBeTruthy();
    semCartao("Vagabond");
    expect(screen.getByText("1 obra encontrada")).toBeTruthy();
    expect(mockRepo.todas).not.toHaveBeenCalled();
    // a busca não é um filtro do painel: o botão não acende
    expect(screen.getByLabelText("Filtros e ordenação")).toBeTruthy();
  });

  it("o campo da busca pode encolher, e a lupa não sai da fileira", async () => {
    await abrir();
    const campo = StyleSheet.flatten(screen.getByLabelText("Buscar na estante").props.style);
    expect(campo).toMatchObject({ flex: 1, minWidth: 0 });
  });

  it("a busca sem resultado diz que é o filtro", async () => {
    await abrir();
    fireEvent.changeText(screen.getByLabelText("Buscar na estante"), "nada disso");
    expect(screen.getByRole("header", { name: "Nada encontrado" })).toBeTruthy();
    expect(screen.getByText("Nenhuma obra com essa busca ou esses filtros.")).toBeTruthy();
    // o rostinho de quem procurou e não achou, como no site — fora do leitor de tela
    expect(screen.queryByText("(・_・?)")).toBeNull();
    expect(screen.getByText("(・_・?)", { includeHiddenElements: true })).toBeTruthy();
  });

  it("a busca sem resultado tem o botão que limpa a busca", async () => {
    await abrir();
    fireEvent.changeText(screen.getByLabelText("Buscar na estante"), "nada disso");
    fireEvent.press(screen.getByRole("button", { name: "Limpar busca e filtros" }));
    expect(screen.getByLabelText("Buscar na estante").props.value).toBe("");
    expect(cartao("Berserk")).toBeTruthy();
  });

  it("as abas separam por status, e a Fila é o 'comecar'", async () => {
    await abrir();
    // o card do Monster também diz "Fila"; a aba vem antes dele
    fireEvent.press(screen.getAllByRole("button", { name: "Fila" })[0]!);
    expect(cartao("Monster")).toBeTruthy();
    semCartao("Berserk");
    fireEvent.press(screen.getByRole("button", { name: "Finalizados" }));
    expect(cartao("Vagabond")).toBeTruthy();
    semCartao("Monster");
  });

  // O `.tab` do site (ADR 0073): o nome em caixa alta e peso 800; acesa, a
  // cor do status, e Todos na tinta com a letra no papel — o vermelho ali
  // não dizia nada (ADR 0058). A borda na tinta fica nos dois estados.
  it("as abas são as do site: Todos acesa na tinta, o status na cor dele", async () => {
    await abrir();
    const aba = (nome: string) => screen.getAllByRole("button", { name: nome })[0]!;
    const caixa = (nome: string) => StyleSheet.flatten(aba(nome).props.style as ViewStyle);
    const letra = (nome: string) =>
      StyleSheet.flatten(within(aba(nome)).getByText(nome).props.style as TextStyle);

    expect(caixa("Todos")).toMatchObject({
      backgroundColor: cores.claro.ink,
      borderColor: cores.claro.ink,
    });
    expect(letra("Todos")).toMatchObject({
      color: cores.claro.paper,
      fontFamily: familias.corpoExtrabold,
      textTransform: "uppercase",
    });
    expect(caixa("Lendo")).toMatchObject({
      backgroundColor: cores.claro.surface,
      borderColor: cores.claro.ink,
    });
    expect(letra("Lendo").color).toBe(cores.claro.ink);

    fireEvent.press(aba("Lendo"));
    expect(caixa("Lendo")).toMatchObject({
      backgroundColor: cores.claro.red,
      borderColor: cores.claro.ink,
    });
    expect(letra("Lendo").color).toBe(cores.claro.sobreStatus);
    expect(caixa("Todos").backgroundColor).toBe(cores.claro.surface);
  });

  it("os favoritos sem nenhum ensinam a marcar, e levam de volta a todas", async () => {
    await abrir([BERSERK]);
    fireEvent.press(screen.getByRole("button", { name: "★ Favoritos" }));
    expect(screen.getByRole("header", { name: "Nenhum favorito" })).toBeTruthy();
    expect(screen.getByText("Toque na estrela de uma obra para marcá-la.")).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "Ver todas" }));
    expect(cartao("Berserk")).toBeTruthy();
    expect(screen.queryByTestId("caixa-vazia")).toBeNull();
  });
});

describe("o painel de filtros", () => {
  it("um filtro de tipo aparece à vista, com o próprio 'tirar'", async () => {
    await abrir([BERSERK, obra("f1", "Akira", { tipo: "filme", chapter: 30 })]);
    fireEvent.press(screen.getByLabelText("Filtros e ordenação"));
    // Pelo rótulo, e não pelo papel: o cartão do Akira também diz "Filme"
    // no selo do tipo, e o nome de um botão inclui o texto de dentro.
    // o chip leva o ícone do tipo, como no site (Passo 16d, ADR 0059)
    expect(within(screen.getByLabelText("Filme")).UNSAFE_getAllByType(IconeClaquete)).toHaveLength(
      1
    );
    fireEvent.press(screen.getByLabelText("Filme"));
    // o fundo fica fora da área modal (accessibilityViewIsModal): o leitor
    // de tela fecha pelo botão que diz quantas obras sobraram
    fireEvent.press(screen.getByRole("button", { name: "Ver 1 obra" }));
    expect(screen.getByLabelText("Filtros, 1 ativos")).toBeTruthy();
    expect(cartao("Akira")).toBeTruthy();
    semCartao("Berserk");
    fireEvent.press(screen.getByLabelText("Tirar o filtro de tipo Filme"));
    expect(cartao("Berserk")).toBeTruthy();
    expect(screen.getByLabelText("Filtros e ordenação")).toBeTruthy();
  });
});

// ---------- um botão para os três modos (Passo 4, ADR 0081) ----------
// Ele mostra o modo aberto e, a cada toque, passa ao próximo: lista, grade,
// lombadas e de volta à lista. O nome diz os dois.
const botaoDoModo = (proximo: string) =>
  screen.getByRole("button", { name: new RegExp(`^Ver em ${proximo},`) });

describe("os modos", () => {
  it("lista, grade e lombadas mostram as mesmas obras", async () => {
    await abrir();
    fireEvent.press(botaoDoModo("grade"));
    expect(cartao("Berserk")).toBeTruthy();
    fireEvent.press(botaoDoModo("lombadas"));
    expect(screen.getByLabelText("Berserk, Lendo")).toBeTruthy();
    fireEvent.press(botaoDoModo("lista"));
    expect(screen.getByLabelText("Avançar um capítulo de Berserk")).toBeTruthy();
  });

  it("o botão diz o modo aberto e o próximo, e anda com o toque", async () => {
    await abrir();
    expect(screen.getByLabelText("Ver em grade, agora em lista")).toBeTruthy();
    fireEvent.press(botaoDoModo("grade"));
    expect(screen.getByLabelText("Ver em lombadas, agora em grade")).toBeTruthy();
    fireEvent.press(botaoDoModo("lombadas"));
    expect(screen.getByLabelText("Ver em lista, agora em lombadas")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Grade" })).toBeNull();
  });

  it("o modo, os filtros e a seleção têm 48 de alvo", async () => {
    await abrir();
    for (const botao of [
      botaoDoModo("grade"),
      screen.getByLabelText("Filtros e ordenação"),
      screen.getByLabelText("Selecionar várias obras"),
    ]) {
      const estilo = StyleSheet.flatten(botao.props.style as ViewStyle);
      expect([estilo.width, estilo.height]).toEqual([48, 48]);
    }
  });

  it("a seleção fica na fileira da busca, longe das abas", async () => {
    await abrir();
    const selecionar = screen.getByLabelText("Selecionar várias obras");
    const filtros = screen.getByLabelText("Filtros e ordenação");
    let fileira = selecionar.parent;
    while (fileira && !within(fileira).queryByLabelText("Filtros e ordenação")) {
      fileira = fileira.parent;
    }
    expect(fileira).not.toBeNull();
    expect(within(fileira!).getByLabelText("Filtros e ordenação")).toBe(filtros);
    expect(within(fileira!).queryAllByRole("button", { name: "Todos" })).toHaveLength(0);
  });

  it("abaixo de 360, as abas ficam mais justas", async () => {
    const folga = () =>
      StyleSheet.flatten(
        screen.getAllByRole("button", { name: "Lendo" })[0]!.props.style as ViewStyle
      ).paddingHorizontal;
    const janela = Dimensions.get("window");
    await abrir();
    expect(folga()).toBe(14);
    screen.unmount();
    act(() => Dimensions.set({ window: { ...janela, width: 320 } }));
    try {
      await abrir();
      expect(folga()).toBe(10);
    } finally {
      act(() => Dimensions.set({ window: janela }));
    }
  });
});

describe("tocar numa obra", () => {
  it("abrir leva ao detalhe", async () => {
    await abrir();
    fireEvent.press(cartao("Berserk"));
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/obra/[id]", params: { id: "o1" } });
  });

  // ---------- o + mora na barra de abas (ADR 0062) ----------
  // O + redondo flutuava no canto e cobria o último cartão e a barra de
  // seleção. Adicionar é o + do meio da barra de abas, o mesmo em toda aba
  // (testado em `topo-e-abas`); a Estante não desenha outro.
  it("a Estante não tem um + flutuante seu", async () => {
    await abrir();
    sumiu(screen.queryByLabelText("Adicionar obra à estante"));
    sumiu(screen.queryByLabelText("Adicionar obra"));
  });

  // Passo 16b (ADR 0057): a fileira de abas é a do site, com a contagem
  // dentro; o nome continua sendo só o da aba, e a contagem vai no valor.
  it("cada aba diz quantas obras mostraria", async () => {
    await abrir();
    const valor = (nome: string) =>
      screen.getAllByRole("button", { name: nome })[0]!.props.accessibilityValue;
    expect(valor("Todos")).toMatchObject({ text: "3 obras" });
    expect(valor("Fila")).toMatchObject({ text: "1 obra" });
    expect(valor("Finalizados")).toMatchObject({ text: "1 obra" });
    expect(valor("Em pausa")).toMatchObject({ text: "0 obras" });
  });

  it("o + avança e relê", async () => {
    await abrir();
    mockRepo.todas.mockClear();
    await act(async () => {
      fireEvent.press(screen.getByLabelText("Avançar um capítulo de Berserk"));
    });
    expect(mockRepo.avancar).toHaveBeenCalledWith("ana", "o1");
    expect(mockRepo.todas).toHaveBeenCalledWith("ana");
  });

  it("o fim da obra avisa, e o desfazer volta aquela obra", async () => {
    const volta = { status: "lendo", chapter: 10 };
    mockRepo.avancar.mockResolvedValue({ capitulo: 11, mudou: true, fim: { volta } });
    await abrir();
    await act(async () => {
      fireEvent.press(screen.getByLabelText("Avançar um capítulo de Berserk"));
    });
    expect(screen.getByText('🏁 Chegou ao fim de "Berserk"!')).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByLabelText("Desfazer"));
    });
    expect(mockRepo.desfazerTodas).toHaveBeenCalledWith("ana", [{ id: "o1", volta }]);
    sumiu(screen.queryByText('🏁 Chegou ao fim de "Berserk"!'));
  });

  it("a gravação que falha é dita, e vai ao registro", async () => {
    mockRepo.avancar.mockRejectedValue(new Error("disco"));
    await abrir();
    await act(async () => {
      fireEvent.press(screen.getByLabelText("Avançar um capítulo de Berserk"));
    });
    expect(screen.getByText("Não foi possível salvar o capítulo. Tente de novo.")).toBeTruthy();
    expect(mockErro).toHaveBeenCalledWith("não foi possível salvar o capítulo", expect.any(Error));
  });

  it("a finalizada oferece o Reler no lugar do +, e o aviso desfaz", async () => {
    const volta = { status: "finalizado", releituras: [] };
    mockRepo.reler.mockResolvedValue({ mudanca: { releituras: ["2026-10-06"] }, volta });
    await abrir();
    sumiu(screen.queryByLabelText("Avançar um capítulo de Vagabond"));
    await act(async () => {
      fireEvent.press(screen.getByLabelText("Reler Vagabond do começo"));
    });
    expect(mockRepo.reler).toHaveBeenCalledWith("ana", "o2");
    expect(screen.getByText('"Vagabond" — 2ª vez começando agora.')).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByLabelText("Desfazer"));
    });
    expect(mockRepo.desfazerTodas).toHaveBeenCalledWith("ana", [{ id: "o2", volta }]);
  });

  it("a estrela favorita e desfavorita", async () => {
    await abrir();
    await act(async () => {
      fireEvent.press(screen.getByLabelText("Favoritar Berserk"));
    });
    expect(mockRepo.mudarCampos).toHaveBeenCalledWith("ana", "o1", { favorite: true });
    await act(async () => {
      fireEvent.press(screen.getByLabelText("Remover Monster dos favoritos"));
    });
    expect(mockRepo.mudarCampos).toHaveBeenCalledWith("ana", "o3", { favorite: false });
  });
});

// ---------- deslizar o cartão (Passo 16w, ADR 0072) ----------
// O dedo é simulado como o react-native-gesture-handler o entrega: começa,
// anda (com a distância e a velocidade) e solta. A decisão de "é de lado,
// ou é da lista" acontece no lado nativo, e não é simulada aqui: isso se
// confere no aparelho.
describe("deslizar o cartão", () => {
  const haptico = () =>
    (jest.requireMock("expo-haptics") as { selectionAsync: jest.Mock }).selectionAsync;

  // Anda até `dx` (passando pela metade) e solta em `soltarEm`. A velocidade
  // vem da distância e do tempo (`ms`), em pontos por segundo, como o RNGH.
  async function deslizar(id: string, dx: number, { ms = 300, soltarEm = dx } = {}) {
    const gesto = getByGestureTestId(`deslize-${id}`);
    const velocidade = (dx / ms) * 1000;
    await act(async () => {
      fireGestureHandler(gesto, [
        { state: State.BEGAN, translationX: 0, translationY: 0 },
        { state: State.ACTIVE, translationX: dx / 2, velocityX: velocidade },
        { state: State.ACTIVE, translationX: dx, velocityX: velocidade },
        { state: State.END, translationX: soltarEm, velocityX: velocidade },
      ]);
    });
  }

  beforeEach(() => {
    mockRepo.mudarEmLote.mockResolvedValue({ feitas: 1, barradas: 0, voltas: [] });
  });

  it("para a direita, além do limiar, avança um capítulo", async () => {
    await abrir();
    await deslizar("o1", 150);
    expect(mockRepo.avancar).toHaveBeenCalledWith("ana", "o1");
    expect(mockRepo.mudarEmLote).not.toHaveBeenCalled();
  });

  it("um deslize curto volta sem gravar nada", async () => {
    await abrir();
    await deslizar("o1", 40);
    expect(mockRepo.avancar).not.toHaveBeenCalled();
  });

  it("o peteleco rápido vale antes do limiar", async () => {
    await abrir();
    await deslizar("o1", 60, { ms: 40 });
    expect(mockRepo.avancar).toHaveBeenCalledWith("ana", "o1");
  });

  it("o dedo que volta antes de soltar desiste", async () => {
    await abrir();
    await deslizar("o1", 150, { soltarEm: 20 });
    expect(mockRepo.avancar).not.toHaveBeenCalled();
  });

  // O toque leve diz "soltando aqui, vale" — e de novo quando o dedo volta.
  it("cruzar o limiar dá o toque leve", async () => {
    await abrir();
    // Cada evento chega numa passada própria, e com o gesto da render atual.
    const passo = async (estado: State, dx: number) => {
      await act(async () => {
        fireGestureHandler(getByGestureTestId("deslize-o1"), [{ state: estado, translationX: dx }]);
      });
    };
    await passo(State.BEGAN, 0);
    await passo(State.ACTIVE, 50);
    expect(haptico()).not.toHaveBeenCalled();
    await passo(State.ACTIVE, 100);
    expect(haptico()).toHaveBeenCalledTimes(1);
  });

  it("para a esquerda, a obra lendo vai para Em pausa, e o Desfazer devolve", async () => {
    await abrir();
    await deslizar("o1", -150);
    expect(mockRepo.mudarEmLote).toHaveBeenCalledWith("ana", ["o1"], { status: "em_pausa" });
    expect(screen.getByText('"Berserk" foi para Em pausa.')).toBeTruthy();
    expect(mockRepo.avancar).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.press(screen.getByLabelText("Desfazer"));
    });
    expect(mockRepo.desfazerTodas).toHaveBeenCalledWith("ana", [
      { id: "o1", volta: { status: "lendo" } },
    ]);
  });

  it("a obra da Fila vai para Lendo pela esquerda", async () => {
    await abrir();
    await deslizar("o3", -150);
    expect(mockRepo.mudarEmLote).toHaveBeenCalledWith("ana", ["o3"], { status: "lendo" });
    expect(screen.getByText('"Monster" foi para Lendo.')).toBeTruthy();
  });

  // Recomeçar a contagem não pode sair de um gesto feito sem querer.
  it("a finalizada não desliza para lado nenhum", async () => {
    await abrir();
    await deslizar("o2", 150);
    await deslizar("o2", -150);
    expect(mockRepo.avancar).not.toHaveBeenCalled();
    expect(mockRepo.reler).not.toHaveBeenCalled();
    expect(mockRepo.mudarEmLote).not.toHaveBeenCalled();
  });

  it("na seleção, o cartão não desliza", async () => {
    await abrir();
    fireEvent.press(screen.getByLabelText("Selecionar várias obras"));
    sumiu(screen.queryByTestId("deslize-o1"));
  });

  it("na grade e nas lombadas não há deslize", async () => {
    await abrir();
    fireEvent.press(botaoDoModo("grade"));
    sumiu(screen.queryByTestId("deslize-o1"));
    fireEvent.press(botaoDoModo("lombadas"));
    sumiu(screen.queryByTestId("deslize-o1"));
  });

  it("quem não arrasta tem a mesma ação no cartão", async () => {
    await abrir();
    expect(cartao("Berserk").props.accessibilityActions).toEqual([
      { name: "mover", label: "Mover para Em pausa" },
    ]);
    expect(cartao("Vagabond").props.accessibilityActions).toBeUndefined();
    await act(async () => {
      fireEvent(cartao("Berserk"), "accessibilityAction", {
        nativeEvent: { actionName: "mover" },
      });
    });
    expect(mockRepo.mudarEmLote).toHaveBeenCalledWith("ana", ["o1"], { status: "em_pausa" });
  });

  // O "Desfazer" no cabeçalho ficava fora da tela de quem deslizou um
  // cartão no meio da estante.
  it("o aviso fica embaixo da lista, e não dentro dela", async () => {
    await abrir();
    await deslizar("o1", -150);
    const texto = '"Berserk" foi para Em pausa.';
    expect(screen.getByText(texto)).toBeTruthy();
    expect(within(screen.UNSAFE_getByType(FlatList)).queryByText(texto)).toBeNull();
  });
});

describe("a pasta", () => {
  const PASTA = [
    obra("p1", "Fullmetal 1", { serie: "Fullmetal" }),
    obra("p2", "Fullmetal 2", { serie: "Fullmetal" }),
    BERSERK,
  ];

  it("duas obras da mesma série viram uma pasta, que abre e fecha", async () => {
    await abrir(PASTA);
    semCartao("Fullmetal 1");
    fireEvent.press(screen.getByLabelText("Abrir pasta Fullmetal com 2 obras"));
    expect(cartao("Fullmetal 1")).toBeTruthy();
    expect(cartao("Fullmetal 2")).toBeTruthy();
    semCartao("Berserk");
    expect(screen.getByText("2 obras")).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Fechar a pasta"));
    expect(cartao("Berserk")).toBeTruthy();
  });

  it("nas lombadas não há pasta", async () => {
    await abrir(PASTA);
    fireEvent.press(botaoDoModo("grade"));
    fireEvent.press(botaoDoModo("lombadas"));
    expect(screen.getByLabelText("Fullmetal 1, Lendo")).toBeTruthy();
  });
});

describe("a seleção", () => {
  it("'Selecionar' entra sem marcar nada, e o lote age sobre as marcadas", async () => {
    mockRepo.mudarEmLote.mockResolvedValue({ feitas: 2, barradas: 0, voltas: [] });
    await abrir();
    fireEvent.press(screen.getByLabelText("Selecionar várias obras"));
    expect(screen.getByText("Toque nas obras para marcar")).toBeTruthy();
    sumiu(screen.queryByLabelText("Selecionar várias obras"));
    fireEvent.press(screen.getByRole("checkbox", { name: "Berserk" }));
    fireEvent.press(screen.getByRole("checkbox", { name: "Monster" }));
    expect(screen.getByText("2 obras marcadas")).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByLabelText("Mover para Finalizado"));
    });
    expect(mockRepo.mudarEmLote).toHaveBeenCalledWith("ana", ["o1", "o3"], {
      status: "finalizado",
    });
    // a seleção sai antes de gravar
    sumiu(screen.queryByLabelText("Sair da seleção"));
  });

  it("segurar um card entra na seleção já com ele marcado", async () => {
    mockRepo.arquivarEmLote.mockResolvedValue({ arquivadas: 1, semEspaco: 0 });
    await abrir();
    fireEvent(cartao("Vagabond"), "longPress");
    expect(screen.getByText("1 obra marcada")).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByLabelText("Arquivar"));
    });
    expect(mockRepo.arquivarEmLote).toHaveBeenCalledWith("ana", ["o2"]);
  });

  it("favoritar em lote favorita as marcadas", async () => {
    mockRepo.mudarEmLote.mockResolvedValue({ feitas: 1, barradas: 0, voltas: [] });
    await abrir();
    fireEvent.press(screen.getByLabelText("Selecionar várias obras"));
    fireEvent.press(screen.getByRole("checkbox", { name: "Vagabond" }));
    await act(async () => {
      fireEvent.press(screen.getByLabelText("Favoritar"));
    });
    expect(mockRepo.mudarEmLote).toHaveBeenCalledWith("ana", ["o2"], { favorite: true });
  });

  it("desmarcar tira da lista, e sair da seleção não grava nada", async () => {
    await abrir();
    fireEvent.press(screen.getByLabelText("Selecionar várias obras"));
    fireEvent.press(screen.getByRole("checkbox", { name: "Berserk" }));
    expect(screen.getByText("1 obra marcada")).toBeTruthy();
    fireEvent.press(screen.getByRole("checkbox", { name: "Berserk" }));
    expect(screen.getByText("Toque nas obras para marcar")).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Sair da seleção"));
    sumiu(screen.queryByRole("checkbox", { name: "Berserk" }));
    expect(mockRepo.mudarEmLote).not.toHaveBeenCalled();
  });

  it("abrir o detalhe por cima não solta a seleção", async () => {
    await abrir();
    fireEvent.press(screen.getByLabelText("Selecionar várias obras"));
    mockAbasEmFoco = false;
    act(() => mockAoSair?.());
    expect(screen.getByLabelText("Sair da seleção")).toBeTruthy();
  });

  it("trocar de aba solta a seleção", async () => {
    await abrir();
    fireEvent.press(screen.getByLabelText("Selecionar várias obras"));
    expect(mockAoSair).not.toBeNull();
    act(() => mockAoSair?.());
    sumiu(screen.queryByLabelText("Sair da seleção"));
  });
});

// Pulado enquanto o puxar estiver desligado (PUXAR_LIGADO=false): a tela ficava preta.
describe.skip("o modo que fica e o puxar para atualizar", () => {
  it("trocar o modo guarda a escolha, por conta", async () => {
    await abrir();
    fireEvent.press(screen.getByRole("button", { name: "Grade" }));
    expect(mockGravarModo).toHaveBeenCalledWith("ana", "grade");
  });

  it("reabrir volta ao modo guardado", async () => {
    mockModoGuardado = "lombada";
    await abrir();
    await waitFor(() => expect(screen.getByLabelText("Berserk, Lendo")).toBeTruthy());
  });

  it("puxar a lista sincroniza e relê a estante", async () => {
    await abrir();
    const lista = screen.UNSAFE_getByType(FlatList);
    mockRepo.todas.mockClear();
    await act(async () => {
      await lista.props.refreshControl.props.aoPuxar();
    });
    expect(mockSincronizar).toHaveBeenCalledTimes(1);
    expect(mockRepo.todas).toHaveBeenCalledWith("ana");
  });

  it("sem rede o puxão termina e a estante segue como estava", async () => {
    await abrir();
    mockSincronizar.mockRejectedValueOnce(new Error("rede"));
    const lista = screen.UNSAFE_getByType(FlatList);
    await act(async () => {
      await lista.props.refreshControl.props.aoPuxar();
    });
    expect(cartao("Berserk")).toBeTruthy();
  });
});

describe("chegar de um gráfico das Estatísticas", () => {
  it("a nota mínima filtra e começa de filtros limpos", async () => {
    mockParams = { filtroNota: "8", vez: "1" };
    await abrir([
      obra("a", "Nota Dez", { rating: 10 }),
      obra("b", "Nota Cinco", { rating: 5 }),
      obra("c", "Sem Nota"),
    ]);
    expect(cartao("Nota Dez")).toBeTruthy();
    semCartao("Nota Cinco");
    semCartao("Sem Nota");
  });

  it("o gênero filtra por todas as grafias (modo 'ou')", async () => {
    mockParams = { filtroTags: JSON.stringify(["Ação", "acao"]), vez: "1" };
    await abrir([
      obra("a", "Com Ação", { tags: ["Ação"] }),
      obra("b", "Com Acao", { tags: ["acao"] }),
      obra("c", "Drama", { tags: ["Drama"] }),
    ]);
    expect(cartao("Com Ação")).toBeTruthy();
    expect(cartao("Com Acao")).toBeTruthy();
    semCartao("Drama");
  });

  it("sem pedido, ou com pedido inválido, a estante vem inteira", async () => {
    mockParams = { filtroNota: "abc", vez: "1" };
    await abrir();
    for (const nome of ["Berserk", "Vagabond", "Monster"]) expect(cartao(nome)).toBeTruthy();
  });
});

describe("organizar as marcadas: pasta e #tag", () => {
  const marcarVagabond = async () => {
    await abrir();
    fireEvent.press(screen.getByLabelText("Selecionar várias obras"));
    fireEvent.press(screen.getByRole("checkbox", { name: "Vagabond" }));
  };

  it("a pasta vai para as marcadas e a seleção sai", async () => {
    mockRepo.pastaEmLote.mockResolvedValue({ mudadas: 1 });
    await marcarVagabond();
    fireEvent.press(screen.getByLabelText("Pôr numa pasta"));
    fireEvent.changeText(screen.getByLabelText("Pasta para as obras marcadas"), "  Samurai ");
    await act(async () => {
      fireEvent.press(screen.getByLabelText("Aplicar"));
    });
    expect(mockRepo.pastaEmLote).toHaveBeenCalledWith("ana", ["o2"], "Samurai");
    sumiu(screen.queryByLabelText("Sair da seleção"));
    expect(await screen.findByText("1 obra na pasta “Samurai”.")).toBeTruthy();
  });

  it("pasta vazia tira da pasta", async () => {
    mockRepo.pastaEmLote.mockResolvedValue({ mudadas: 1 });
    await marcarVagabond();
    fireEvent.press(screen.getByLabelText("Pôr numa pasta"));
    await act(async () => {
      fireEvent.press(screen.getByLabelText("Aplicar"));
    });
    expect(mockRepo.pastaEmLote).toHaveBeenCalledWith("ana", ["o2"], null);
  });

  it("a tag entra sem o # e na grafia da estante", async () => {
    mockRepo.etiquetarEmLote.mockResolvedValue({ etiquetadas: 1, jaTinham: 0, cheias: 0 });
    await marcarVagabond();
    fireEvent.press(screen.getByLabelText("Aplicar uma tag"));
    fireEvent.changeText(screen.getByLabelText("Tag para as obras marcadas"), "#Isekai");
    await act(async () => {
      fireEvent.press(screen.getByLabelText("Aplicar"));
    });
    expect(mockRepo.etiquetarEmLote).toHaveBeenCalledWith("ana", ["o2"], "isekai");
    expect(await screen.findByText("#isekai em 1 obra.")).toBeTruthy();
  });

  it("tag inválida fica no formulário, com a frase, e não grava", async () => {
    await marcarVagabond();
    fireEvent.press(screen.getByLabelText("Aplicar uma tag"));
    fireEvent.changeText(screen.getByLabelText("Tag para as obras marcadas"), "_arquivada");
    await act(async () => {
      fireEvent.press(screen.getByLabelText("Aplicar"));
    });
    expect(screen.getByText(/do sistema/)).toBeTruthy();
    expect(mockRepo.etiquetarEmLote).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Sair da seleção")).toBeTruthy();
  });

  it("Voltar fecha o formulário sem gravar", async () => {
    await marcarVagabond();
    fireEvent.press(screen.getByLabelText("Pôr numa pasta"));
    fireEvent.press(screen.getByLabelText("Voltar para as ações"));
    expect(screen.getByLabelText("Favoritar")).toBeTruthy();
    expect(mockRepo.pastaEmLote).not.toHaveBeenCalled();
  });
});
