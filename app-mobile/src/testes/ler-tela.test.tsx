import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { AccessibilityInfo, Linking } from "react-native";
import type { ReactTestInstance } from "react-test-renderer";

import { Cartao } from "@/componentes/Cartao";
import { Capa } from "@/componentes/Capa";
import { ProvedorDeTema } from "@/design/tema";
import { resumirSemana } from "@/nucleo/resumo";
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
// das leituras, o encerrar que pergunta (ou o recibo), a sessão antiga, a
// obra que saiu da estante e o aviso da permissão negada. E o desenho do
// Modo Foco (ADR 0085): o topo com o relógio e a engrenagem, o cartão da
// obra com o número que se digita, o salto, a meta, o link e a anotação.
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
  impactAsync: jest.fn(),
  NotificationFeedbackType: { Success: "success" },
  ImpactFeedbackStyle: { Light: "light", Medium: "medium" },
}));
const mockImpacto = (jest.requireMock("expo-haptics") as { impactAsync: jest.Mock }).impactAsync;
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
  reler: jest.fn(),
  mudarNota: jest.fn(async () => undefined),
  desfazer: jest.fn(async () => undefined),
  leituras: { todasDaObra: jest.fn(), desde: jest.fn() },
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
  // A história inteira, para a semana do recibo.
  mockEstante.leituras.desde.mockImplementation(async () => Object.values(leituras).flat());
  // O + de verdade, em miniatura: anda o capítulo e grava a leitura.
  mockEstante.avancar.mockImplementation(async (_u: string, id: string, quanto: number) => {
    const atual = estante[id]!;
    estante[id] = { ...atual, chapter: atual.chapter + quanto };
    (leituras[id] ??= []).push({ created_at: em(Date.now()), delta: quanto });
    return { capitulo: atual.chapter + quanto, mudou: true };
  });
});

// O rodapé do cartão: o ritmo vivo, ou o convite enquanto nada foi lido.
const NADA_AINDA = "Nada registrado nesta sessão ainda — o ritmo aparece aqui.";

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
    // A capa pequena da lista de escolha (32 × 46).
    const capas = screen.UNSAFE_getAllByType(Capa);
    expect(capas).toHaveLength(2);
    for (const capa of capas) expect(capa.props).toMatchObject({ largura: 32, altura: 46 });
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
    expect(await screen.findByText(NADA_AINDA)).toBeTruthy();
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
    expect(await screen.findByText(/^\+2 cap\. · /)).toBeTruthy();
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
    expect(await screen.findByText(NADA_AINDA)).toBeTruthy();
    fireEvent.press(screen.getByLabelText("+1"));
    expect(await screen.findByText(/^\+1 cap\. · /)).toBeTruthy();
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
    expect(await screen.findByText(/^\+2 cap\. · /)).toBeTruthy();
    // A soma da obra nova demora: até ela chegar, a velha não pode valer.
    mockEstante.leituras.todasDaObra.mockImplementation(() => new Promise(() => {}));
    fireEvent.press(screen.getByLabelText("Trocar a obra"));
    fireEvent.press(await screen.findByLabelText("Ler Vagabond, cap. 10"));
    expect(await screen.findByText("Vagabond")).toBeTruthy();
    expect(screen.getByText(NADA_AINDA)).toBeTruthy();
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
  it("sem nada lido, pergunta, diz que o cronômetro para, e só encerra no botão", async () => {
    await gravada();
    abrir();
    expect(await screen.findByText(NADA_AINDA)).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Encerrar"));
    // A pergunta é a `Confirmacao` do app, e não o Alert do sistema.
    expect(screen.getByRole("header", { name: "Encerrar a sessão?" })).toBeTruthy();
    expect(screen.getByText("O cronômetro para e a sessão sai do aparelho.")).toBeTruthy();
    expect((await mockRepoSessao.ler(ANA, Date.now())).sessao).not.toBeNull();
    // o "Encerrar" da confirmação é o último: o da barra vem antes
    const botoes = screen.getAllByRole("button", { name: "Encerrar" });
    await act(async () => {
      fireEvent.press(botoes[botoes.length - 1]!);
    });
    expect(await screen.findByLabelText("Começar a ler")).toBeTruthy();
    expect((await mockRepoSessao.ler(ANA, Date.now())).sessao).toBeNull();
  });

  it("a sessão só de cronômetro também pergunta", async () => {
    await gravada(null);
    abrir();
    expect(await screen.findByText("Sessão só com o cronômetro.")).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Encerrar"));
    expect(screen.getByRole("header", { name: "Encerrar a sessão?" })).toBeTruthy();
  });
});

describe("o recibo da sessão", () => {
  it("com avanço, mostra de onde a onde, os três números e a semana", async () => {
    leituras.o1 = [
      { created_at: em(Date.now() - 2 * HORA), delta: 3 },
      { created_at: em(Date.now() - 30_000), delta: 2 },
    ];
    await gravada("o1", 10 * MIN);
    abrir();
    expect(await screen.findByText(/^\+2 cap\. · /)).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Encerrar"));
    expect(await screen.findByRole("header", { name: "Recibo da sessão" })).toBeTruthy();
    // Nada de pergunta: quem marcou capítulos já disse onde parou.
    expect(screen.queryByRole("header", { name: "Encerrar a sessão?" })).toBeNull();
    expect(screen.getByLabelText("De cap. 8 a cap. 10")).toBeTruthy();
    expect(screen.getByText("cap. 8 → cap. 10")).toBeTruthy();
    expect(screen.getByLabelText("Avanço: +2 cap.")).toBeTruthy();
    expect(screen.getByLabelText("Tempo: 10 min")).toBeTruthy();
    expect(screen.getByLabelText("Ritmo: ≈ 5 min/cap")).toBeTruthy();
    // A semana conta tudo o que foi lido nela (não só a sessão), com o
    // alvo padrão (30) enquanto o servidor não deu outro; e a sequência.
    // A conta esperada é a do núcleo: perto da virada da semana (segunda,
    // 1h) a leitura de 2 h atrás é da semana anterior.
    const semana = resumirSemana(Object.values(leituras).flat());
    expect(
      await screen.findByLabelText(`${semana.lidos} de 30 capítulos nesta semana`)
    ).toBeTruthy();
    expect(screen.getByText(`${semana.lidos} / 30`)).toBeTruthy();
    const dias = semana.streak === 1 ? "1 dia" : `${semana.streak} dias`;
    expect(
      screen.getByLabelText(
        `Sequência de ${dias}${semana.hojeLido ? ", com hoje já lido" : ", e hoje ainda não"}`
      )
    ).toBeTruthy();
    // Só a obra que acabou oferece avaliar.
    expect(screen.queryByLabelText("Avaliar / Resenhar")).toBeNull();
  });

  it("'Concluir sessão' encerra; 'Continuar lendo' fecha o recibo e a sessão segue", async () => {
    leituras.o1 = [{ created_at: em(Date.now() - 30_000), delta: 2 }];
    await gravada();
    abrir();
    expect(await screen.findByText(/^\+2 cap\. · /)).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Encerrar"));
    fireEvent.press(await screen.findByLabelText("Continuar lendo"));
    await waitFor(() => sumiu(screen.queryByRole("header", { name: "Recibo da sessão" })));
    expect((await mockRepoSessao.ler(ANA, Date.now())).sessao).not.toBeNull();

    fireEvent.press(screen.getByLabelText("Encerrar"));
    await act(async () => {
      fireEvent.press(await screen.findByLabelText("Concluir sessão"));
    });
    expect(await screen.findByLabelText("Começar a ler")).toBeTruthy();
    expect((await mockRepoSessao.ler(ANA, Date.now())).sessao).toBeNull();
  });

  it("no filme, o ritmo é um traço: 'min por min' não é ritmo de nada", async () => {
    estante.o1 = { ...obra("o1", "Akira"), tipo: "filme" } as Obra;
    leituras.o1 = [{ created_at: em(Date.now() - 30_000), delta: 30 }];
    await gravada();
    abrir();
    expect(await screen.findByText(/^\+30 min · /)).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Encerrar"));
    expect(await screen.findByLabelText("Avanço: +30 min")).toBeTruthy();
    expect(screen.getByLabelText("Ritmo: sem conta")).toBeTruthy();
    expect(screen.getByText("—")).toBeTruthy();
  });

  it("a obra que acabou na sessão oferece avaliar, que encerra e abre a obra", async () => {
    estante.o1 = { ...obra("o1", "Berserk", 40), lastChapter: 40, status: "finalizado" };
    leituras.o1 = [{ created_at: em(Date.now() - 30_000), delta: 2 }];
    await gravada();
    abrir();
    expect(await screen.findByText(/^\+2 cap\. · /)).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Encerrar"));
    await act(async () => {
      fireEvent.press(await screen.findByLabelText("Avaliar / Resenhar"));
    });
    expect(mockPush).toHaveBeenCalledWith("/obra/o1");
    await waitFor(async () =>
      expect((await mockRepoSessao.ler(ANA, Date.now())).sessao).toBeNull()
    );
  });

  it("a falha ao ler a semana vai ao registro, e o recibo fica sem ela", async () => {
    leituras.o1 = [{ created_at: em(Date.now() - 30_000), delta: 2 }];
    mockEstante.leituras.desde.mockRejectedValue(new Error("banco"));
    await gravada();
    abrir();
    expect(await screen.findByText(/^\+2 cap\. · /)).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Encerrar"));
    expect(await screen.findByRole("header", { name: "Recibo da sessão" })).toBeTruthy();
    await waitFor(() =>
      expect(mockErro).toHaveBeenCalledWith("não foi possível ler a semana", expect.any(Error))
    );
    expect(screen.queryByLabelText(/capítulos nesta semana/)).toBeNull();
    expect(screen.getByLabelText("Avanço: +2 cap.")).toBeTruthy();
  });
});

describe("a sessão em curso", () => {
  it("pausar e retomar", async () => {
    await gravada();
    abrir();
    fireEvent.press(await screen.findByLabelText("Pausar sessão"));
    expect(await screen.findByRole("header", { name: "Pausado" })).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Retomar sessão"));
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

describe("as preferências da sessão", () => {
  it("moram na engrenagem do topo, e ficam no aparelho", async () => {
    await gravada();
    abrir();
    // Fora da folha, a tela não mostra mais os interruptores.
    expect(await screen.findByRole("header", { name: "Lendo" })).toBeTruthy();
    expect(screen.queryByLabelText("Vibrar")).toBeNull();
    fireEvent.press(screen.getByLabelText("Preferências da sessão"));
    const vibrar = await screen.findByLabelText("Vibrar");
    await act(async () => {
      fireEvent(vibrar, "valueChange", false);
    });
    await waitFor(async () => expect((await mockRepoSessao.preferencias()).vibrar).toBe(false));
    await act(async () => {
      fireEvent(screen.getByLabelText("Manter a tela acesa"), "valueChange", true);
    });
    await waitFor(async () => expect((await mockRepoSessao.preferencias()).telaAcesa).toBe(true));
    fireEvent.press(screen.getByLabelText("Pronto"));
    await waitFor(() => sumiu(screen.queryByLabelText("Vibrar")));
  });
});

// ---------- o tique de 1 s só com algum número andando ----------
// Sem sessão, ou com ela pausada e sem cronômetro correndo, nenhum número
// da tela muda: o tique redesenharia a aba inteira a cada segundo por nada.
describe("o tique da tela", () => {
  const vivos = new Set<unknown>();
  beforeEach(() => {
    vivos.clear();
    const marcar = global.setInterval;
    const soltar = global.clearInterval;
    jest.spyOn(global, "setInterval").mockImplementation(((
      fn: () => void,
      ms?: number,
      ...resto: unknown[]
    ) => {
      const id = marcar(fn, ms, ...resto);
      if (ms === 1000) vivos.add(id);
      return id;
    }) as typeof setInterval);
    jest.spyOn(global, "clearInterval").mockImplementation(((id?: unknown) => {
      vivos.delete(id);
      soltar(id as Parameters<typeof clearInterval>[0]);
    }) as typeof clearInterval);
  });
  afterEach(() => jest.restoreAllMocks());

  it("sem sessão, não há tique", async () => {
    abrir();
    expect(await screen.findByLabelText("Ler Berserk, cap. 10")).toBeTruthy();
    expect(vivos.size).toBe(0);
  });

  it("lendo, há um; pausada, o tique para e o relógio fica no instante da pausa", async () => {
    await gravada();
    abrir();
    expect(await screen.findByRole("header", { name: "Lendo" })).toBeTruthy();
    expect(vivos.size).toBe(1);
    fireEvent.press(screen.getByLabelText("Pausar sessão"));
    expect(await screen.findByRole("header", { name: "Pausado" })).toBeTruthy();
    expect(vivos.size).toBe(0);
    expect(screen.getByLabelText(/^Tempo de sessão: 01:0\d$/)).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Retomar sessão"));
    expect(await screen.findByRole("header", { name: "Lendo" })).toBeTruthy();
    expect(vivos.size).toBe(1);
  });

  it("no intervalo a sessão não lê, mas a pausa conta: o tique segue", async () => {
    await gravada();
    abrir();
    fireEvent.press(await screen.findByRole("radio", { name: "Pausa" }));
    fireEvent.press(screen.getByLabelText("5 min"));
    expect(await screen.findByRole("header", { name: "Intervalo" })).toBeTruthy();
    expect(vivos.size).toBe(1);
  });
});

describe("o topo da sessão", () => {
  it("o selo do estado, o relógio que começa no zero e a engrenagem", async () => {
    await gravada();
    abrir();
    expect(await screen.findByRole("header", { name: "Lendo" })).toBeTruthy();
    expect(screen.getByText("● Lendo")).toBeTruthy();
    // Gravada há um minuto: o relógio diz 01:00 (e uns segundos do teste).
    expect(screen.getByLabelText(/^Tempo de sessão: 01:0\d$/)).toBeTruthy();
    expect(screen.getByLabelText("Preferências da sessão")).toBeTruthy();
  });

  it("o verbo é o do tipo da obra", async () => {
    estante.o1 = { ...obra("o1", "Frieren"), tipo: "anime" } as Obra;
    await gravada();
    abrir();
    expect(await screen.findByRole("header", { name: "Vendo" })).toBeTruthy();
  });

  it("retomar o foco com a sessão pausada retoma a sessão junto", async () => {
    await gravada();
    abrir();
    fireEvent.press(await screen.findByLabelText("25 min"));
    expect(await screen.findByLabelText(/^Foco: 25:00$|^Foco: 24:5\d$/)).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Pausar sessão"));
    expect(await screen.findByRole("header", { name: "Pausado" })).toBeTruthy();
    // O foco parou junto com a sessão: o botão dele retoma as duas coisas.
    fireEvent.press(await screen.findByLabelText("Retomar"));
    expect(await screen.findByRole("header", { name: "Lendo" })).toBeTruthy();
    expect(screen.getByLabelText("Pausar")).toBeTruthy();
  });

  it("a pausa é o intervalo, e voltar à leitura a encerra", async () => {
    await gravada();
    abrir();
    fireEvent.press(await screen.findByRole("radio", { name: "Pausa" }));
    fireEvent.press(screen.getByLabelText("5 min"));
    expect(await screen.findByRole("header", { name: "Intervalo" })).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Voltar à leitura"));
    expect(await screen.findByRole("header", { name: "Lendo" })).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Foco" })).toBeTruthy();
  });
});

describe("o cartão da obra", () => {
  it("capa de 52, a faixa do status, o tipo, o quanto e a barra fina", async () => {
    estante.o1 = { ...obra("o1", "Berserk", 29), lastChapter: 340 };
    await gravada();
    abrir();
    expect(await screen.findByText("Mangá/Manhwa · 29 de 340")).toBeTruthy();
    const capas = screen.UNSAFE_getAllByType(Capa);
    expect(capas).toHaveLength(1);
    expect(capas[0]!.props).toMatchObject({ largura: 52, altura: 76 });
    expect(screen.getByTestId("faixa-do-status", { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByTestId("barra-da-obra", { includeHiddenElements: true })).toBeTruthy();
    // O "Trocar" é pequeno, mas diz por extenso o que troca.
    expect(screen.getByLabelText("Trocar a obra")).toBeTruthy();
  });

  it("sem total, não há barra da obra", async () => {
    await gravada();
    abrir();
    expect(await screen.findByText("Mangá/Manhwa · 10")).toBeTruthy();
    expect(screen.queryByTestId("barra-da-obra", { includeHiddenElements: true })).toBeNull();
  });

  it("o +1 é o carimbo vermelho da tela", async () => {
    await gravada();
    abrir();
    const mais = await screen.findByLabelText("+1");
    expect(within(mais).getByTestId("sombra-do-carimbo")).toBeTruthy();
  });

  it("o +5 anda cinco de uma vez", async () => {
    await gravada();
    abrir();
    fireEvent.press(await screen.findByLabelText("Avançar 5 capítulos"));
    await waitFor(() => expect(mockEstante.avancar).toHaveBeenCalledWith(ANA, "o1", 5));
    expect(await screen.findByLabelText("cap. 15")).toBeTruthy();
    expect(await screen.findByText(/^\+5 cap\. · /)).toBeTruthy();
  });

  it("no livro o salto é de dez páginas", async () => {
    estante.o1 = { ...obra("o1", "Duna"), tipo: "livro" } as Obra;
    await gravada();
    abrir();
    fireEvent.press(await screen.findByLabelText("Avançar 10 páginas"));
    await waitFor(() => expect(mockEstante.avancar).toHaveBeenCalledWith(ANA, "o1", 10));
  });

  it("tocar no número abre o campo, e confirmar anda a diferença uma vez só", async () => {
    await gravada();
    abrir();
    fireEvent.press(await screen.findByLabelText("cap. 10"));
    const campo = screen.getByLabelText("Capítulo em que você está");
    expect(campo.props.value).toBe("10");
    fireEvent.changeText(campo, "15");
    fireEvent(campo, "submitEditing");
    // O campo que some ainda dispara o `blur`: ele não manda de novo.
    fireEvent(campo, "blur");
    expect(await screen.findByLabelText("cap. 15")).toBeTruthy();
    expect(mockEstante.avancar).toHaveBeenCalledTimes(1);
    expect(mockEstante.avancar).toHaveBeenCalledWith(ANA, "o1", 5);
  });

  it("sair do campo também grava; vírgula vale como ponto", async () => {
    await gravada();
    abrir();
    fireEvent.press(await screen.findByLabelText("cap. 10"));
    const campo = screen.getByLabelText("Capítulo em que você está");
    fireEvent.changeText(campo, "12,5");
    fireEvent(campo, "blur");
    await waitFor(() => expect(mockEstante.avancar).toHaveBeenCalledWith(ANA, "o1", 2.5));
  });

  it("o mesmo número, vazio ou negativo não muda nada", async () => {
    await gravada();
    abrir();
    for (const digitado of ["10", "", "-3", "abc"]) {
      fireEvent.press(await screen.findByLabelText("cap. 10"));
      const campo = screen.getByLabelText("Capítulo em que você está");
      fireEvent.changeText(campo, digitado);
      fireEvent(campo, "submitEditing");
    }
    expect(await screen.findByLabelText("cap. 10")).toBeTruthy();
    expect(mockEstante.avancar).not.toHaveBeenCalled();
  });

  it("a obra finalizada troca o +1 pelo Reler, que avisa e oferece desfazer", async () => {
    estante.o1 = { ...obra("o1", "Berserk", 40), lastChapter: 40, status: "finalizado" };
    const volta = { status: "finalizado", chapter: 40, releituras: [] };
    mockEstante.reler.mockImplementation(async () => {
      estante.o1 = { ...obra("o1", "Berserk", 0), lastChapter: 40, releituras: ["2026-12-09"] };
      return { mudanca: { chapter: 0, status: "lendo", releituras: ["2026-12-09"] }, volta };
    });
    await gravada();
    abrir();
    fireEvent.press(await screen.findByLabelText("Reler Berserk do começo"));
    expect(screen.queryByLabelText("+1")).toBeNull();
    expect(await screen.findByText(/^"Berserk" — \dª vez começando agora\.$/)).toBeTruthy();
    expect(mockEstante.reler).toHaveBeenCalledWith(ANA, "o1");
    expect(await screen.findByLabelText("+1")).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Desfazer"));
    await waitFor(() => expect(mockEstante.desfazer).toHaveBeenCalledWith(ANA, "o1", volta));
  });

  it("a falha do Reler é dita, e vai ao registro", async () => {
    estante.o1 = { ...obra("o1", "Berserk", 40), lastChapter: 40, status: "finalizado" };
    mockEstante.reler.mockRejectedValue(new Error("banco"));
    await gravada();
    abrir();
    fireEvent.press(await screen.findByLabelText("Reler Berserk do começo"));
    expect(await screen.findByText("Não foi possível recomeçar. Tente de novo.")).toBeTruthy();
    expect(mockErro).toHaveBeenCalledWith("não foi possível recomeçar a obra", expect.any(Error));
  });
});

describe("a meta da sessão", () => {
  const meta = async () => (await mockRepoSessao.ler(ANA, Date.now())).sessao?.metaSessao;

  it("as pílulas criam a meta na sessão; o × a tira", async () => {
    await gravada();
    abrir();
    fireEvent.press(await screen.findByLabelText("Meta de 3 capítulos nesta sessão"));
    expect(await screen.findByText("0 / 3 cap.")).toBeTruthy();
    await waitFor(async () => expect(await meta()).toBe(3));
    expect(screen.getByTestId("barra-da-meta", { includeHiddenElements: true })).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Tirar a meta da sessão"));
    expect(await screen.findByLabelText("Meta de 5 capítulos nesta sessão")).toBeTruthy();
    await waitFor(async () => expect(await meta()).toBeNull());
  });

  it("bater a meta é um marco: o toque médio, o selo e o aviso", async () => {
    const anunciar = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
    await gravada();
    abrir();
    fireEvent.press(await screen.findByLabelText("Meta de 3 capítulos nesta sessão"));
    expect(await screen.findByText("0 / 3 cap.")).toBeTruthy();
    expect(screen.queryByText("Meta da sessão batida ✓")).toBeNull();
    fireEvent.press(screen.getByLabelText("Avançar 5 capítulos"));
    expect(await screen.findByText("Meta da sessão batida ✓")).toBeTruthy();
    expect(screen.getByText("5 / 3 cap.")).toBeTruthy();
    expect(mockImpacto).toHaveBeenCalledWith("medium");
    expect(anunciar).toHaveBeenCalledWith("Meta da sessão batida");
    anunciar.mockRestore();
  });

  it("reabrir a sessão com a meta já batida mostra o selo, sem vibrar de novo", async () => {
    leituras.o1 = [{ created_at: em(Date.now() - 30_000), delta: 3 }];
    await mockRepoSessao.gravar(ANA, {
      ...criarSessaoLeitura("o1", Date.now() - MIN, ANA),
      metaSessao: 3,
    });
    abrir();
    expect(await screen.findByText("Meta da sessão batida ✓")).toBeTruthy();
    expect(mockImpacto).not.toHaveBeenCalled();
  });

  it("a obra finalizada não oferece meta", async () => {
    estante.o1 = { ...obra("o1", "Berserk", 40), lastChapter: 40, status: "finalizado" };
    await gravada();
    abrir();
    expect(await screen.findByLabelText("Reler Berserk do começo")).toBeTruthy();
    expect(screen.queryByText("Meta da sessão")).toBeNull();
  });
});

describe("os atalhos do cartão", () => {
  it("o link de verdade vira 'Abrir em <site> ↗', que abre fora do app", async () => {
    const abrirUrl = jest.spyOn(Linking, "openURL").mockResolvedValue(true);
    estante.o1 = { ...obra("o1", "Berserk"), link: "mangadex.org/title/berserk" };
    await gravada();
    abrir();
    expect(await screen.findByText("Abrir em mangadex.org ↗")).toBeTruthy();
    fireEvent.press(screen.getByRole("link", { name: "Abrir em mangadex.org" }));
    expect(abrirUrl).toHaveBeenCalledWith("https://mangadex.org/title/berserk");
    abrirUrl.mockRestore();
  });

  it("texto que não é endereço não vira botão", async () => {
    estante.o1 = { ...obra("o1", "Berserk"), link: "a banca da esquina" };
    await gravada();
    abrir();
    expect(await screen.findByLabelText("Anotar")).toBeTruthy();
    expect(screen.queryByText(/^Abrir em /)).toBeNull();
  });

  it("o link que não abre é dito", async () => {
    const abrirUrl = jest.spyOn(Linking, "openURL").mockRejectedValue(new Error("sem app"));
    estante.o1 = { ...obra("o1", "Berserk"), link: "https://mangadex.org/x" };
    await gravada();
    abrir();
    fireEvent.press(await screen.findByRole("link", { name: "Abrir em mangadex.org" }));
    expect(await screen.findByText("Não foi possível abrir o link.")).toBeTruthy();
    abrirUrl.mockRestore();
  });

  it("'Anotar' abre a anotação ali mesmo, e salva a mesma do detalhe", async () => {
    mockEstante.mudarNota.mockImplementation(async () => {
      estante.o1 = { ...estante.o1!, nota: "parei na luta" };
    });
    await gravada();
    abrir();
    fireEvent.press(await screen.findByLabelText("Anotar"));
    expect(screen.getByLabelText("Anotar").props.accessibilityState).toMatchObject({
      expanded: true,
    });
    const campo = screen.getByLabelText("Anotação de Berserk");
    // Nada mudou ainda: salvar fica apagado.
    expect(screen.getByLabelText("Salvar anotação").props.accessibilityState).toMatchObject({
      disabled: true,
    });
    fireEvent.changeText(campo, "parei na luta");
    await act(async () => {
      fireEvent.press(screen.getByLabelText("Salvar anotação"));
    });
    expect(mockEstante.mudarNota).toHaveBeenCalledWith(ANA, "o1", "parei na luta", false);
    expect(await screen.findByText("Anotação salva.")).toBeTruthy();
    expect(screen.queryByLabelText("Anotação de Berserk")).toBeNull();
  });

  it("a anotação pública avisa que aparece no perfil, e continua pública", async () => {
    estante.o1 = { ...obra("o1", "Berserk"), nota: "teoria", notaPublica: true };
    await gravada();
    abrir();
    fireEvent.press(await screen.findByLabelText("Anotar"));
    expect(screen.getByText("Esta anotação é pública: ela aparece no seu perfil.")).toBeTruthy();
    fireEvent.changeText(screen.getByLabelText("Anotação de Berserk"), "teoria nova");
    await act(async () => {
      fireEvent.press(screen.getByLabelText("Salvar anotação"));
    });
    expect(mockEstante.mudarNota).toHaveBeenCalledWith(ANA, "o1", "teoria nova", true);
  });

  it("apagar o texto apaga a anotação", async () => {
    estante.o1 = { ...obra("o1", "Berserk"), nota: "velha" };
    await gravada();
    abrir();
    fireEvent.press(await screen.findByLabelText("Anotar"));
    fireEvent.changeText(screen.getByLabelText("Anotação de Berserk"), "  ");
    await act(async () => {
      fireEvent.press(screen.getByLabelText("Salvar anotação"));
    });
    expect(await screen.findByText("Anotação apagada.")).toBeTruthy();
  });

  it("a falha ao salvar é dita, e o campo fica com o texto", async () => {
    mockEstante.mudarNota.mockRejectedValueOnce(new Error("banco"));
    await gravada();
    abrir();
    fireEvent.press(await screen.findByLabelText("Anotar"));
    fireEvent.changeText(screen.getByLabelText("Anotação de Berserk"), "parei");
    await act(async () => {
      fireEvent.press(screen.getByLabelText("Salvar anotação"));
    });
    expect(
      await screen.findByText("Não foi possível salvar a anotação. Tente de novo.")
    ).toBeTruthy();
    expect(screen.getByLabelText("Anotação de Berserk").props.value).toBe("parei");
    expect(mockErro).toHaveBeenCalledWith("não foi possível salvar a anotação", expect.any(Error));
  });

  it("'Fechar' recolhe o campo sem salvar", async () => {
    await gravada();
    abrir();
    fireEvent.press(await screen.findByLabelText("Anotar"));
    fireEvent.press(screen.getByLabelText("Fechar"));
    expect(screen.queryByLabelText("Anotação de Berserk")).toBeNull();
    expect(mockEstante.mudarNota).not.toHaveBeenCalled();
  });
});
