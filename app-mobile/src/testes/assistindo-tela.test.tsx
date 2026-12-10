import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import { BannerAssistindo } from "@/componentes/BannerAssistindo";
import { PopupForaDaEstante } from "@/componentes/PopupForaDaEstante";
import { StyleSheet } from "react-native";

import { ProvedorDeTema } from "@/design/tema";
import { cores } from "@/design/tokens";
import type { SessaoBruta } from "@/nucleo/assistindo";
import { ProvedorDeAssistindo } from "@/recursos/assistindo/contexto";
import { criarRepositorioDeAssistindo } from "@/recursos/assistindo/repositorio";
import type { Obra } from "@/recursos/estante/repositorio";
import { bancoDeTeste } from "@/testes/banco-de-teste";
import { uuidDeTeste } from "@/testes/uuid-de-teste";

const mockPush = jest.fn();
let mockPathname = "/";
jest.mock("expo-router", () => ({
  Stack: { Screen: () => null },
  useRouter: () => ({ push: mockPush, back: jest.fn() }),
  usePathname: () => mockPathname,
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
    mockPathname = "/";
  });

  afterEach(() => banco.fechar());

  it("marca automaticamente o ep. concluído, mostra aviso com Desfazer no BannerAssistindo e não remarca após desfazer", async () => {
    mockObras = [
      criarObra("mentalista", "O Mentalista", {
        chapter: 7,
        lastChapter: 151,
        temporada: 1,
        status: "lendo",
      }),
    ];
    mockRepoEstante.avancar.mockResolvedValueOnce({ capitulo: 8, mudou: true });

    await mockRepoAssistindo.registrarVisto("ana", {
      streaming: "disney",
      tipo: "episodio",
      filme: null,
      serie: "O Mentalista",
      temporada: 1,
      episodio: 8,
      tituloDoEpisodio: "A Linha Fina Vermelha",
      idNoStreaming: null,
      duracaoMs: 2_600_000,
      assistidoMs: 2_300_000,
      contadoEm: 1_000,
    });

    render(
      <ProvedorDeTema>
        <ProvedorDeAssistindo userId="ana">
          <BannerAssistindo />
        </ProvedorDeAssistindo>
      </ProvedorDeTema>
    );

    expect(
      await screen.findByText('"O Mentalista" foi para o ep. 8 automaticamente.')
    ).toBeTruthy();
    expect(mockRepoEstante.avancar).toHaveBeenCalledTimes(1);
    expect(mockRepoEstante.avancar).toHaveBeenCalledWith("ana", "mentalista", 1);

    await act(async () => {
      fireEvent.press(screen.getByText("Desfazer"));
    });
    expect(mockRepoEstante.avancar).toHaveBeenCalledWith("ana", "mentalista", -1);
    // Após desfazer, volta a oferecer confirmação manual em vez de remarcar em loop.
    expect(await screen.findByText("Você terminou O Mentalista · T1:E8")).toBeTruthy();
    expect(mockRepoEstante.avancar).toHaveBeenCalledTimes(2);
  });

  // Medido em dez/2026: a Netflix chama o E13 do Mentalista de "O quadro" e o
  // catálogo, de "Pinte de Vermelho". O app acha pelo próximo episódio (uma
  // sugestão); com o E12 contado da Netflix logo antes, marca sozinho.
  async function mentalistaNaNetflix(comE12: boolean) {
    mockObras = [
      criarObra("mentalista", "O Mentalista", { chapter: 12, lastChapter: 151, status: "lendo" }),
    ];
    // Só quando vai marcar: um valor não usado vazaria para o próximo teste.
    if (comE12) mockRepoEstante.avancar.mockResolvedValueOnce({ capitulo: 13, mudou: true });
    const agora = Date.now();
    await mockRepoAssistindo.salvarTmdbObras(
      "ana",
      [{ obraId: "mentalista", tmdbId: "5920", aliases: [] }],
      agora
    );
    await mockRepoAssistindo.salvarEpisodiosTemporada(
      "5920",
      1,
      [
        { numero: 12, nomePt: "Rum Vermelho", nomeEn: "Red Rum", duracaoMin: 42 },
        { numero: 13, nomePt: "Pinte de Vermelho", nomeEn: "Paint It Red", duracaoMin: 43 },
      ],
      agora
    );
    const netflix = {
      streaming: "netflix" as const,
      tipo: "episodio" as const,
      filme: null,
      serie: null,
      temporada: 1,
      idNoStreaming: null,
      duracaoMs: 42 * 60_000 + 30_000,
      assistidoMs: 36 * 60_000,
    };
    if (comE12) {
      await mockRepoAssistindo.registrarVisto("ana", {
        ...netflix,
        episodio: 12,
        tituloDoEpisodio: "Rum Vermelho",
        contadoEm: agora - 3_600_000,
      });
      const [e12] = await mockRepoAssistindo.listarVistos("ana");
      await mockRepoAssistindo.marcarVisto("ana", e12!.id, "mentalista");
    }
    await mockRepoAssistindo.registrarVisto("ana", {
      ...netflix,
      episodio: 13,
      tituloDoEpisodio: "O quadro",
      contadoEm: agora,
    });
    render(
      <ProvedorDeTema>
        <ProvedorDeAssistindo userId="ana">
          <BannerAssistindo />
        </ProvedorDeAssistindo>
      </ProvedorDeTema>
    );
  }

  it("Netflix com o título diferente do catálogo: continua a sessão e marca sozinho", async () => {
    await mentalistaNaNetflix(true);
    expect(
      await screen.findByText('"O Mentalista" foi para o ep. 13 automaticamente.')
    ).toBeTruthy();
    expect(mockRepoEstante.avancar).toHaveBeenCalledWith("ana", "mentalista", 1);
  });

  it("o mesmo episódio sem o anterior contado continua pedindo o toque", async () => {
    await mentalistaNaNetflix(false);
    expect(await screen.findByText(/O Mentalista/)).toBeTruthy();
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });
    expect(mockRepoEstante.avancar).not.toHaveBeenCalled();
  });

  it("com marcação automática desligada, BannerAssistindo mostra o episódio pendente, marca com 1 toque + Desfazer e dispensa", async () => {
    mockObras = [criarObra("mk", "Cavaleiro da Lua", { chapter: 1, status: "comecar" })];
    mockRepoEstante.avancar.mockResolvedValueOnce({ capitulo: 2, mudou: true });
    await mockRepoAssistindo.salvarMarcarAutomatico("ana", false);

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

  it("o banner mostra a capa da obra fora do leitor de tela, a faixa e o rótulo em verde", async () => {
    mockObras = [
      criarObra("mk", "Cavaleiro da Lua", {
        chapter: 1,
        status: "comecar",
        coverUrl: "https://capas.exemplo/cavaleiro.jpg",
      }),
    ];
    await mockRepoAssistindo.salvarMarcarAutomatico("ana", false);
    await mockRepoAssistindo.registrarVisto("ana", {
      streaming: "disney",
      tipo: "episodio",
      filme: null,
      serie: "Cavaleiro da Lua",
      temporada: 1,
      episodio: 2,
      tituloDoEpisodio: null,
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

    expect(screen.getByText("Você terminou Cavaleiro da Lua · T1:E2").props.numberOfLines).toBe(3);

    const verTodos = screen.getByLabelText("Ver todos os 2 episódios contados");
    expect(StyleSheet.flatten(verTodos.props.style)).toMatchObject({ minHeight: 48 });
    expect(
      StyleSheet.flatten(screen.getByTestId("fundo-do-ver-todos").props.style).backgroundColor
    ).toBe("transparent");

    expect(screen.queryByTestId("capa-do-banner-assistindo")).toBeNull();
    const capa = screen.getByTestId("capa-do-banner-assistindo", { includeHiddenElements: true });
    expect(capa.props.accessibilityElementsHidden).toBe(true);
    expect(capa.props.importantForAccessibility).toBe("no-hide-descendants");
    const imagem = capa.findAll(
      (n) => (n.props.source as { uri?: string } | undefined)?.uri !== undefined
    )[0];
    expect(imagem?.props.source.uri).toBe("https://capas.exemplo/cavaleiro.jpg");

    const faixa = screen.getByTestId("faixa-do-banner-assistindo", { includeHiddenElements: true });
    expect(StyleSheet.flatten(faixa.props.style)).toMatchObject({
      width: 4,
      backgroundColor: cores.claro.green,
    });

    const rotulo = screen.getByText("Disney+ · Assistido");
    expect(StyleSheet.flatten(rotulo.props.style)).toMatchObject({
      color: cores.claro.green,
      fontSize: 11,
      textTransform: "uppercase",
    });

    const dispensar = screen.getByLabelText("Dispensar Cavaleiro da Lua · T1:E2");
    expect(StyleSheet.flatten(dispensar.props.style)).toMatchObject({
      minWidth: 40,
      minHeight: 40,
    });
    expect(dispensar.props.hitSlop).toBe(8);
    expect(
      StyleSheet.flatten(screen.getByTestId("fundo-do-dispensar").props.style).backgroundColor
    ).toBe("transparent");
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

  it("em /assistindo, vincula manualmente sessão sem nome (Netflix) e marca automaticamente", async () => {
    mockObras = [criarObra("r6", "Round 6", { tipo: "serie", chapter: 0, status: "lendo" })];
    mockRepoEstante.avancar.mockResolvedValueOnce({ capitulo: 1, mudou: true });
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
    expect(screen.getByText(/vínculo salvo/)).toBeTruthy();
    expect(await screen.findByText("Já na estante")).toBeTruthy();
    expect(screen.getByLabelText("Tirar Round 6 da lista")).toBeTruthy();
    expect(mockRepoEstante.avancar).toHaveBeenCalledWith("ana", "r6", 1);
  });

  it("importa episódios detectados em segundo plano, marca automaticamente e permite ajustar interruptores", async () => {
    mockObras = [criarObra("mk", "Cavaleiro da Lua", { chapter: 1 })];
    mockRepoEstante.avancar.mockResolvedValueOnce({ capitulo: 2, mudou: true });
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

    expect(await screen.findByText("Já na estante")).toBeTruthy();
    expect(await screen.findByText("Cavaleiro da Lua")).toBeTruthy();
    expect(await screen.findByText("Disney+ · T1:E2")).toBeTruthy();
    expect(screen.queryByText("Esperando você")).toBeNull();
    expect(mockRepoEstante.avancar).toHaveBeenCalledWith("ana", "mk", 1);

    // Tirar da lista some com a linha e não mexe na estante.
    await act(async () => {
      fireEvent.press(screen.getByLabelText("Tirar Cavaleiro da Lua da lista"));
    });
    await waitFor(() => expect(screen.queryByText("Já na estante")).toBeNull());
    expect(mockRepoEstante.avancar).toHaveBeenCalledTimes(1);

    const interruptorAuto = screen.getByLabelText("Marcar automaticamente na estante");
    expect(interruptorAuto.props.value).toBe(true);
    await act(async () => {
      fireEvent(interruptorAuto, "valueChange", false);
    });
    expect(screen.getByLabelText("Marcar automaticamente na estante").props.value).toBe(false);
    await waitFor(async () => {
      expect(await mockRepoAssistindo.lerMarcarAutomatico("ana")).toBe(false);
    });

    const interruptor = screen.getByLabelText("Acompanhar em segundo plano");
    expect(interruptor.props.value).toBe(false);
    await act(async () => {
      fireEvent(interruptor, "valueChange", true);
    });
    expect(mockConfigurarSegundoPlano).toHaveBeenCalledWith(true);
    expect(screen.getByLabelText("Acompanhar em segundo plano").props.value).toBe(true);
  });

  it("já marcados: uma linha por obra, as três mais recentes, 'Mostrar mais' e 'Limpar'", async () => {
    mockObras = [
      criarObra("m", "O Mentalista", { chapter: 12 }),
      criarObra("d", "Dark", { chapter: 2 }),
      criarObra("o", "Overgeared", { tipo: "anime", chapter: 11 }),
      criarObra("b", "Bleach", { tipo: "anime", chapter: 7 }),
    ];
    const base = {
      streaming: "netflix" as const,
      tipo: "episodio" as const,
      filme: null,
      serie: null,
      temporada: 1,
      tituloDoEpisodio: null,
      idNoStreaming: null,
      duracaoMs: 2_600_000,
      assistidoMs: 2_500_000,
      contadoEm: 1_000,
    };
    const marcar = async (obraId: string, episodio: number, extra = {}) => {
      const v = await mockRepoAssistindo.registrarVisto("ana", { ...base, episodio, ...extra });
      await mockRepoAssistindo.marcarVisto("ana", v.id, obraId);
    };
    // A maratona do print: quatro episódios de O Mentalista, um sem a série.
    for (const ep of [9, 10, 11, 12]) {
      await marcar("m", ep, ep === 11 ? { tituloDoEpisodio: "Um caso pessoal" } : {});
    }
    await marcar("d", 2);
    await marcar("o", 11, { streaming: "crunchyroll", temporada: null });
    await marcar("b", 7, { streaming: "disney", temporada: 2 });

    render(
      <ProvedorDeTema>
        <ProvedorDeAssistindo userId="ana">
          <AssistindoAgora />
        </ProvedorDeAssistindo>
      </ProvedorDeTema>
    );

    expect(await screen.findByText("Já na estante")).toBeTruthy();
    expect(screen.getByText("7 marcados. Tirar da lista não muda nada na estante.")).toBeTruthy();
    expect(screen.getAllByLabelText(/^Tirar .* da lista$/)).toHaveLength(3);
    expect(screen.queryByText("Um caso pessoal")).toBeNull();

    await act(async () => {
      fireEvent.press(screen.getByText("Mostrar mais 1"));
    });
    expect(screen.getByText("O Mentalista")).toBeTruthy();
    expect(screen.getByText("Netflix · T1:E9 a E12")).toBeTruthy();
    expect(screen.getAllByLabelText(/^Tirar .* da lista$/)).toHaveLength(4);

    await act(async () => {
      fireEvent.press(screen.getByLabelText("Limpar a lista do que já está na estante"));
    });
    await waitFor(() => expect(screen.queryByText("Já na estante")).toBeNull());
    expect(mockRepoEstante.avancar).not.toHaveBeenCalled();
  });

  it("PopupForaDaEstante abre pop-up para filme concluído fora da estante e pré-preenche /obra/nova como finalizado", async () => {
    await mockRepoAssistindo.registrarVisto("ana", {
      streaming: "max",
      tipo: "filme",
      filme: "Duna: Parte Dois",
      serie: null,
      temporada: null,
      episodio: null,
      tituloDoEpisodio: null,
      idNoStreaming: null,
      duracaoMs: 9_000_000,
      assistidoMs: 8_200_000,
      contadoEm: 2_000,
    });

    render(
      <ProvedorDeTema>
        <ProvedorDeAssistindo userId="ana">
          <PopupForaDaEstante />
        </ProvedorDeAssistindo>
      </ProvedorDeTema>
    );

    expect(await screen.findByText("Adicionar filme à estante?")).toBeTruthy();
    expect(screen.getByText(/Duna: Parte Dois/)).toBeTruthy();

    await act(async () => {
      fireEvent.press(screen.getByText("Adicionar à estante"));
    });

    expect(mockPush).toHaveBeenCalledWith({
      pathname: "/obra/nova",
      params: { nome: "Duna: Parte Dois", tipo: "filme", status: "finalizado" },
    });
    await waitFor(() => expect(screen.queryByText("Adicionar filme à estante?")).toBeNull());
  });

  it("PopupForaDaEstante abre pop-up para série concluída fora da estante, passa capítulo e permite dispensar", async () => {
    await mockRepoAssistindo.registrarVisto("ana", {
      streaming: "disney",
      tipo: "episodio",
      filme: null,
      serie: "Andor",
      temporada: 1,
      episodio: 3,
      tituloDoEpisodio: "Reckoning",
      idNoStreaming: null,
      duracaoMs: 2_500_000,
      assistidoMs: 2_200_000,
      contadoEm: 3_000,
    });

    render(
      <ProvedorDeTema>
        <ProvedorDeAssistindo userId="ana">
          <PopupForaDaEstante />
        </ProvedorDeAssistindo>
      </ProvedorDeTema>
    );

    expect(await screen.findByText("Adicionar série à estante?")).toBeTruthy();
    expect(screen.getByText(/Andor.*T1:E3/)).toBeTruthy();

    await act(async () => {
      fireEvent.press(screen.getByText("Adicionar à estante"));
    });

    expect(mockPush).toHaveBeenCalledWith({
      pathname: "/obra/nova",
      params: { nome: "Andor", tipo: "serie", status: "lendo", capitulo: "3" },
    });
  });

  it("PopupForaDaEstante não aparece quando o usuário já está em /obra/nova e fecha ao tocar em Agora não", async () => {
    mockPathname = "/obra/nova";
    await mockRepoAssistindo.registrarVisto("ana", {
      streaming: "max",
      tipo: "filme",
      filme: "Interestelar",
      serie: null,
      temporada: null,
      episodio: null,
      tituloDoEpisodio: null,
      idNoStreaming: null,
      duracaoMs: 10_000_000,
      assistidoMs: 9_100_000,
      contadoEm: 4_000,
    });

    const { unmount } = render(
      <ProvedorDeTema>
        <ProvedorDeAssistindo userId="ana">
          <PopupForaDaEstante />
        </ProvedorDeAssistindo>
      </ProvedorDeTema>
    );

    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.queryByText("Adicionar filme à estante?")).toBeNull();
    unmount();

    mockPathname = "/";
    render(
      <ProvedorDeTema>
        <ProvedorDeAssistindo userId="ana">
          <PopupForaDaEstante />
        </ProvedorDeAssistindo>
      </ProvedorDeTema>
    );

    expect(await screen.findByText("Adicionar filme à estante?")).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByText("Agora não"));
    });
    await waitFor(() => expect(screen.queryByText("Adicionar filme à estante?")).toBeNull());
  });

  describe("o desenho do vazio e do pedido de acesso", () => {
    const montarTela = () =>
      render(
        <ProvedorDeTema>
          <ProvedorDeAssistindo userId="ana">
            <AssistindoAgora />
          </ProvedorDeAssistindo>
        </ProvedorDeTema>
      );

    it("sem nada tocando, a caixa tracejada mostra os quatro streamings e diz os nomes ao leitor de tela", async () => {
      montarTela();
      const vazio = await screen.findByTestId("vazio-do-assistindo");
      expect(StyleSheet.flatten(vazio.props.style)).toMatchObject({
        borderStyle: "dashed",
        borderWidth: 2,
        borderRadius: 8,
      });
      for (const nome of ["Netflix", "HBO Max", "Disney+", "Crunchyroll"]) {
        expect(screen.getByTestId(`selo-do-streaming-${nome}`)).toBeTruthy();
        expect(vazio.props.accessibilityLabel).toContain(nome);
      }
      expect(screen.getByText("Dê play num destes e o episódio aparece aqui.")).toBeTruthy();
    });

    it("sem acesso, o pedido vira um cartão com a faixa vermelha e a nota de privacidade à parte", async () => {
      mockAcesso = false;
      montarTela();
      expect(await screen.findByText("Abrir os Ajustes")).toBeTruthy();
      expect(
        StyleSheet.flatten(
          screen.getByTestId("faixa-do-acesso", { includeHiddenElements: true }).props.style
        )
      ).toMatchObject({ width: 4, backgroundColor: cores.claro.red });
      const nota = screen.getByTestId("nota-de-privacidade");
      expect(StyleSheet.flatten(nota.props.style)).toMatchObject({
        backgroundColor: cores.claro.surface2,
        borderRadius: 4,
      });
      expect(nota).toHaveTextContent(/O Estanty não lê as suas notificações/);
      expect(screen.getByTestId("cartao-do-acesso")).toHaveTextContent(/Abrir os Ajustes/);
    });
  });
});
