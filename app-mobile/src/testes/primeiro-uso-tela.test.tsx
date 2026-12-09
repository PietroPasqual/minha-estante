import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import { ProvedorDeTema } from "@/design/tema";
import { esquecerRecargas, lembrarAlvo } from "@/nucleo/resumo";
import type { Obra } from "@/recursos/estante/repositorio";
import { sumiu } from "@/testes/esperar";

// ---------- os primeiros 60 segundos na Home ----------
// A Pilha montada de verdade, com o repositório, a Descobrir, a meta e o
// Visto Automático de mentira: a grade de um toque com as populares, a
// meta escolhida e o convite do Visto Automático.
const mockPush = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn() }),
  useFocusEffect: (efeito: () => void | (() => void)) =>
    jest.requireActual<typeof import("react")>("react").useEffect(efeito, [efeito]),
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

let mockObras: Obra[] = [];
const mockAdicionar = jest.fn();
jest.mock("@/recursos/estante/contexto", () => ({
  obterRepositorio: async () => ({
    todas: async () => mockObras,
    listar: async () => [],
    adicionar: (...a: unknown[]) => mockAdicionar(...a),
    leituras: { desde: async () => [], recentes: async () => [] },
  }),
}));
jest.mock("@/recursos/estante/avisos", () => ({
  ouvirEstante: () => () => {},
  versaoDaEstante: () => 0,
}));
const mockRecarga = jest.fn();
jest.mock("@/recursos/leituras/contexto", () => ({
  recarregarHistoria: (...a: unknown[]) => mockRecarga(...a),
}));
jest.mock("@/recursos/sessao/contexto", () => ({
  obterRepositorioDaSessao: async () => ({ ler: async () => ({ sessao: null }) }),
}));
jest.mock("@/sync/contexto", () => ({
  obterFila: async () => ({ diagnostico: async () => ({ pendentes: 0, quarentena: 0 }) }),
}));

const mockRpc = jest.fn();
jest.mock("@/recursos/descobrir/contexto", () => ({
  fonteDaDescoberta: () => ({ rpc: (...a: unknown[]) => mockRpc(...a) }),
}));

const mockGravarAlvo = jest.fn();
jest.mock("@/recursos/leituras/meta", () => ({
  ...jest.requireActual<object>("@/recursos/leituras/meta"),
  clienteDaMeta: () => "cliente-da-meta",
  gravarAlvo: (...a: unknown[]) => mockGravarAlvo(...a),
  lerMetaPendente: async () => mockPendente,
  guardarMetaPendente: (...a: unknown[]) => mockGuardar(...a),
  enviarMetaPendente: (...a: unknown[]) => mockEnviarPendente(...a),
}));
let mockPendente: number | null = null;
const mockGuardar = jest.fn();
const mockEnviarPendente = jest.fn();

let mockAcesso = false;
jest.mock("@/recursos/assistindo/contexto", () => ({
  useAssistindo: () => ({ acesso: mockAcesso }),
  usePendenciasAssistindo: () => ({
    vistosPendentes: [],
    casar: () => ({ situacao: "nada" }),
    marcar: async () => {},
    dispensar: async () => {},
    aviso: null,
    desfazer: async () => {},
    fecharAviso: () => {},
    gravando: false,
  }),
}));
jest.mock("@/recursos/assistindo/nativo", () => ({ disponivel: true }));
let mockDispensado = false;
const mockDispensar = jest.fn();
jest.mock("@/recursos/assistindo/convite", () => ({
  ...jest.requireActual<object>("@/recursos/assistindo/convite"),
  conviteDispensado: async () => mockDispensado,
  dispensarConvite: async (...a: unknown[]) => mockDispensar(...a),
}));

const Pilha = (
  jest.requireActual("../../app/(abas)/index") as { default: () => React.ReactElement }
).default;

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const popular = (n: number, titulo: string, tipo = "manga") => ({
  midia_id: uuid(n),
  titulo,
  capa_url: `https://capa.invalid/${n}.jpg`,
  tipo,
  n_pessoas: 10,
  total: null,
});
const NOVE = [
  popular(1, "Berserk"),
  popular(2, "Frieren", "anime"),
  popular(3, "Vagabond"),
  popular(4, "Monster"),
  popular(5, "Pluto"),
  popular(6, "Dandadan"),
  popular(7, "Blue Lock"),
  popular(8, "Chainsaw Man"),
  popular(9, "A nona"),
];

const obra = (id: string, name: string, extra: Partial<Obra> = {}): Obra => ({
  id,
  name,
  chapter: 0,
  lastChapter: null,
  status: "comecar",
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
  atualizadaEm: 0,
  ...extra,
});

const montar = () =>
  render(
    <ProvedorDeTema>
      <Pilha />
    </ProvedorDeTema>
  );

beforeEach(() => {
  jest.clearAllMocks();
  esquecerRecargas();
  mockObras = [];
  mockAcesso = false;
  mockDispensado = false;
  mockRpc.mockResolvedValue({ data: NOVE, error: null });
  mockGravarAlvo.mockResolvedValue(undefined);
  mockPendente = null;
  mockGuardar.mockResolvedValue(undefined);
  mockEnviarPendente.mockResolvedValue(null);
  mockRecarga.mockResolvedValue(null);
  mockAdicionar.mockImplementation(async (_u: string, d: { name: string; midiaId: string }) => {
    const nova = obra(`o${mockObras.length + 1}`, d.name, { midiaId: d.midiaId });
    mockObras = [...mockObras, nova];
    return nova;
  });
});

describe("comece sem digitar", () => {
  it("a estante vazia ganha a grade das oito populares", async () => {
    montar();
    expect(await screen.findByRole("header", { name: "Comece sem digitar" })).toBeTruthy();
    expect(mockRpc).toHaveBeenCalledWith("populares_de_sempre", {});
    expect(screen.getByRole("button", { name: "Adicionar Berserk" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Adicionar Chainsaw Man" })).toBeTruthy();
    sumiu(screen.queryByRole("button", { name: "Adicionar A nona" }));
    // os outros caminhos continuam embaixo
    expect(screen.getByRole("button", { name: "Adicionar manualmente" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Trazer minha lista do AniList" })).toBeTruthy();
    // sem obra ainda, não há "Pronto"
    sumiu(screen.queryByRole("button", { name: "Pronto, ir para minha estante" }));
  });

  it("um toque põe na Fila com capa e vínculo, e a grade continua aberta", async () => {
    montar();
    const alvo = await screen.findByRole("button", { name: "Adicionar Frieren" });
    await act(async () => {
      fireEvent.press(alvo);
    });
    expect(mockAdicionar).toHaveBeenCalledWith("ana", {
      name: "Frieren",
      tipo: "anime",
      status: "comecar",
      coverUrl: "https://capa.invalid/2.jpg",
      midiaId: uuid(2),
    });
    expect(
      await screen.findByRole("button", { name: "Frieren, já na estante", selected: true })
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Adicionar Berserk" })).toBeTruthy();
    expect(screen.getByText("Pronto (1 obra) · ir para a estante")).toBeTruthy();
  });

  it("dois toques rápidos põem uma obra só", async () => {
    montar();
    const botao = await screen.findByRole("button", { name: "Adicionar Monster" });
    await act(async () => {
      fireEvent.press(botao);
      fireEvent.press(botao);
    });
    expect(mockAdicionar).toHaveBeenCalledTimes(1);
  });

  it("o 'Pronto' leva à estante e fecha a grade", async () => {
    montar();
    const alvo = await screen.findByRole("button", { name: "Adicionar Pluto" });
    await act(async () => {
      fireEvent.press(alvo);
    });
    const pronto = await screen.findByRole("button", { name: "Pronto, ir para minha estante" });
    await act(async () => {
      fireEvent.press(pronto);
    });
    expect(mockPush).toHaveBeenCalledWith("/estante");
    sumiu(screen.queryByRole("header", { name: "Comece sem digitar" }));
  });

  it("sem as populares (sem rede), o cartão é o de sempre", async () => {
    mockRpc.mockRejectedValue(new Error("sem rede"));
    montar();
    expect(
      await screen.findByRole("header", { name: "Sua pilha começa com uma obra" })
    ).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "Adicionar a primeira obra" }));
    expect(mockPush).toHaveBeenCalledWith("/obra/nova");
  });

  it("quem já tem estante não vê a grade, nem pede as populares", async () => {
    mockObras = [obra("o1", "Berserk")];
    montar();
    await screen.findByText("Em cima da mesa");
    sumiu(screen.queryByRole("header", { name: "Comece sem digitar" }));
    expect(mockRpc).not.toHaveBeenCalled();
  });
});

describe("os primeiros passos", () => {
  it("cada passo se marca sozinho quando acontece", async () => {
    montar();
    expect(await screen.findByText("Primeiros passos · 0 de 3")).toBeTruthy();
    const frieren = await screen.findByRole("button", { name: "Adicionar Frieren" });
    await act(async () => {
      fireEvent.press(frieren);
    });
    expect(await screen.findByLabelText("Feito: Trazer sua primeira obra")).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: "Meta de 20 por semana" }));
    });
    expect(screen.getByLabelText("Primeiros passos: 2 de 3 feitos")).toBeTruthy();
    expect(screen.getByLabelText("Feito: Escolher uma meta semanal")).toBeTruthy();
    // o anime na estante não traz o convite à parte: ele é o terceiro passo
    sumiu(screen.queryByRole("header", { name: "Marque episódios automaticamente" }));
    fireEvent.press(
      screen.getByRole("button", { name: "Falta: Marcar episódios automaticamente" })
    );
    expect(mockPush).toHaveBeenCalledWith("/assistindo");
  });

  it("com o acesso já dado, o Visto Automático já vem feito", async () => {
    mockAcesso = true;
    montar();
    expect(await screen.findByLabelText("Feito: Marcar episódios automaticamente")).toBeTruthy();
    sumiu(screen.queryByRole("button", { name: /Marcar episódios automaticamente/ }));
  });

  it("a meta que já existe (escolhida aqui ou no site) vem marcada", async () => {
    lembrarAlvo("ana", 20);
    montar();
    expect(
      await screen.findByRole("button", { name: "Meta de 20 por semana", selected: true })
    ).toBeTruthy();
    expect(screen.getByText("/ 20")).toBeTruthy();
    expect(screen.getByLabelText("Feito: Escolher uma meta semanal")).toBeTruthy();
  });
});

describe("a meta da semana, escolhida", () => {
  it("um toque grava a meta e a barra muda na hora", async () => {
    montar();
    await screen.findByText("Quantos capítulos ou episódios por semana?");
    expect(screen.getByText("/ 30")).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: "Meta de 10 por semana" }));
    });
    expect(mockGravarAlvo).toHaveBeenCalledWith("cliente-da-meta", "ana", 10);
    expect(screen.getByText("/ 10")).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Meta de 10 por semana", selected: true })
    ).toBeTruthy();
  });

  it("sem rede, a meta fica no aparelho e a barra já mostra o número", async () => {
    mockGravarAlvo.mockRejectedValue(new Error("sem rede"));
    montar();
    await screen.findByText("Quantos capítulos ou episódios por semana?");
    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: "Meta de 5 por semana" }));
    });
    expect(mockGuardar).toHaveBeenCalledWith("ana", 5);
    expect(screen.getByText("/ 5")).toBeTruthy();
    expect(
      screen.getByText("Sem conexão agora: a meta ficou no aparelho e sobe sozinha depois.")
    ).toBeTruthy();
  });

  it("nem no aparelho: aí a barra volta e a pessoa fica sabendo", async () => {
    mockGravarAlvo.mockRejectedValue(new Error("sem rede"));
    mockGuardar.mockRejectedValue(new Error("disco"));
    montar();
    await screen.findByText("Quantos capítulos ou episódios por semana?");
    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: "Meta de 5 por semana" }));
    });
    expect(screen.getByText("/ 30")).toBeTruthy();
    expect(screen.getByText("Não deu para salvar a meta agora. Tente de novo.")).toBeTruthy();
  });

  it("a meta guardada aparece ao abrir, e sobe", async () => {
    mockPendente = 20;
    mockEnviarPendente.mockResolvedValue(20);
    mockRecarga.mockResolvedValue({ absorvidas: 0, alvo: 20 });
    montar();
    expect(
      await screen.findByRole("button", { name: "Meta de 20 por semana", selected: true })
    ).toBeTruthy();
    expect(mockEnviarPendente).toHaveBeenCalledWith("cliente-da-meta", "ana");
    expect(screen.getByText("/ 20")).toBeTruthy();
  });

  it("ainda sem rede, o alvo antigo do servidor não passa por cima da escolha", async () => {
    mockPendente = 10;
    mockEnviarPendente.mockRejectedValue(new Error("sem rede"));
    mockRecarga.mockResolvedValue({ absorvidas: 0, alvo: 30 });
    montar();
    await waitFor(() => expect(mockRecarga).toHaveBeenCalled());
    expect(
      await screen.findByRole("button", { name: "Meta de 10 por semana", selected: true })
    ).toBeTruthy();
    expect(screen.getByText("/ 10")).toBeTruthy();
  });
});

describe("o convite do Visto Automático", () => {
  const comAnime = () => [obra("o1", "Frieren", { tipo: "anime" })];

  it("com algo para assistir e sem acesso, convida; 'Configurar agora' leva ao Assistindo", async () => {
    mockObras = comAnime();
    montar();
    expect(
      await screen.findByRole("header", { name: "Marque episódios automaticamente" })
    ).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "Configurar agora" }));
    expect(mockPush).toHaveBeenCalledWith("/assistindo");
  });

  it("'Agora não' guarda a marca e o convite some", async () => {
    mockObras = comAnime();
    montar();
    const alvo = await screen.findByRole("button", { name: "Agora não" });
    await act(async () => {
      fireEvent.press(alvo);
    });
    expect(mockDispensar).toHaveBeenCalledWith("ana");
    sumiu(screen.queryByRole("header", { name: "Marque episódios automaticamente" }));
  });

  it("só mangá na estante, acesso já dado ou convite dispensado: nada", async () => {
    mockObras = [obra("o1", "Berserk")];
    montar();
    await screen.findByText("Em cima da mesa");
    sumiu(screen.queryByText("Marque episódios automaticamente"));
    screen.unmount();

    mockObras = comAnime();
    mockAcesso = true;
    montar();
    await screen.findByText("Em cima da mesa");
    sumiu(screen.queryByText("Marque episódios automaticamente"));
    screen.unmount();

    mockAcesso = false;
    mockDispensado = true;
    montar();
    await screen.findByText("Em cima da mesa");
    await waitFor(() => sumiu(screen.queryByText("Marque episódios automaticamente")));
  });
});
