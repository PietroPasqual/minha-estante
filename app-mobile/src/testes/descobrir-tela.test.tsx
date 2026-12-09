import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { ScrollView, StyleSheet } from "react-native";
import type { ReactTestInstance } from "react-test-renderer";

import { BotaoQueroComecar } from "@/componentes/BotaoQueroComecar";
import { Esqueleto } from "@/componentes/Esqueleto";
import { FichaDaMidia, type EstadoDaFicha } from "@/componentes/FichaDaMidia";
import { ProvedorDeTema } from "@/design/tema";
import { cores } from "@/design/tokens";
import type {
  FichaDaMidia as Ficha,
  FonteDaDescoberta,
  ItemDaDescoberta,
} from "@/recursos/descobrir/servico";
import type { Obra } from "@/recursos/estante/repositorio";
import { uuidDeTeste } from "@/testes/uuid-de-teste";

// ---------- a Descobrir na tela (ADR 0031) ----------
const mockEmpurrar = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockEmpurrar, back: jest.fn() }),
  // O foco de verdade não existe aqui: a tela "ganha foco" ao montar.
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
let mockFonte: FonteDaDescoberta;
// O "Para você" tem a tela dele (para-voce-tela.test.tsx); aqui, sem gosto
// na estante, ele só convida — e não pergunta nada.
jest.mock("@/recursos/descobrir/contexto", () => ({
  fonteDaDescoberta: () => mockFonte,
  fontesDoParaVoce: () => ({
    idsDoAniList: async () => new Map(),
    parecidasCom: async () => [],
    popularesPorGenero: async () => [],
    popularesPorGeneroTmdb: async () => [],
    espera: () => 0,
  }),
}));
jest.mock("@/dados/local", () => ({
  local: { ler: async () => null, gravar: async () => {}, apagar: async () => {} },
}));

const comTema = (no: React.ReactElement) => render(<ProvedorDeTema>{no}</ProvedorDeTema>);

const M1 = uuidDeTeste(901);
const M2 = uuidDeTeste(902);

const item = (campos: Partial<ItemDaDescoberta> = {}): ItemDaDescoberta => ({
  midia_id: M1,
  titulo: "Berserk",
  capa_url: null,
  tipo: "manga",
  n_pessoas: 4,
  total: 375,
  ...campos,
});

// ---------- o botão ----------
describe("o botão de toda a Descobrir", () => {
  it("na estante, leva até a obra", () => {
    const aoAbrir = jest.fn();
    comTema(
      <BotaoQueroComecar titulo="Berserk" naEstante aoAdicionar={jest.fn()} aoAbrir={aoAbrir} />
    );
    fireEvent.press(screen.getByLabelText("Abrir Berserk na minha estante"));
    expect(aoAbrir).toHaveBeenCalledTimes(1);
    expect(screen.getByText("✓ Na estante")).toBeTruthy();
  });

  it("fora dela, adiciona na Fila — e dois toques seguidos são um", async () => {
    let terminar: () => void = () => {};
    const aoAdicionar = jest.fn(
      () =>
        new Promise<void>((r) => {
          terminar = r;
        })
    );
    comTema(
      <BotaoQueroComecar
        titulo="Berserk"
        naEstante={false}
        aoAdicionar={aoAdicionar}
        aoAbrir={jest.fn()}
      />
    );
    const botao = screen.getByLabelText("Adicionar Berserk na Fila");
    fireEvent.press(botao);
    fireEvent.press(botao);
    expect(aoAdicionar).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Adicionando…")).toBeTruthy();
    await act(async () => terminar());
    expect(screen.getByText("＋ Fila")).toBeTruthy();
  });
});

// ---------- a ficha ----------
describe("a ficha da mídia", () => {
  const ficha = (campos: Partial<Ficha> = {}): Ficha => ({
    id: M1,
    tipo: "manga",
    titulo: "Berserk",
    titulo_alt: ["ベルセルク", "berserk", "Berserk Deluxe"],
    sinopse: `${"Guts carrega uma espada enorme. ".repeat(20)}Fim.`,
    capa_url: null,
    generos: ["Action", "Dark Fantasy"],
    ano: 1989,
    adulto: false,
    total: 375,
    pub: "pausada",
    ...campos,
  });

  const montar = (
    estado: EstadoDaFicha,
    extra: Partial<Parameters<typeof FichaDaMidia>[0]> = {}
  ) => {
    const f = {
      aoTentar: jest.fn(),
      aoAdicionar: jest.fn(async () => {}),
      aoAbrirNaEstante: jest.fn(),
      aoFechar: jest.fn(),
    };
    comTema(
      <FichaDaMidia
        item={item()}
        estado={estado}
        nota={null}
        minhaNota={null}
        naEstante={false}
        {...f}
        {...extra}
      />
    );
    return f;
  };

  it("abre cheia com o que a lista sabia, enquanto o resto carrega", () => {
    montar({ tipo: "carregando" });
    expect(screen.getByText("Berserk")).toBeTruthy();
    expect(screen.getByLabelText("carregando detalhes…")).toBeTruthy();
    expect(screen.getByLabelText("Adicionar Berserk na Fila")).toBeTruthy();
  });

  it("a linha de cima: tipo, ano, situação e total; os títulos que não repetem o nome", () => {
    montar({ tipo: "pronta", ficha: ficha() });
    expect(screen.getByText("Mangá/Manhwa · 1989 · Em hiato · 375 cap.")).toBeTruthy();
    expect(screen.getByText("ベルセルク · Berserk Deluxe")).toBeTruthy();
  });

  it("os gêneros em português, e a sinopse com Ler mais", () => {
    montar({ tipo: "pronta", ficha: ficha() });
    expect(screen.getByText("Ação")).toBeTruthy();
    expect(screen.getByText("Dark Fantasy")).toBeTruthy();
    expect(screen.queryByText(/Fim\.$/)).toBeNull();
    fireEvent.press(screen.getByText("Ler mais"));
    expect(screen.getByText(/Fim\.$/)).toBeTruthy();
    expect(screen.getByText("Ler menos")).toBeTruthy();
  });

  it("obra adulta: nem sinopse, nem gênero", () => {
    montar({ tipo: "pronta", ficha: ficha({ adulto: true }) });
    expect(screen.getByText(/marcada como adulta/)).toBeTruthy();
    expect(screen.queryByText("Ação")).toBeNull();
    expect(screen.queryByText(/Guts/)).toBeNull();
  });

  it("sem descrição não é falha; falha oferece tentar de novo", () => {
    montar({ tipo: "pronta", ficha: ficha({ sinopse: null }) });
    expect(screen.getByText("Esta obra ainda não tem descrição no catálogo.")).toBeTruthy();
    expect(screen.queryByText("Tentar novamente")).toBeNull();
  });

  it("a falha diz o que houve, e o botão tenta de novo", () => {
    const f = montar({ tipo: "falhou" });
    fireEvent.press(screen.getByText("Tentar novamente"));
    expect(f.aoTentar).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/ainda não tem descrição/)).toBeNull();
  });

  it("toda nota diz de onde veio", () => {
    montar({ tipo: "pronta", ficha: ficha() }, { nota: { media: "7.4", n: 12 }, minhaNota: 9 });
    expect(screen.getByText("Nota 7.4 de 10 entre 12 usuários do Estanty")).toBeTruthy();
    expect(screen.getByText("Sua nota: ★ 9 de 10")).toBeTruthy();
  });

  it("as notas são selos no amarelo das notas", () => {
    montar({ tipo: "pronta", ficha: ficha() }, { nota: { media: "7.4", n: 12 }, minhaNota: 9 });
    for (const texto of ["Nota 7.4 de 10 entre 12 usuários do Estanty", "Sua nota: ★ 9 de 10"]) {
      const selo = screen.getByText(texto);
      expect(StyleSheet.flatten(selo.props.style).color).toBe(cores.claro.badgeRatingInk);
      expect(StyleSheet.flatten(selo.parent!.parent!.props.style).backgroundColor).toBe(
        cores.claro.badgeRatingBg
      );
    }
  });

  it("enquanto carrega, três linhas de esqueleto no lugar da sinopse", () => {
    montar({ tipo: "carregando" });
    const carregando = screen.getByLabelText("carregando detalhes…");
    expect(carregando.findAllByType(Esqueleto)).toHaveLength(3);
  });

  it("Fechar e o botão de adicionar ficam fora da rolagem: a sinopse inteira não os empurra", () => {
    montar({ tipo: "pronta", ficha: ficha() });
    fireEvent.press(screen.getByText("Ler mais"));
    const rodape = screen.getByTestId("rodape-da-ficha");
    expect(within(rodape).getByText("Fechar")).toBeTruthy();
    expect(within(rodape).getByLabelText("Adicionar Berserk na Fila")).toBeTruthy();
    let no: ReactTestInstance | null = rodape;
    while (no) {
      expect(no.type).not.toBe(ScrollView);
      no = no.parent;
    }
    expect(within(screen.UNSAFE_getByType(ScrollView)).queryByText("Fechar")).toBeNull();
  });

  it("na estante, o botão leva até a obra; Fechar fecha", () => {
    const f = montar({ tipo: "pronta", ficha: ficha() }, { naEstante: true });
    fireEvent.press(screen.getByLabelText("Abrir Berserk na minha estante"));
    fireEvent.press(screen.getByText("Fechar"));
    expect(f.aoAbrirNaEstante).toHaveBeenCalledTimes(1);
    expect(f.aoFechar).toHaveBeenCalledTimes(1);
  });
});

// ---------- a tela montada ----------
describe("a tela Descobrir", () => {
  const obraLigada = {
    id: "o1",
    name: "Outro nome",
    tipo: "manga",
    midiaId: M1,
    rating: null,
  } as unknown as Obra;

  const fonteCom = (listas: {
    em_alta_agora?: unknown;
    populares_de_sempre?: unknown;
    falhar?: string;
  }) => {
    const rpc = jest.fn(async (nome: string) =>
      listas.falhar === nome
        ? { data: null, error: { code: "57014", message: "tempo" } }
        : { data: (listas as Record<string, unknown>)[nome] ?? [], error: null }
    );
    return {
      rpc,
      midia: jest.fn(async () => ({ data: null, error: null })),
      midias: jest.fn(async () => ({ data: [], error: null })),
      invocar: jest.fn(async () => ({ data: null, error: null })),
    } satisfies FonteDaDescoberta;
  };

  const DESCOBRIR = () =>
    (jest.requireActual("../../app/(abas)/descobrir") as { default: () => React.ReactElement })
      .default;

  beforeEach(() => {
    jest.clearAllMocks();
    mockRepo.todas.mockResolvedValue([obraLigada]);
    mockRepo.adicionar.mockResolvedValue({});
  });

  it("a semana vazia explica o que falta acontecer; as populares aparecem", async () => {
    mockFonte = fonteCom({
      populares_de_sempre: [
        { midia_id: M1, titulo: "Berserk", tipo: "manga", n_pessoas: 7, total: 375 },
        { midia_id: M2, titulo: "Frieren", tipo: "anime", n_pessoas: 1, total: null },
      ],
    });
    const Descobrir = DESCOBRIR();
    comTema(<Descobrir />);
    expect(await screen.findByText("Ainda sem nada em alta")).toBeTruthy();
    expect(await screen.findByText("7 pessoas têm")).toBeTruthy();
    expect(screen.getByText("1 pessoa tem")).toBeTruthy();
    expect(screen.getByText("375 cap.")).toBeTruthy();
  });

  // Passo 16c, ADR 0058: a semana vazia é a caixa tracejada do site, com
  // o título dito como título; a tira das populares diz a posição de
  // cada uma — no desenho, e não para o leitor de tela, que já ouve a
  // ordem da lista.
  it("a semana vazia é uma caixa com título; as populares mostram a posição", async () => {
    mockFonte = fonteCom({
      populares_de_sempre: [
        { midia_id: M1, titulo: "Berserk", tipo: "manga", n_pessoas: 7, total: 375 },
        { midia_id: M2, titulo: "Frieren", tipo: "anime", n_pessoas: 1, total: null },
      ],
    });
    const Descobrir = DESCOBRIR();
    comTema(<Descobrir />);
    expect(await screen.findByRole("header", { name: "Ainda sem nada em alta" })).toBeTruthy();
    await screen.findByText("7 pessoas têm");
    expect(screen.getByText("1", { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByText("2", { includeHiddenElements: true })).toBeTruthy();
    expect(screen.queryByText("1")).toBeNull();
    expect(screen.queryByText("2")).toBeNull();
  });

  // O vínculo ganha do nome: a obra da estante tem outro título.
  it("a mídia vinculada aparece como '✓ Na estante', e leva à obra", async () => {
    mockFonte = fonteCom({
      populares_de_sempre: [{ midia_id: M1, titulo: "Berserk", n_pessoas: 7 }],
    });
    const Descobrir = DESCOBRIR();
    comTema(<Descobrir />);
    fireEvent.press(await screen.findByLabelText("Abrir Berserk na minha estante"));
    expect(mockEmpurrar).toHaveBeenCalledWith({ pathname: "/obra/[id]", params: { id: "o1" } });
  });

  it("adicionar grava na Fila com o vínculo e avisa", async () => {
    mockFonte = fonteCom({
      em_alta_agora: [
        { midia_id: M2, titulo: "Frieren", tipo: "anime", capa_url: "https://c", n_pessoas: 3 },
      ],
    });
    const Descobrir = DESCOBRIR();
    comTema(<Descobrir />);
    fireEvent.press(await screen.findByLabelText("Adicionar Frieren na Fila"));
    await waitFor(() =>
      expect(mockRepo.adicionar).toHaveBeenCalledWith("ana", {
        name: "Frieren",
        tipo: "anime",
        status: "comecar",
        coverUrl: "https://c",
        midiaId: M2,
      })
    );
    expect(await screen.findByText('"Frieren" entrou na Fila.')).toBeTruthy();
    expect(screen.getByText("3 pessoas esta semana · Anime")).toBeTruthy();
  });

  // A estante pode ter mudado desde a leitura da tela (a obra entrou por
  // outro caminho): a conferência é refeita no toque.
  it("no toque, a estante é lida de novo, e a obra que já entrou não entra duas vezes", async () => {
    mockFonte = fonteCom({ em_alta_agora: [{ midia_id: M2, titulo: "Frieren", n_pessoas: 3 }] });
    mockRepo.todas.mockResolvedValueOnce([]);
    mockRepo.todas.mockResolvedValue([{ id: "o2", name: "Frieren", tipo: "manga", midiaId: M2 }]);
    const Descobrir = DESCOBRIR();
    comTema(<Descobrir />);
    fireEvent.press(await screen.findByLabelText("Adicionar Frieren na Fila"));
    expect(await screen.findByLabelText("Abrir Frieren na minha estante")).toBeTruthy();
    expect(mockRepo.adicionar).not.toHaveBeenCalled();
  });

  it("uma lista quebrada não leva a outra junto, e tenta de novo", async () => {
    mockFonte = fonteCom({
      falhar: "em_alta_agora",
      populares_de_sempre: [{ midia_id: M1, titulo: "Berserk", n_pessoas: 7 }],
    });
    const Descobrir = DESCOBRIR();
    comTema(<Descobrir />);
    expect(await screen.findByText("Não foi possível carregar o que está em alta.")).toBeTruthy();
    expect(screen.getByText("7 pessoas têm")).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Tentar carregar o que está em alta de novo"));
    await waitFor(() => expect(mockFonte.rpc).toHaveBeenCalledTimes(3));
  });

  it("a busca leva à Nova obra", async () => {
    mockFonte = fonteCom({});
    const Descobrir = DESCOBRIR();
    comTema(<Descobrir />);
    fireEvent.press(screen.getByLabelText("Procurar uma obra no catálogo"));
    expect(mockEmpurrar).toHaveBeenCalledWith("/obra/nova");
    await screen.findByText("Ainda sem nada em alta");
  });

  // Passo 16a (ADR 0056): no primeiro APK, a dica quebrava em duas linhas
  // e o campo parecia torto.
  it("a dica da busca cabe numa linha", async () => {
    mockFonte = fonteCom({});
    const Descobrir = DESCOBRIR();
    comTema(<Descobrir />);
    expect(screen.getByText("Buscar mangá, anime, filme…").props.numberOfLines).toBe(1);
    await screen.findByText("Ainda sem nada em alta");
  });

  it("tocar no item abre a ficha, que pede a mídia e a nota", async () => {
    mockFonte = fonteCom({
      populares_de_sempre: [{ midia_id: M2, titulo: "Frieren", n_pessoas: 7 }],
    });
    const Descobrir = DESCOBRIR();
    comTema(<Descobrir />);
    fireEvent.press(await screen.findByLabelText("Ver a ficha de Frieren"));
    expect(await screen.findByText("Esta obra ainda não tem descrição no catálogo.")).toBeTruthy();
    expect(mockFonte.midia).toHaveBeenCalledWith(M2, expect.any(String));
    await waitFor(() =>
      expect(mockFonte.rpc).toHaveBeenCalledWith("notas_da_comunidade", { midias: [M2] })
    );
  });
});
