import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import type { ReactTestInstance } from "react-test-renderer";

import { Cartao } from "@/componentes/Cartao";
import { Capa } from "@/componentes/Capa";
import { ProvedorDeTema } from "@/design/tema";
import { criarSessaoLeitura } from "@/nucleo/sessaoLeitura";
import type { Obra } from "@/recursos/estante/repositorio";
import { criarRepositorioDaSessao, type RepositorioDaSessao } from "@/recursos/sessao/repositorio";
import { bancoDeTeste } from "@/testes/banco-de-teste";
import { sumiu } from "@/testes/esperar";

const cartaoDe = (no: ReactTestInstance) => {
  let atual: ReactTestInstance | null = no;
  while (atual && atual.type !== Cartao) atual = atual.parent;
  return atual;
};

// ---------- a aba Ler (Passo 14b, ADR 0049) ----------
// A tela inteira, com o hook de verdade e a sessão no SQLite em memória.
// O que só ela faz: a mesa, o + e o desfazer, o "nesta sessão" derivado
// das leituras, o encerrar que pergunta, a sessão antiga, a obra que saiu
// da estante e o aviso da permissão negada.
const mockPush = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn() }),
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
  notificationAsync: jest.fn(),
  NotificationFeedbackType: { Success: "success" },
}));
jest.mock("expo-keep-awake", () => ({
  activateKeepAwakeAsync: jest.fn(async () => undefined),
  deactivateKeepAwake: jest.fn(async () => undefined),
}));
const mockGarantir = jest.fn(async () => true);
jest.mock("@/recursos/sessao/avisosDoSistema", () => ({
  avisosDoSistema: { garantirPermissao: () => mockGarantir(), aplicar: async () => undefined },
}));
let mockRepoSessao: RepositorioDaSessao;
jest.mock("@/recursos/sessao/contexto", () => ({
  obterRepositorioDaSessao: async () => mockRepoSessao,
}));
const mockEstante = {
  porId: jest.fn(),
  listar: jest.fn(),
  avancar: jest.fn(),
  desfazer: jest.fn(async () => undefined),
  leituras: { todasDaObra: jest.fn() },
};
jest.mock("@/recursos/estante/contexto", () => ({ obterRepositorio: async () => mockEstante }));
jest.mock("@/dados/useUserId", () => ({ useUserId: () => "ana" }));
const mockErro = jest.fn();
jest.mock("@/seguranca/logger", () => ({
  registrar: { erro: (...a: unknown[]) => mockErro(...a), aviso: jest.fn(), info: jest.fn() },
}));

const Ler = (jest.requireActual("../../app/(abas)/ler") as { default: () => React.ReactElement })
  .default;

const ANA = "ana";
const MIN = 60_000;
const HORA = 60 * MIN;

const obra = (id: string, name: string, chapter = 10): Obra =>
  ({
    id,
    name,
    chapter,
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
  }) as Obra;

let estante: Record<string, Obra>;
// As leituras de cada obra, com o instante: o "nesta sessão" soma as que
// vieram depois de a sessão começar.
let leituras: Record<string, { created_at: string; delta: number }[]>;

const em = (ms: number) => new Date(ms).toISOString();

// Uma sessão que ficou no aparelho, começada há `ha` milissegundos.
async function gravada(obraId: string | null = "o1", ha = MIN) {
  await mockRepoSessao.gravar(ANA, criarSessaoLeitura(obraId, Date.now() - ha, ANA));
}

function abrir() {
  render(
    <ProvedorDeTema>
      <Ler />
    </ProvedorDeTema>
  );
}

beforeAll(async () => {
  mockRepoSessao = criarRepositorioDaSessao(bancoDeTeste());
  await mockRepoSessao.preparar();
  mockEstante.listar.mockResolvedValue([]);
  abrir();
  await screen.findByLabelText("Começar a ler");
  screen.unmount();
}, 30_000);

beforeEach(async () => {
  jest.clearAllMocks();
  mockRepoSessao = criarRepositorioDaSessao(bancoDeTeste());
  await mockRepoSessao.preparar();
  mockGarantir.mockResolvedValue(true);
  estante = { o1: obra("o1", "Berserk"), o2: obra("o2", "Vagabond") };
  leituras = { o1: [], o2: [] };
  mockEstante.porId.mockImplementation(async (_u: string, id: string) => estante[id] ?? null);
  mockEstante.listar.mockImplementation(async () => Object.values(estante));
  mockEstante.leituras.todasDaObra.mockImplementation(async (_u: string, id: string) => [
    ...(leituras[id] ?? []),
  ]);
});

describe("sem sessão", () => {
  it("o cartão de começar só informa: borda fina (ADR 0078)", async () => {
    abrir();
    const texto = await screen.findByText(/^Comece o cronômetro agora/);
    expect(cartaoDe(texto)?.props.discreto).toBe(true);
  });

  it("oferece começar, e a mesa com até 12 obras em 'Lendo'", async () => {
    for (let i = 3; i <= 14; i++) estante[`o${i}`] = obra(`o${i}`, `Obra ${i}`);
    abrir();
    expect(await screen.findByLabelText("Começar a ler")).toBeTruthy();
    expect(await screen.findByLabelText("Ler Berserk, cap. 10")).toBeTruthy();
    expect(mockEstante.listar).toHaveBeenCalledWith(ANA, { ordem: "recent" });
    expect(screen.getAllByLabelText(/^Ler /)).toHaveLength(12);
    expect(screen.queryByLabelText("Ler Obra 13, cap. 10")).toBeNull();
  });

  it("cada obra da mesa tem capa, status e capítulo; a barra só com total", async () => {
    estante.o2 = { ...obra("o2", "Vagabond", 29), lastChapter: 421, status: "em_pausa" };
    abrir();
    expect(
      await screen.findByText("Comece o cronômetro agora ou toque numa obra abaixo.")
    ).toBeTruthy();
    expect(await screen.findByLabelText("Ler Vagabond, cap. 29")).toBeTruthy();
    expect(screen.UNSAFE_getAllByType(Capa)).toHaveLength(2);
    expect(screen.getByText("Lendo · cap. 10")).toBeTruthy();
    expect(screen.getByText("Em pausa · cap. 29 de 421")).toBeTruthy();
    expect(
      screen.getByTestId("progresso-da-mesa-o2", { includeHiddenElements: true })
    ).toBeTruthy();
    expect(
      screen.queryByTestId("progresso-da-mesa-o1", { includeHiddenElements: true })
    ).toBeNull();
  });

  it("sem obra nenhuma, diz isso e leva a adicionar uma", async () => {
    mockEstante.listar.mockResolvedValue([]);
    abrir();
    expect(await screen.findByText("Nenhuma obra para ler agora.")).toBeTruthy();
    expect(screen.getByText("Comece o cronômetro agora.")).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "Adicionar obra" }));
    expect(mockPush).toHaveBeenCalledWith("/obra/nova");
  });

  it("quem tem tudo na Fila vê a Fila, e a busca acha qualquer obra", async () => {
    estante.o1 = { ...obra("o1", "Berserk"), status: "comecar" };
    for (let i = 3; i <= 20; i++)
      estante[`o${i}`] = { ...obra(`o${i}`, `Obra ${i}`), status: "comecar" };
    abrir();
    expect(await screen.findByLabelText("Ler Berserk, cap. 10")).toBeTruthy();
    expect(screen.getAllByLabelText(/^Ler /).length).toBeLessThanOrEqual(12);
    fireEvent.changeText(screen.getByLabelText("Buscar obra"), "Obra 20");
    expect(await screen.findByLabelText("Ler Obra 20, cap. 10")).toBeTruthy();
    expect(screen.getAllByLabelText(/^Ler /)).toHaveLength(1);
    fireEvent.changeText(screen.getByLabelText("Buscar obra"), "zzz");
    expect(await screen.findByText("Nenhuma obra com esse nome.")).toBeTruthy();
  });

  it("tocar uma obra da mesa começa a sessão com ela", async () => {
    abrir();
    fireEvent.press(await screen.findByLabelText("Ler Berserk, cap. 10"));
    expect(await screen.findByRole("header", { name: "Lendo" })).toBeTruthy();
    expect(await screen.findByText("Berserk")).toBeTruthy();
    expect(await screen.findByText("Nada registrado nesta sessão ainda.")).toBeTruthy();
    expect((await mockRepoSessao.ler(ANA, Date.now())).sessao?.obraId).toBe("o1");
  });

  it("'Começar a ler' é a sessão só com o cronômetro", async () => {
    abrir();
    fireEvent.press(await screen.findByLabelText("Começar a ler"));
    expect(await screen.findByText("Sessão só com o cronômetro.")).toBeTruthy();
    expect(screen.getByLabelText("Escolher a obra")).toBeTruthy();
  });

  it("a falha ao ler a mesa vai ao registro", async () => {
    mockEstante.listar.mockRejectedValue(new Error("banco"));
    abrir();
    await waitFor(() =>
      expect(mockErro).toHaveBeenCalledWith("não foi possível ler a mesa", expect.any(Error))
    );
  });
});

describe("nesta sessão", () => {
  it("soma só o que foi lido depois de a sessão começar", async () => {
    leituras.o1 = [
      { created_at: em(Date.now() - 2 * HORA), delta: 5 },
      { created_at: em(Date.now() - 30_000), delta: 2 },
    ];
    await gravada();
    abrir();
    expect(await screen.findByText("Nesta sessão: +2 cap.")).toBeTruthy();
    expect(mockEstante.leituras.todasDaObra).toHaveBeenCalledWith(ANA, "o1");
  });

  it("o +1 grava, relê a obra e a soma", async () => {
    await gravada();
    mockEstante.avancar.mockImplementation(async () => {
      estante.o1 = obra("o1", "Berserk", 11);
      (leituras.o1 ??= []).push({ created_at: em(Date.now()), delta: 1 });
      return { capitulo: 11, mudou: true };
    });
    abrir();
    expect(await screen.findByText("Nada registrado nesta sessão ainda.")).toBeTruthy();
    fireEvent.press(screen.getByLabelText("+1"));
    expect(await screen.findByText("Nesta sessão: +1 cap.")).toBeTruthy();
    expect(screen.getByLabelText("cap. 11")).toBeTruthy();
    expect(mockEstante.avancar).toHaveBeenCalledWith(ANA, "o1", 1);
  });

  it("o −1 manda voltar um", async () => {
    await gravada();
    mockEstante.avancar.mockResolvedValue({ capitulo: 9, mudou: true });
    abrir();
    fireEvent.press(await screen.findByLabelText("−1"));
    await waitFor(() => expect(mockEstante.avancar).toHaveBeenCalledWith(ANA, "o1", -1));
  });

  it("a soma de uma obra não vale para a obra seguinte da mesma sessão", async () => {
    leituras.o1 = [{ created_at: em(Date.now() - 30_000), delta: 2 }];
    await gravada();
    abrir();
    expect(await screen.findByText("Nesta sessão: +2 cap.")).toBeTruthy();
    // A soma da obra nova demora: até ela chegar, a velha não pode valer.
    mockEstante.leituras.todasDaObra.mockImplementation(() => new Promise(() => {}));
    fireEvent.press(screen.getByLabelText("Trocar a obra"));
    fireEvent.press(await screen.findByLabelText("Ler Vagabond, cap. 10"));
    expect(await screen.findByText("Vagabond")).toBeTruthy();
    expect(screen.getByText("Nada registrado nesta sessão ainda.")).toBeTruthy();
  });

  it("a falha da soma vai ao registro", async () => {
    mockEstante.leituras.todasDaObra.mockRejectedValue(new Error("banco"));
    await gravada();
    abrir();
    await waitFor(() =>
      expect(mockErro).toHaveBeenCalledWith("não foi possível somar a sessão", expect.any(Error))
    );
  });
});

describe("o aviso do capítulo", () => {
  it("o fim da obra avisa, e desfazer volta", async () => {
    const volta = { status: "lendo", chapter: 10 };
    await gravada();
    mockEstante.avancar.mockResolvedValue({ capitulo: 11, mudou: true, fim: { volta } });
    abrir();
    fireEvent.press(await screen.findByLabelText("+1"));
    expect(await screen.findByText('🏁 Chegou ao fim de "Berserk"!')).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Desfazer"));
    await waitFor(() => sumiu(screen.queryByText('🏁 Chegou ao fim de "Berserk"!')));
    expect(mockEstante.desfazer).toHaveBeenCalledWith(ANA, "o1", volta);
  });

  it("a falha do + é dita, e vai ao registro", async () => {
    await gravada();
    mockEstante.avancar.mockRejectedValue(new Error("banco"));
    abrir();
    fireEvent.press(await screen.findByLabelText("+1"));
    expect(
      await screen.findByText("Não foi possível registrar o progresso. Tente de novo.")
    ).toBeTruthy();
    expect(mockErro).toHaveBeenCalledWith(
      "não foi possível registrar o progresso",
      expect.any(Error)
    );
  });

  it("a falha do desfazer é dita, e o desfazer continua lá", async () => {
    await gravada();
    mockEstante.avancar.mockResolvedValue({
      capitulo: 11,
      mudou: true,
      fim: { volta: { status: "lendo", chapter: 10 } },
    });
    mockEstante.desfazer.mockRejectedValueOnce(new Error("banco"));
    abrir();
    fireEvent.press(await screen.findByLabelText("+1"));
    fireEvent.press(await screen.findByLabelText("Desfazer"));
    expect(await screen.findByText("Não foi possível desfazer. Tente de novo.")).toBeTruthy();
    expect(screen.getByLabelText("Desfazer")).toBeTruthy();
    expect(mockErro).toHaveBeenCalledWith("não foi possível desfazer", expect.any(Error));
  });
});

describe("encerrar", () => {
  it("pergunta, dizendo o que foi lido, e só encerra no botão", async () => {
    leituras.o1 = [{ created_at: em(Date.now() - 30_000), delta: 2 }];
    await gravada();
    abrir();
    expect(await screen.findByText("Nesta sessão: +2 cap.")).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Encerrar"));
    // A pergunta é a `Confirmacao` do app, e não o Alert do sistema.
    expect(screen.getByRole("header", { name: "Encerrar a sessão?" })).toBeTruthy();
    expect(screen.getByText("Nesta sessão: +2 cap. O progresso já está salvo.")).toBeTruthy();
    expect((await mockRepoSessao.ler(ANA, Date.now())).sessao).not.toBeNull();
    // o "Encerrar" da confirmação é o último: o do painel vem antes
    const botoes = screen.getAllByRole("button", { name: "Encerrar" });
    await act(async () => {
      fireEvent.press(botoes[botoes.length - 1]!);
    });
    expect(await screen.findByLabelText("Começar a ler")).toBeTruthy();
    expect((await mockRepoSessao.ler(ANA, Date.now())).sessao).toBeNull();
  });

  it("a unidade sem ponto ganha o ponto da frase", async () => {
    estante.o1 = { ...obra("o1", "Akira"), tipo: "filme" } as Obra;
    leituras.o1 = [{ created_at: em(Date.now() - 30_000), delta: 30 }];
    await gravada();
    abrir();
    expect(await screen.findByText("Nesta sessão: +30 min")).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Encerrar"));
    expect(screen.getByText("Nesta sessão: +30 min. O progresso já está salvo.")).toBeTruthy();
  });

  it("sem nada lido, diz que o cronômetro para", async () => {
    await gravada();
    abrir();
    expect(await screen.findByText("Nada registrado nesta sessão ainda.")).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Encerrar"));
    expect(screen.getByText("O cronômetro para e a sessão sai do aparelho.")).toBeTruthy();
  });
});

describe("a sessão em curso", () => {
  it("pausar e retomar", async () => {
    await gravada();
    abrir();
    fireEvent.press(await screen.findByLabelText("Pausar a sessão"));
    expect(await screen.findByRole("header", { name: "Sessão pausada" })).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Retomar a sessão"));
    expect(await screen.findByRole("header", { name: "Lendo" })).toBeTruthy();
  });

  it("a obra que saiu da estante é dita", async () => {
    await gravada("sumiu");
    abrir();
    expect(
      await screen.findByText(
        "A obra desta sessão saiu da estante. Escolha outra ou siga só com o cronômetro."
      )
    ).toBeTruthy();
  });

  it("com as notificações negadas, a tela diz que o fim só aparece com o app aberto", async () => {
    mockGarantir.mockResolvedValue(false);
    await gravada();
    abrir();
    fireEvent.press(await screen.findByLabelText("25 min"));
    expect(await screen.findByText(/As notificações estão desligadas para o Estanty/)).toBeTruthy();
  });

  it("antes do primeiro cronômetro, e com elas permitidas, a tela não diz nada", async () => {
    await gravada();
    abrir();
    // a permissão ainda nem foi pedida: não há o que avisar
    expect(await screen.findByRole("header", { name: "Lendo" })).toBeTruthy();
    sumiu(screen.queryByText(/As notificações estão desligadas/));
    fireEvent.press(screen.getByLabelText("25 min"));
    await waitFor(() => expect(mockGarantir).toHaveBeenCalled());
    sumiu(screen.queryByText(/As notificações estão desligadas/));
  });
});

describe("a sessão de mais de 24 horas", () => {
  it("pergunta, e retomar volta à leitura", async () => {
    await gravada("o1", 25 * HORA);
    abrir();
    expect(await screen.findByText("Há uma sessão de mais de 24 horas.")).toBeTruthy();
    sumiu(screen.queryByLabelText("Encerrar"));
    fireEvent.press(screen.getByLabelText("Retomar"));
    expect(await screen.findByRole("header", { name: "Lendo" })).toBeTruthy();
  });

  it("descartar a tira do aparelho", async () => {
    await gravada("o1", 25 * HORA);
    abrir();
    fireEvent.press(await screen.findByLabelText("Descartar"));
    expect(await screen.findByLabelText("Começar a ler")).toBeTruthy();
    expect((await mockRepoSessao.ler(ANA, Date.now())).sessao).toBeNull();
  });
});

describe("ao terminar", () => {
  it("as preferências ficam no aparelho", async () => {
    abrir();
    const vibrar = await screen.findByLabelText("Vibrar");
    await act(async () => {
      fireEvent(vibrar, "valueChange", false);
    });
    await waitFor(async () => expect((await mockRepoSessao.preferencias()).vibrar).toBe(false));
    await act(async () => {
      fireEvent(screen.getByLabelText("Manter a tela acesa enquanto lê"), "valueChange", true);
    });
    await waitFor(async () => expect((await mockRepoSessao.preferencias()).telaAcesa).toBe(true));
  });
});
