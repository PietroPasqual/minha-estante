import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { Dimensions, Linking, StyleSheet } from "react-native";
import type { ReactTestInstance } from "react-test-renderer";

import { Capa } from "@/componentes/Capa";
import { Cartao } from "@/componentes/Cartao";
import { Esqueleto } from "@/componentes/Esqueleto";
import { IconeLapis } from "@/componentes/Icones";
import { ProvedorDeTema } from "@/design/tema";
import { ALTURA_DO_CONTROLE, borda, cores, familias } from "@/design/tokens";
import { criarSessaoLeitura } from "@/nucleo/sessaoLeitura";
import type { Obra } from "@/recursos/estante/repositorio";
import { criarRepositorioDaSessao, type RepositorioDaSessao } from "@/recursos/sessao/repositorio";
import { bancoDeTeste } from "@/testes/banco-de-teste";

// ---------- o detalhe leva à edição e abre o link (ADR 0034) ----------
const mockEmpurrar = jest.fn();
const mockVoltar = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockEmpurrar, back: mockVoltar }),
  useLocalSearchParams: () => ({ id: "o1" }),
  useFocusEffect: (efeito: () => void) => {
    (jest.requireActual("react") as typeof import("react")).useEffect(efeito, []);
  },
  Stack: { Screen: () => null },
}));
jest.mock("expo-haptics", () => ({
  selectionAsync: jest.fn(),
  notificationAsync: jest.fn(),
  NotificationFeedbackType: { Success: "success", Warning: "warning" },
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
const mockRepo = {
  porId: jest.fn(),
  avancar: jest.fn(),
  apagar: jest.fn(async () => undefined),
  leituras: { todasDaObra: jest.fn(async () => []) },
};
jest.mock("@/recursos/estante/contexto", () => ({ obterRepositorio: async () => mockRepo }));
let mockRepoSessao: RepositorioDaSessao;
jest.mock("@/recursos/sessao/contexto", () => ({
  obterRepositorioDaSessao: async () => mockRepoSessao,
}));
jest.mock("@/recursos/sessao/avisosDoSistema", () => ({
  avisosDoSistema: { garantirPermissao: async () => true, aplicar: async () => undefined },
}));

const obra = (campos: Partial<Obra> = {}): Obra =>
  ({
    id: "o1",
    name: "Berserk",
    chapter: 10,
    lastChapter: 380,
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

const Detalhe = (jest.requireActual("../../app/obra/[id]") as { default: () => React.ReactElement })
  .default;

async function abrir(campos: Partial<Obra> = {}) {
  mockRepo.porId.mockResolvedValue(obra(campos));
  render(
    <ProvedorDeTema>
      <Detalhe />
    </ProvedorDeTema>
  );
  await screen.findByText("Editar a obra");
}

beforeEach(() => jest.clearAllMocks());

describe("o detalhe", () => {
  it("o nome da obra e o capítulo são Anton, como no cartão (ADR 0083)", async () => {
    await abrir({ name: "Berserk", chapter: 375 });
    const [, nome] = screen.getAllByText("Berserk");
    expect(StyleSheet.flatten(nome?.props.style).fontFamily).toBe(familias.marca);
    expect(StyleSheet.flatten(screen.getByText("375").props.style).fontFamily).toBe(familias.marca);
  });

  // Medidos na prévia com 43: um ponto abaixo do alvo. Agora têm o piso do
  // controle (Passo 16t, ADR 0070).
  it("arquivar e apagar têm a altura do controle", async () => {
    await abrir();
    for (const nome of ["Arquivar obra", "Apagar obra"]) {
      const botao = screen.getByRole("button", { name: nome });
      expect(StyleSheet.flatten(botao.props.style).minHeight).toBe(ALTURA_DO_CONTROLE);
    }
  });

  // ---------- apagar pergunta no cartão do app, não no Alert do sistema ----------
  it("apagar pergunta antes, e cancelar não apaga", async () => {
    await abrir();
    expect(screen.queryByText("Apagar Berserk?")).toBeNull();
    fireEvent.press(screen.getByRole("button", { name: "Apagar obra" }));
    expect(screen.getByRole("header", { name: "Apagar Berserk?" })).toBeTruthy();
    expect(screen.getByText(/A obra e o histórico de leitura dela saem para sempre/)).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(screen.queryByText("Apagar Berserk?")).toBeNull());
    expect(mockRepo.apagar).not.toHaveBeenCalled();
  });

  it("confirmar apaga a obra e volta", async () => {
    await abrir();
    fireEvent.press(screen.getByRole("button", { name: "Apagar obra" }));
    fireEvent.press(screen.getByRole("button", { name: "Apagar" }));
    await waitFor(() => expect(mockVoltar).toHaveBeenCalled());
    expect(mockRepo.apagar).toHaveBeenCalledWith("ana", "o1");
  });

  it("o botão leva à tela de editar a obra", async () => {
    await abrir();
    // o lápis do "Editar" do site, e não o ✎ (Passo 16d, ADR 0059)
    const botao = screen.getByRole("button", { name: /Editar a obra/ });
    expect(within(botao).UNSAFE_getAllByType(IconeLapis)).toHaveLength(1);
    fireEvent.press(screen.getByText("Editar a obra"));
    expect(mockEmpurrar).toHaveBeenCalledWith({ pathname: "/obra/editar", params: { id: "o1" } });
  });

  it("link que é endereço abre, com o nome do site", async () => {
    const abrirUrl = jest.spyOn(Linking, "openURL").mockResolvedValue(true);
    await abrir({ link: "mangadex.org/title/abc" });
    fireEvent.press(screen.getByLabelText("Abrir mangadex.org, onde você acompanha"));
    expect(abrirUrl).toHaveBeenCalledWith("https://mangadex.org/title/abc");
  });

  it("link que não abre vira aviso, e não some calado", async () => {
    jest.spyOn(Linking, "openURL").mockRejectedValue(new Error("sem app"));
    await abrir({ link: "https://www.crunchyroll.com/x", tipo: "anime" });
    expect(screen.getByText(/Ver ↗/)).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Abrir crunchyroll.com, onde você acompanha"));
    expect(await screen.findByText("Não foi possível abrir o link.")).toBeTruthy();
  });

  it("texto livre é mostrado, e nunca aberto", async () => {
    const abrirUrl = jest.spyOn(Linking, "openURL");
    await abrir({ link: "a banca da esquina" });
    expect(screen.getByText("Onde: a banca da esquina")).toBeTruthy();
    expect(screen.queryByText(/Ler ↗/)).toBeNull();
    await waitFor(() => expect(abrirUrl).not.toHaveBeenCalled());
  });

  it("adapta o chip de andamento para Vendo em séries e Lendo em mangás", async () => {
    await abrir({ tipo: "serie" });
    expect(screen.getByRole("button", { name: "Vendo" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Lendo" })).toBeNull();
  });

  it("mostra o estado de publicação no cabeçalho quando preenchido", async () => {
    await abrir({ tipo: "manga", pubStatus: "finalizada" });
    expect(screen.getByText(/Mangá\/Manhwa · Finalizada/)).toBeTruthy();
  });

  it("atalhos de temporada avançam direto para o fim da faixa escolhida", async () => {
    const atualizada = obra({
      tipo: "serie",
      chapter: 20,
      lastChapter: 20,
      volumes: [
        { v: 1, de: 1, ate: 10 },
        { v: 2, de: 11, ate: 20 },
      ],
    });
    mockRepo.avancar.mockResolvedValue({ obra: atualizada, virou: "nada" });
    await abrir({
      tipo: "serie",
      chapter: 5,
      lastChapter: 20,
      volumes: [
        { v: 1, de: 1, ate: 10 },
        { v: 2, de: 11, ate: 20 },
      ],
    });
    expect(screen.getByText("Terminei a temporada:")).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "Terminei a temporada 2: episódio 20" }));
    await waitFor(() => expect(mockRepo.avancar).toHaveBeenCalledWith("ana", "o1", 15));
  });

  it("oculta atalhos de volume quando o capítulo está travado em obra finalizada", async () => {
    await abrir({
      tipo: "manga",
      status: "finalizado",
      chapter: 20,
      lastChapter: 20,
      volumes: [
        { v: 1, de: 1, ate: 10 },
        { v: 2, de: 11, ate: 20 },
      ],
    });
    expect(screen.queryByText("Terminei o volume:")).toBeNull();
  });
});

// ---------- a leitura que falhou não vira "a obra sumiu" (ADR 0063) ----------
// No APK de 04/12, a conexão do aparelho morreu e a Obra dizia "não está
// mais na estante" de uma obra que estava lá.
describe("a obra que não pôde ser lida", () => {
  const montar = () =>
    render(
      <ProvedorDeTema>
        <Detalhe />
      </ProvedorDeTema>
    );

  test("diz que não pôde ler, e não que a obra saiu da estante", async () => {
    mockRepo.porId.mockRejectedValueOnce(new Error("Access to closed resource"));
    montar();
    expect(
      await screen.findByText("Não foi possível ler esta obra no aparelho agora.")
    ).toBeTruthy();
    expect(screen.queryByText("Esta obra não está mais na estante deste aparelho.")).toBeNull();
  });

  test("o Tentar de novo lê outra vez e mostra a obra", async () => {
    mockRepo.porId.mockRejectedValueOnce(new Error("Access to closed resource"));
    montar();
    await screen.findByText("Não foi possível ler esta obra no aparelho agora.");
    mockRepo.porId.mockResolvedValueOnce(obra());
    fireEvent.press(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(await screen.findByText("Editar a obra")).toBeTruthy();
    expect(screen.queryByText("Não foi possível ler esta obra no aparelho agora.")).toBeNull();
  });

  test("a obra que de fato sumiu continua com a frase dela", async () => {
    mockRepo.porId.mockResolvedValueOnce(null);
    montar();
    expect(
      await screen.findByText("Esta obra não está mais na estante deste aparelho.")
    ).toBeTruthy();
  });
});

// ---------- "Ler agora" começa a leitura pela obra (Passo 3, ADR 0080) ----------
describe("ler agora", () => {
  const obraDaSessao = async () => (await mockRepoSessao.ler("ana", Date.now())).sessao?.obraId;

  beforeEach(async () => {
    mockRepoSessao = criarRepositorioDaSessao(bancoDeTeste());
    await mockRepoSessao.preparar();
  });

  it("sem sessão, começa a sessão com a obra e abre a aba Ler", async () => {
    await abrir();
    fireEvent.press(screen.getByRole("button", { name: "Ler agora" }));
    await waitFor(() => expect(mockEmpurrar).toHaveBeenCalledWith("/ler"));
    expect(await obraDaSessao()).toBe("o1");
  });

  it("com a sessão de outra obra, pergunta antes de trocar", async () => {
    await mockRepoSessao.gravar("ana", criarSessaoLeitura("o2", Date.now() - 60_000, "ana"));
    await abrir();
    fireEvent.press(screen.getByRole("button", { name: "Ler agora" }));
    expect(
      await screen.findByRole("header", { name: "Trocar a leitura para Berserk?" })
    ).toBeTruthy();
    expect(mockEmpurrar).not.toHaveBeenCalledWith("/ler");
    expect(await obraDaSessao()).toBe("o2");
    fireEvent.press(screen.getByRole("button", { name: "Trocar" }));
    await waitFor(() => expect(mockEmpurrar).toHaveBeenCalledWith("/ler"));
    expect(await obraDaSessao()).toBe("o1");
  });

  it("cancelar a troca deixa a sessão como estava", async () => {
    await mockRepoSessao.gravar("ana", criarSessaoLeitura("o2", Date.now() - 60_000, "ana"));
    await abrir();
    fireEvent.press(screen.getByRole("button", { name: "Ler agora" }));
    await screen.findByRole("header", { name: "Trocar a leitura para Berserk?" });
    fireEvent.press(screen.getByRole("button", { name: "Cancelar" }));
    await waitFor(() =>
      expect(screen.queryByRole("header", { name: "Trocar a leitura para Berserk?" })).toBeNull()
    );
    expect(mockEmpurrar).not.toHaveBeenCalledWith("/ler");
    expect(await obraDaSessao()).toBe("o2");
  });

  it("obra finalizada não tem 'Ler agora': o caminho é o Reler", async () => {
    await abrir({ status: "finalizado", chapter: 380 });
    expect(screen.queryByRole("button", { name: "Ler agora" })).toBeNull();
  });
});

describe("o acabamento da página (Fase 2, passo 2)", () => {
  const cartaoDe = (no: ReactTestInstance) => {
    let atual: ReactTestInstance | null = no;
    while (atual && atual.type !== Cartao) atual = atual.parent;
    return atual;
  };

  it("o esqueleto da capa tem o tamanho da capa, e a página não pula ao carregar", async () => {
    let soltar: (o: Obra) => void = () => undefined;
    mockRepo.porId.mockReturnValue(new Promise<Obra>((r) => (soltar = r)));
    render(
      <ProvedorDeTema>
        <Detalhe />
      </ProvedorDeTema>
    );
    const { largura, altura } = screen.UNSAFE_getAllByType(Esqueleto)[0]!.props as {
      largura: number;
      altura: number;
    };
    await act(async () => soltar(obra()));
    await screen.findByText("Editar a obra");
    expect(screen.UNSAFE_getByType(Capa).props).toMatchObject({ largura, altura });
  });

  it("a barra de progresso enche na cor do status, e some sem o total", async () => {
    await abrir({ chapter: 95, lastChapter: 380, status: "em_pausa" });
    expect(
      screen.getByRole("progressbar", { name: "Progresso da obra" }).props.accessibilityValue
    ).toMatchObject({ now: 25 });
    expect(StyleSheet.flatten(screen.getByTestId("progresso-da-obra").props.style)).toMatchObject({
      width: "25%",
      backgroundColor: cores.claro.purple,
    });
    screen.unmount();
    await abrir({ lastChapter: null });
    expect(screen.queryByRole("progressbar", { name: "Progresso da obra" })).toBeNull();
  });

  it("cada tag é um selo, e não uma frase com pontos", async () => {
    await abrir({ tags: ["Ação", "Fantasia"] });
    expect(screen.getByText("Ação")).toBeTruthy();
    expect(screen.getByText("Fantasia")).toBeTruthy();
    expect(screen.queryByText("Ação · Fantasia")).toBeNull();
  });

  it("o histórico é um cartão que só informa, com uma linha entre os dias", async () => {
    mockRepo.leituras.todasDaObra.mockResolvedValueOnce([
      { delta: 3, created_at: "2026-12-08T15:00:00" },
      { delta: 2, created_at: "2026-12-07T15:00:00" },
    ] as never);
    await abrir();
    const primeiro = await screen.findByText(/\+3 cap\./);
    const segundo = screen.getByText(/\+2 cap\./);
    const cartao = cartaoDe(primeiro);
    expect(cartao?.props.discreto).toBe(true);
    expect(cartaoDe(segundo)).toBe(cartao);
    expect(StyleSheet.flatten(segundo.parent!.parent!.props.style)).toMatchObject({
      borderTopWidth: borda.fina,
    });
  });

  it("Arquivar e Apagar ficam lado a lado depois de um divisor; com a fonte grande, um embaixo do outro", async () => {
    const tela = Dimensions.get("window");
    try {
      Dimensions.set({ window: { ...tela, fontScale: 1 } });
      await abrir();
      const zona = () => StyleSheet.flatten(screen.getByTestId("arquivar-e-apagar").props.style);
      expect(zona()).toMatchObject({ flexDirection: "row", borderTopWidth: borda.fina });
      act(() => Dimensions.set({ window: { ...tela, fontScale: 1.5 } }));
      expect(zona().flexDirection).toBe("column");
    } finally {
      act(() => Dimensions.set({ window: tela }));
    }
  });
});
