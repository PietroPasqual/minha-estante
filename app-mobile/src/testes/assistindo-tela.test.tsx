import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import { BannerAssistindo } from "@/componentes/BannerAssistindo";
import { ProvedorDeTema } from "@/design/tema";
import type { SessaoBruta } from "@/nucleo/assistindo";
import { ProvedorDeAssistindo } from "@/recursos/assistindo/contexto";
import { criarRepositorioDeAssistindo } from "@/recursos/assistindo/repositorio";
import type { Obra } from "@/recursos/estante/repositorio";
import { bancoDeTeste } from "@/testes/banco-de-teste";
import { uuidDeTeste } from "@/testes/uuid-de-teste";

const mockPush = jest.fn();
jest.mock("expo-router", () => ({
  Stack: { Screen: () => null },
  useRouter: () => ({ push: mockPush, back: jest.fn() }),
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

let mockAcesso = true;
let mockSessoes: SessaoBruta[] = [];
let mockSegundoPlano = false;
let mockFilaBg: { sessao: SessaoBruta; assistidoMs: number; contadoEm: number }[] = [];
const mockConfigurarSegundoPlano = jest.fn((ativado: boolean) => {
  mockSegundoPlano = ativado;
});
jest.mock("@/recursos/assistindo/nativo", () => ({
  disponivel: true,
  temAcesso: () => mockAcesso,
  abrirAjustesDeAcesso: jest.fn(),
  lerSessoes: () => mockSessoes,
  observarSessoes: () => () => {},
  segundoPlanoAtivo: () => mockSegundoPlano,
  configurarSegundoPlano: (ativado: boolean) => mockConfigurarSegundoPlano(ativado),
  drenarVistosEmSegundoPlano: () => {
    const lidos = mockFilaBg;
    mockFilaBg = [];
    return lidos;
  },
}));

let mockObras: Obra[] = [];
const mockRepoEstante = {
  todas: jest.fn(async () => mockObras),
  avancar: jest.fn(async (_u: string, _id: string, quanto = 1) => ({
    capitulo: 1 + quanto,
    mudou: true,
  })),
  mudarCampos: jest.fn(async () => ({})),
  desfazer: jest.fn(async () => undefined),
};
jest.mock("@/recursos/estante/contexto", () => ({
  obterRepositorio: async () => mockRepoEstante,
}));
jest.mock("@/recursos/descobrir/contexto", () => ({
  fonteDaDescoberta: () => ({
    rpc: async () => ({ data: [], error: null }),
    midia: async () => ({ data: null, error: null }),
    midias: async () => ({ data: [], error: null }),
    invocar: async () => ({ data: null, error: null }),
  }),
}));

let mockRepoAssistindo: ReturnType<typeof criarRepositorioDeAssistindo>;
jest.mock("@/recursos/assistindo/repositorio", () => {
  const real = jest.requireActual<typeof import("@/recursos/assistindo/repositorio")>(
    "@/recursos/assistindo/repositorio"
  );
  return {
    ...real,
    obterRepositorioDeAssistindo: async () => mockRepoAssistindo,
  };
});

const AssistindoAgora = (
  jest.requireActual("../../app/assistindo") as { default: () => React.ReactElement }
).default;

const T = (n: string) => `android.media.metadata.${n}`;

function criarObra(id: string, name: string, extra: Partial<Obra> = {}): Obra {
  return {
    id,
    name,
    chapter: 1,
    lastChapter: 12,
    status: "lendo",
    tipo: "serie",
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
    atualizadaEm: 1_000,
    ...extra,
  };
}

describe("ProvedorDeAssistindo, BannerAssistindo e fluxos de /assistindo", () => {
  let banco: ReturnType<typeof bancoDeTeste>;

  beforeEach(async () => {
    jest.clearAllMocks();
    banco = bancoDeTeste();
    let seq = 0;
    mockRepoAssistindo = criarRepositorioDeAssistindo(
      banco,
      () => Date.now(),
      () => uuidDeTeste((seq += 1))
    );
    await mockRepoAssistindo.preparar();
    mockAcesso = true;
    mockSessoes = [];
    mockSegundoPlano = false;
    mockFilaBg = [];
    mockObras = [];
  });

  afterEach(() => banco.fechar());

  it("BannerAssistindo mostra o episódio pendente, marca com 1 toque + Desfazer e dispensa", async () => {
    mockObras = [criarObra("mk", "Cavaleiro da Lua", { chapter: 1, status: "comecar" })];
    mockRepoEstante.avancar.mockResolvedValueOnce({ capitulo: 2, mudou: true });

    await mockRepoAssistindo.registrarVisto("ana", {
      streaming: "disney",
      tipo: "episodio",
      filme: null,
      serie: "Cavaleiro da Lua",
      temporada: 1,
      episodio: 2,
      tituloDoEpisodio: "Invoque o Traje",
      idNoStreaming: null,
      duracaoMs: 3_000_000,
      assistidoMs: 2_600_000,
      contadoEm: 1_000,
    });
    await mockRepoAssistindo.registrarVisto("ana", {
      streaming: "max",
      tipo: "filme",
      filme: "Outro Filme",
      serie: null,
      temporada: null,
      episodio: null,
      tituloDoEpisodio: null,
      idNoStreaming: null,
      duracaoMs: 7_000_000,
      assistidoMs: 6_500_000,
      contadoEm: 500,
    });

    render(
      <ProvedorDeTema>
        <ProvedorDeAssistindo userId="ana">
          <BannerAssistindo />
        </ProvedorDeAssistindo>
      </ProvedorDeTema>
    );

    expect(await screen.findByText("Você terminou Cavaleiro da Lua · T1:E2")).toBeTruthy();
    expect(screen.getByText("Ver todos (2)")).toBeTruthy();

    await act(async () => {
      fireEvent.press(screen.getByText("Marcar o ep. 2"));
    });

    expect(mockRepoEstante.avancar).toHaveBeenCalledWith("ana", "mk", 1);
    expect(mockRepoEstante.mudarCampos).toHaveBeenCalledWith("ana", "mk", { status: "lendo" });
    expect(await screen.findByText('"Cavaleiro da Lua" foi para o ep. 2.')).toBeTruthy();

    await act(async () => {
      fireEvent.press(screen.getByText("Desfazer"));
    });
    expect(mockRepoEstante.avancar).toHaveBeenCalledWith("ana", "mk", -1);
    expect(mockRepoEstante.desfazer).toHaveBeenCalledWith(
      "ana",
      "mk",
      expect.objectContaining({ status: "comecar", chapter: 1 })
    );

    expect(await screen.findByText("Você terminou Cavaleiro da Lua · T1:E2")).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByLabelText("Dispensar Cavaleiro da Lua · T1:E2"));
    });
    await waitFor(() =>
      expect(screen.queryByText("Você terminou Cavaleiro da Lua · T1:E2")).toBeNull()
    );
  });

  it("em /assistindo, permite escolher em qual obra marcar quando há várias com o mesmo nome", async () => {
    mockObras = [
      criarObra("s1", "Cavaleiro da Lua", { tipo: "serie", chapter: 1 }),
      criarObra("a1", "Cavaleiro da Lua", { tipo: "anime", chapter: 0 }),
    ];
    mockSessoes = [
      {
        pacote: "com.disney.disneyplus",
        estado: 2,
        posicaoMs: 600_000,
        atualizadoEm: 1_000,
        velocidade: 1,
        agora: 2_000,
        metadata: {
          [T("TITLE")]: "Cavaleiro da Lua",
          [T("DISPLAY_SUBTITLE")]: "T1:E2 Invoque o Traje",
          [T("DURATION")]: 3_000_000,
        },
      },
    ];

    render(
      <ProvedorDeTema>
        <ProvedorDeAssistindo userId="ana">
          <AssistindoAgora />
        </ProvedorDeAssistindo>
      </ProvedorDeTema>
    );

    expect(await screen.findByText("2 obras com esse nome na estante")).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByText("Já vi: marcar o ep. 2"));
    });
    expect(mockRepoEstante.avancar).toHaveBeenCalledWith("ana", "s1", 1);
  });

  it("em /assistindo, navega para /obra/nova pré-preenchido quando está fora da estante", async () => {
    mockSessoes = [
      {
        pacote: "com.wbd.stream",
        estado: 2,
        posicaoMs: 100_000,
        atualizadoEm: 1_000,
        velocidade: 1,
        agora: 3_000,
        metadata: {
          [T("TITLE")]: "Duna: Parte Dois",
          [T("DISPLAY_TITLE")]: "Duna: Parte Dois",
          [T("DURATION")]: 9_000_000,
        },
      },
    ];

    render(
      <ProvedorDeTema>
        <ProvedorDeAssistindo userId="ana">
          <AssistindoAgora />
        </ProvedorDeAssistindo>
      </ProvedorDeTema>
    );

    expect(await screen.findByText("Não está na sua estante")).toBeTruthy();
    fireEvent.press(screen.getByText("Adicionar à estante"));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: "/obra/nova",
      params: { nome: "Duna: Parte Dois", tipo: "filme" },
    });
  });

  it("em /assistindo, vincula manualmente sessão sem nome (Netflix) e exibe selo de marcado", async () => {
    mockObras = [criarObra("r6", "Round 6", { tipo: "serie", chapter: 0, status: "lendo" })];
    await mockRepoAssistindo.registrarVisto("ana", {
      streaming: "netflix",
      tipo: "episodio",
      filme: null,
      serie: null,
      temporada: 1,
      episodio: 1,
      tituloDoEpisodio: "Luz Vermelha, Luz Verde",
      idNoStreaming: null,
      duracaoMs: 3_600_000,
      assistidoMs: 3_200_000,
      contadoEm: 4_000,
    });
    mockSessoes = [
      {
        pacote: "com.netflix.mediaclient",
        estado: 2,
        posicaoMs: 500_000,
        atualizadoEm: 1_000,
        velocidade: 1,
        agora: 4_000,
        metadata: {
          [T("TITLE")]: "Luz Vermelha, Luz Verde",
          [T("DISPLAY_SUBTITLE")]: "T1:E1 - Luz Vermelha, Luz Verde",
          [T("DURATION")]: 3_600_000,
        },
      },
    ];

    render(
      <ProvedorDeTema>
        <ProvedorDeAssistindo userId="ana">
          <AssistindoAgora />
        </ProvedorDeAssistindo>
      </ProvedorDeTema>
    );

    expect(await screen.findByText("Ainda não dá para achar na estante")).toBeTruthy();
    fireEvent.press(screen.getAllByText("Vincular a uma obra da estante")[0]!);
    const opcaoRound6 = await screen.findByLabelText("Vincular a Round 6");
    await act(async () => {
      fireEvent.press(opcaoRound6);
    });

    expect(await screen.findByText("Na sua estante: Round 6")).toBeTruthy();
    expect(screen.getByText(/vinculada por você/)).toBeTruthy();

    mockRepoEstante.avancar.mockResolvedValueOnce({ capitulo: 1, mudou: true });
    await act(async () => {
      fireEvent.press(screen.getAllByText("Marcar o ep. 1")[0]!);
    });
    expect(await screen.findByText("Marcado na estante ✓")).toBeTruthy();
  });

  it("importa episódios detectados em segundo plano e permite ligar o interruptor opt-in", async () => {
    mockObras = [criarObra("mk", "Cavaleiro da Lua", { chapter: 1 })];
    mockFilaBg = [
      {
        sessao: {
          pacote: "com.disney.disneyplus",
          estado: 3,
          posicaoMs: 2_800_000,
          atualizadoEm: 1_000,
          velocidade: 1,
          agora: 2_000,
          metadata: {
            [T("TITLE")]: "Cavaleiro da Lua",
            [T("DISPLAY_SUBTITLE")]: "T1:E2 Invoque o Traje",
            [T("DURATION")]: 3_000_000,
          },
        },
        assistidoMs: 2_600_000,
        contadoEm: 9_000,
      },
    ];

    render(
      <ProvedorDeTema>
        <ProvedorDeAssistindo userId="ana">
          <AssistindoAgora />
        </ProvedorDeAssistindo>
      </ProvedorDeTema>
    );

    expect(await screen.findByText("Contados agora")).toBeTruthy();
    expect(await screen.findByText("Cavaleiro da Lua")).toBeTruthy();

    const interruptor = screen.getByLabelText("Acompanhar em segundo plano");
    expect(interruptor.props.value).toBe(false);
    await act(async () => {
      fireEvent(interruptor, "valueChange", true);
    });
    expect(mockConfigurarSegundoPlano).toHaveBeenCalledWith(true);
    expect(screen.getByLabelText("Acompanhar em segundo plano").props.value).toBe(true);
  });
});
