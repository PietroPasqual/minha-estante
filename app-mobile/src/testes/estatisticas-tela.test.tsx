import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { StyleSheet, type ViewStyle } from "react-native";
import type { ReactTestInstance } from "react-test-renderer";

import { Cartao } from "@/componentes/Cartao";
import { ProvedorDeTema } from "@/design/tema";
import { borda, cores } from "@/design/tokens";
import { Esqueleto } from "@/componentes/Esqueleto";
import type { Leitura } from "@/nucleo/streak";
import type { Obra } from "@/recursos/estante/repositorio";
import { sumiu } from "@/testes/esperar";

const cartaoDe = (no: ReactTestInstance) => {
  let atual: ReactTestInstance | null = no;
  while (atual && atual.type !== Cartao) atual = atual.parent;
  return atual;
};

// ---------- a tela de Estatísticas (ADR 0037) ----------
// O foco da tela vira um efeito comum: abrir é focar.
const mockDismissTo = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ back: jest.fn(), push: jest.fn(), dismissTo: mockDismissTo }),
  useFocusEffect: (efeito: () => void | (() => void)) =>
    jest.requireActual<typeof import("react")>("react").useEffect(efeito, [efeito]),
  Stack: { Screen: () => null },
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

const mockMarcas = new Map<string, string>();
const mockLocal = {
  ler: jest.fn(async (k: string) => mockMarcas.get(k) ?? null),
  gravar: jest.fn(async (k: string, v: string) => void mockMarcas.set(k, v)),
};
jest.mock("@/dados/local", () => ({ local: mockLocal }));

let mockObras: Obra[] = [];
let mockLeituras: Leitura[] = [];
let mockFalha: Error | null = null;
const mockDesde = jest.fn();
jest.mock("@/recursos/estante/contexto", () => ({
  obterRepositorio: async () => {
    if (mockFalha) throw mockFalha;
    return {
      todas: async () => mockObras,
      leituras: {
        desde: async (u: string, d: string) => {
          mockDesde(u, d);
          return mockLeituras;
        },
      },
    };
  },
}));

// As contagens das conquistas: um servidor de mentira que responde (ou não).
type ContagensDeMentira = {
  amigos: number;
  grupos: number;
  importadas: number;
  alvo: number | null;
};
let mockServidor: ContagensDeMentira | null = null;
jest.mock("@/recursos/conquistas/contexto", () => ({
  fonteDasContagens: () => {
    const responder = async (campo: "amigos" | "grupos" | "importadas") => {
      if (!mockServidor) throw new Error("Network request failed");
      return { count: mockServidor[campo], error: null };
    };
    return {
      amigos: () => responder("amigos"),
      grupos: () => responder("grupos"),
      importadas: () => responder("importadas"),
      alvo: async () => {
        if (!mockServidor) throw new Error("Network request failed");
        return mockServidor.alvo;
      },
    };
  },
}));

const mockErro = jest.fn();
const mockAviso = jest.fn();
jest.mock("@/seguranca/logger", () => ({
  registrar: {
    erro: (...a: unknown[]) => mockErro(...a),
    aviso: (...a: unknown[]) => mockAviso(...a),
    info: jest.fn(),
  },
}));

const Estatisticas = (
  jest.requireActual("../../app/estatisticas") as { default: () => React.ReactElement }
).default;

const obra = (campos: Partial<Obra> = {}): Obra => ({
  id: "o1",
  name: "Berserk",
  chapter: 1,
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
  atualizadaEm: 0,
  ...campos,
});

// Um relógio parado: as semanas, os meses e o ano dependem de "agora".
const AGORA = new Date("2026-10-01T15:00:00-03:00");

async function montar() {
  render(
    <ProvedorDeTema>
      <Estatisticas />
    </ProvedorDeTema>
  );
  await waitFor(() => sumiu(screen.queryByLabelText("Carregando")));
}

// ---------- o primeiro desenho é o mais caro ----------
// Com o cache do jest frio (o do CI), o primeiro render paga a
// transformação dos módulos do React Native que a tela puxa: 4,3 s no primeiro teste desta tela
// medidos em 02/10, contra os 5 s de prazo de um teste. O aquecimento fica
// fora dos testes, com prazo próprio: eles medem a tela, e não o babel.
beforeAll(async () => {
  const { unmount } = render(
    <ProvedorDeTema>
      <Estatisticas />
    </ProvedorDeTema>
  );
  await waitFor(() => sumiu(screen.queryByLabelText("Carregando")));
  unmount();
}, 30_000);

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers({ now: AGORA, doNotFake: ["nextTick", "setImmediate", "queueMicrotask"] });
  mockMarcas.clear();
  mockObras = [];
  mockLeituras = [];
  mockFalha = null;
  mockServidor = { amigos: 0, grupos: 0, importadas: 0, alvo: null };
  mockLocal.gravar.mockImplementation(async (k: string, v: string) => void mockMarcas.set(k, v));
});

afterEach(() => {
  jest.useRealTimers();
});

describe("o carregamento", () => {
  it("é o desenho da tela em esqueleto, com o nome Carregando", async () => {
    render(
      <ProvedorDeTema>
        <Estatisticas />
      </ProvedorDeTema>
    );
    expect(screen.getByLabelText("Carregando")).toBeTruthy();
    expect(screen.UNSAFE_getAllByType(Esqueleto).length).toBeGreaterThanOrEqual(4);
    await waitFor(() => sumiu(screen.queryByLabelText("Carregando")));
  });
});

describe("os números do topo", () => {
  it("contam só as ativas: obras, lidos por unidade, finalizadas e nota média", async () => {
    mockObras = [
      obra({ id: "a", chapter: 200, status: "finalizado", rating: 8 }),
      obra({ id: "b", tipo: "anime", chapter: 24, rating: 9 }),
      obra({ id: "c", chapter: 10, rating: 0 }),
      obra({ id: "d", chapter: 999, status: "finalizado", rating: 2, tags: ["_arquivada"] }),
    ];
    await montar();
    expect(screen.getByLabelText("Obras: 3")).toBeTruthy();
    expect(screen.getByLabelText("Lidos: 210 cap. · 24 ep.")).toBeTruthy();
    // Uma unidade por linha (Passo 16c, ADR 0058): na letra grande, a
    // soma inteira quebrava no meio de um número.
    expect(screen.getByText("210 cap.", { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByText("24 ep.", { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByLabelText("Finalizadas: 1")).toBeTruthy();
    expect(screen.getByLabelText("Nota média: 8.5")).toBeTruthy();
  });

  it("os quadros só informam: borda fina (ADR 0078)", async () => {
    mockObras = [obra()];
    await montar();
    for (const rotulo of ["Obras: 1", "Finalizadas: 0"]) {
      expect(cartaoDe(screen.getByLabelText(rotulo))?.props.discreto).toBe(true);
    }
  });

  it("estante vazia: zeros e o traço da nota", async () => {
    await montar();
    expect(screen.getByLabelText("Obras: 0")).toBeTruthy();
    expect(screen.getByLabelText("Lidos: 0")).toBeTruthy();
    expect(screen.getByLabelText("Nota média: —")).toBeTruthy();
    // a história inteira do aparelho, e não só a semana
    expect(mockDesde).toHaveBeenCalledWith("ana", "1970-01-01T00:00:00.000Z");
  });

  it("o aparelho que não lê é um erro dito, e não uma tela de zeros", async () => {
    mockFalha = new Error("disco");
    // A tela tenta de novo duas vezes antes de dizer o erro (ADR 0061).
    jest.useFakeTimers();
    try {
      render(
        <ProvedorDeTema>
          <Estatisticas />
        </ProvedorDeTema>
      );
      // Cada passo num `act` próprio: o React só roda os efeitos no fim.
      for (const passo of [1600, 4100]) {
        await act(async () => {
          await jest.advanceTimersByTimeAsync(passo);
        });
      }
    } finally {
      jest.useRealTimers();
    }
    expect(screen.getByText(/Não foi possível ler a sua estante/)).toBeTruthy();
    expect(screen.queryByLabelText("Obras: 0")).toBeNull();
    expect(mockErro).toHaveBeenCalledWith(
      "as conquistas não conseguiram ler o aparelho",
      expect.anything()
    );
  });
});

describe("as semanas e os meses", () => {
  beforeEach(() => {
    mockObras = [obra()];
    mockLeituras = [
      { delta: 3, created_at: "2026-09-30T12:00:00Z" },
      { delta: 2, created_at: "2026-09-22T12:00:00Z" },
      { delta: 7, created_at: "2026-06-10T12:00:00Z" },
    ];
  });

  it("oito semanas, a última em destaque, com os números ditos", async () => {
    await montar();
    expect(
      screen.getByLabelText(
        "Progresso por semana. 10/08: 0; 17/08: 0; 24/08: 0; 31/08: 0; 07/09: 0; 14/09: 0; 21/09: 2; 28/09: 3."
      )
    ).toBeTruthy();
  });

  it("o mapa é o padrão; trocar para colunas fica guardado no aparelho", async () => {
    await montar();
    expect(screen.getByLabelText(/^Mapa dos últimos 182 dias: 3 dias com leitura/)).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByLabelText(/^Colunas:/)));
    expect(mockMarcas.get("streak:vista")).toBe("colunas");
    expect(
      screen.getByLabelText("Leituras por mês. mai: 0; jun: 7; jul: 0; ago: 0; set: 5; out: 0.")
    ).toBeTruthy();
    expect(screen.queryByLabelText(/^Mapa dos últimos/)).toBeNull();
    await act(async () => fireEvent.press(screen.getByLabelText(/^Mapa:/)));
    expect(mockMarcas.get("streak:vista")).toBe("mapa");
  });

  // O "Mapa | Colunas" é o `.chart-vista` do site, que acende no vermelho
  // — o único chip escolhido vermelho fora do status (ADR 0075).
  it("a vista escolhida acende no vermelho, como no site", async () => {
    await montar();
    const mapa = screen.getByLabelText(/^Mapa:/);
    expect(StyleSheet.flatten(mapa.props.style as ViewStyle).backgroundColor).toBe(cores.claro.red);
    expect(
      StyleSheet.flatten(screen.getByLabelText(/^Colunas:/).props.style as ViewStyle)
        .backgroundColor
    ).toBe(cores.claro.surface);
  });

  it("quem escolheu colunas abre em colunas", async () => {
    mockMarcas.set("streak:vista", "colunas");
    await montar();
    await waitFor(() => expect(screen.getByLabelText(/^Leituras por mês/)).toBeTruthy());
  });

  it("quem escolheu o mapa (ou guardou outra coisa) abre no mapa", async () => {
    for (const guardada of ["mapa", "lixo"]) {
      mockMarcas.set("streak:vista", guardada);
      const { unmount } = render(
        <ProvedorDeTema>
          <Estatisticas />
        </ProvedorDeTema>
      );
      await waitFor(() => expect(mockLocal.ler).toHaveBeenCalled());
      await waitFor(() => expect(screen.getByLabelText(/^Mapa dos últimos 182 dias/)).toBeTruthy());
      expect(screen.queryByLabelText(/^Leituras por mês/)).toBeNull();
      unmount();
    }
  });

  it("sem leitura nenhuma, os seis meses nem aparecem", async () => {
    mockLeituras = [];
    await montar();
    expect(screen.queryByText("Últimos 6 meses")).toBeNull();
  });

  it("a vista que não se lê nem se grava fica no log, e a tela segue", async () => {
    mockLocal.ler.mockRejectedValueOnce(new Error("disco"));
    // só a vista falha ao gravar: as contagens das conquistas também gravam
    mockLocal.gravar.mockImplementation(async (k: string, v: string) => {
      if (k === "streak:vista") throw new Error("cheio");
      mockMarcas.set(k, v);
    });
    await montar();
    await act(async () => fireEvent.press(screen.getByLabelText(/^Colunas:/)));
    expect(screen.getByLabelText(/^Leituras por mês/)).toBeTruthy();
    expect(mockAviso).toHaveBeenCalledWith(
      "não deu para ler a vista dos seis meses",
      expect.anything()
    );
    expect(mockAviso).toHaveBeenCalledWith(
      "não deu para guardar a vista dos seis meses",
      expect.anything()
    );
  });

  it("os meses ganham o ano quando a janela atravessa o Ano-Novo", async () => {
    jest.setSystemTime(new Date("2026-02-10T12:00:00-03:00"));
    mockMarcas.set("streak:vista", "colunas");
    mockLeituras = [{ delta: 4, created_at: "2025-12-10T12:00:00Z" }];
    await montar();
    await waitFor(() =>
      expect(
        screen.getByLabelText(
          "Leituras por mês. set/25: 0; out/25: 0; nov/25: 0; dez/25: 4; jan/26: 0; fev/26: 0."
        )
      ).toBeTruthy()
    );
  });
});

describe("como você dá nota", () => {
  it("sem nota: o convite", async () => {
    mockObras = [obra()];
    await montar();
    expect(screen.getByText(/Você ainda não avaliou nenhuma obra/)).toBeTruthy();
  });

  it("poucas notas: a média e quantas faltam", async () => {
    mockObras = [obra({ id: "a", rating: 8 }), obra({ id: "b", rating: 6 })];
    await montar();
    expect(screen.getByText(/Média 7 em 2 notas\. Avalie mais 3/)).toBeTruthy();
    // O gráfico é tocável: cada nota com obras é um botão, e a vazia não.
    expect(screen.getByLabelText("Quantas obras em cada nota, de 1 a 10")).toBeTruthy();
    expect(screen.getByRole("button", { name: "8: 1" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "9: 0" })).toBeNull();
  });

  it("tocar numa nota abre a estante com aquela nota para cima", async () => {
    mockDismissTo.mockClear();
    mockObras = [obra({ id: "a", rating: 8 }), obra({ id: "b", rating: 6 })];
    await montar();
    fireEvent.press(screen.getByRole("button", { name: "8: 1" }));
    expect(mockDismissTo).toHaveBeenCalledWith({
      pathname: "/estante",
      params: expect.objectContaining({ filtroNota: "8", vez: expect.any(String) }),
    });
  });

  it("uma nota só fala no singular", async () => {
    mockObras = [obra({ id: "a", rating: 8 })];
    await montar();
    expect(screen.getByText(/Média 8 em 1 nota\. Avalie mais 4/)).toBeTruthy();
  });

  it("cinco ou mais: a frase da web", async () => {
    mockObras = [9, 9, 9, 10, 9].map((r, i) => obra({ id: `n${i}`, rating: r }));
    await montar();
    expect(
      screen.getByText(
        "Você dá nota alta para quase tudo — média 9.2, e quase todas as 5 notas perto dela."
      )
    ).toBeTruthy();
  });
});

describe("os gêneros", () => {
  it("sem gênero: o convite", async () => {
    mockObras = [obra({ tags: ["reler depois"] })];
    await montar();
    expect(screen.getByText(/Nenhuma obra sua tem gênero ainda/)).toBeTruthy();
  });

  it("mais lidos, melhor avaliados (com o mínimo) e as que ficaram de fora", async () => {
    mockObras = [
      obra({ id: "a", tags: ["Ação"], rating: 8 }),
      obra({ id: "b", tags: ["ação", "Drama"], rating: 10 }),
      obra({ id: "c", tags: ["Ação"], rating: 6 }),
      obra({ id: "d", tags: ["reler depois"] }),
    ];
    await montar();
    expect(screen.getByLabelText("1º: Ação, 3")).toBeTruthy();
    expect(screen.getByLabelText("2º: Drama, 1")).toBeTruthy();
    // Ação tem três avaliadas, Drama uma: só Ação entra
    expect(screen.getAllByLabelText(/^1º: Ação/)).toHaveLength(2);
    expect(screen.getByText(/1 obra sua não tem gênero e ficou de fora/)).toBeTruthy();
  });

  it("tocar num gênero abre a estante com todas as grafias dele", async () => {
    mockDismissTo.mockClear();
    mockObras = [obra({ id: "a", tags: ["Ação"] }), obra({ id: "b", tags: ["acao", "Drama"] })];
    await montar();
    fireEvent.press(screen.getByLabelText("1º: Ação, 2"));
    const params = (mockDismissTo.mock.calls[0]?.[0] as { params: { filtroTags: string } }).params;
    expect(JSON.parse(params.filtroTags)).toEqual(["Ação", "acao"]);
  });

  it("cada gênero tem uma barra do tamanho dele, a do 1º em vermelho, e uma linha entre eles", async () => {
    mockObras = [
      obra({ id: "a", tags: ["Ação"], rating: 8 }),
      obra({ id: "b", tags: ["Ação"], rating: 10 }),
      obra({ id: "c", tags: ["Ação", "Drama"], rating: 6 }),
      obra({ id: "d", tags: ["Ação"] }),
    ];
    await montar();
    const barra = (genero: string) =>
      StyleSheet.flatten(
        screen.getAllByTestId(`barra-do-genero-${genero}`)[0]!.props.style as ViewStyle
      );
    expect(barra("Ação")).toMatchObject({ width: "100%", backgroundColor: cores.claro.red });
    expect(barra("Drama")).toMatchObject({ width: "25%", backgroundColor: cores.claro.ink });
    expect(screen.getAllByTestId("barra-do-genero-Ação")[1]!.props.style).toMatchObject({
      width: "80%",
    });
    const estilo = (rotulo: string) =>
      StyleSheet.flatten(screen.getByLabelText(rotulo).props.style as ViewStyle);
    expect(estilo("1º: Ação, 4").borderTopWidth).toBe(0);
    expect(estilo("2º: Drama, 1")).toMatchObject({ borderTopWidth: borda.fina, minHeight: 44 });
  });

  it("sem três avaliadas num gênero, a lista de melhores explica o porquê", async () => {
    mockObras = [obra({ tags: ["Drama"], rating: 9 }), obra({ id: "x", tags: ["Drama"] })];
    await montar();
    expect(screen.getByText(/Preciso de 3 obras avaliadas num mesmo gênero/)).toBeTruthy();
    expect(screen.queryByText(/de fora dessas contas/)).toBeNull();
  });

  it("várias sem gênero falam no plural", async () => {
    mockObras = [obra({ tags: ["Drama"] }), obra({ id: "x" }), obra({ id: "y" })];
    await montar();
    expect(screen.getByText(/2 obras suas não têm gênero e ficaram de fora/)).toBeTruthy();
  });
});

describe("o ritmo", () => {
  const terminada = (id: string, name: string, de: string, ate: string, chapter = 100) =>
    obra({
      id,
      name,
      chapter,
      status: "finalizado",
      criadaEm: de,
      finalizacoes: [ate],
    });

  it("sem leitura cronometrada: o convite", async () => {
    mockObras = [obra()];
    await montar();
    expect(screen.getByText(/Ainda não terminei de cronometrar nenhuma leitura sua/)).toBeTruthy();
  });

  it("uma ou duas: quantas faltam", async () => {
    mockObras = [terminada("a", "Akira", "2026-01-01T12:00:00Z", "2026-01-08T12:00:00Z")];
    await montar();
    expect(screen.getByText(/Uma leitura cronometrada até agora\. Termine mais 2/)).toBeTruthy();
    // uma leitura só é a mais rápida E a mais lenta: a régua não se desenha
    expect(screen.queryByLabelText(/dias na mais rápida/)).toBeNull();
    expect(screen.queryByLabelText(/dias na mais lenta/)).toBeNull();
  });

  it("três: a frase, a mais rápida, a mais lenta e as maratonas", async () => {
    mockObras = [
      terminada("a", "Akira", "2026-01-01T12:00:00Z", "2026-01-08T12:00:00Z"),
      terminada("b", "Monster", "2026-02-01T10:00:00Z", "2026-02-01T20:00:00Z", 50),
      terminada("c", "Berserk", "2026-03-01T12:00:00Z", "2026-03-31T12:00:00Z", 300),
    ];
    await montar();
    expect(screen.getByText("Você termina o que começa em 7 dias, na mediana.")).toBeTruthy();
    expect(screen.getByLabelText("dias na mais rápida · Monster: 0")).toBeTruthy();
    expect(screen.getByLabelText("dias na mais lenta · Berserk: 30")).toBeTruthy();
    expect(screen.getByLabelText("1º: Monster, 50 cap. no mesmo dia")).toBeTruthy();
    expect(screen.getByLabelText("2º: Akira, 14.3 cap./dia")).toBeTruthy();
    expect(screen.getByLabelText("3º: Berserk, 10 cap./dia")).toBeTruthy();
  });

  it("começo desconhecido vira piso, e a tela diz", async () => {
    mockObras = [
      terminada("a", "Akira", "2026-01-01T12:00:00Z", "2026-01-08T12:00:00Z"),
      obra({
        id: "r",
        name: "Restaurada",
        status: "finalizado",
        finalizacoes: ["2026-04-01T12:00:00Z"],
      }),
      obra({
        id: "s",
        name: "Outra",
        status: "finalizado",
        finalizacoes: ["2026-05-01T12:00:00Z"],
      }),
    ];
    await montar();
    expect(screen.getByText(/2 leituras começaram antes de entrar na estante/)).toBeTruthy();
    expect(screen.getByText(/as durações delas são um piso/)).toBeTruthy();
  });
});

describe("o ano a ano", () => {
  it("sem data de término: o convite", async () => {
    mockObras = [obra()];
    await montar();
    expect(screen.getByText(/Nenhuma leitura sua tem data de término ainda/)).toBeTruthy();
  });

  it("um ano só: volte no ano que vem, com as que ficaram de fora", async () => {
    mockObras = [
      obra({ id: "a", status: "finalizado", finalizacoes: ["2026-05-01T12:00:00Z"] }),
      obra({ id: "b", status: "finalizado" }),
    ];
    await montar();
    expect(screen.getByText(/Ainda é seu primeiro ano com leituras terminadas/)).toBeTruthy();
    expect(screen.getByText(/\(1 sem data de término ficaram de fora\.\)/)).toBeTruthy();
    expect(screen.getByLabelText("Leituras terminadas por ano. '26: 1.")).toBeTruthy();
  });

  it("dois anos: a frase da web", async () => {
    mockObras = [
      obra({ id: "a", status: "finalizado", finalizacoes: ["2025-05-01T12:00:00Z"] }),
      obra({ id: "b", status: "finalizado", finalizacoes: ["2026-05-01T12:00:00Z"] }),
      obra({ id: "c", status: "finalizado", finalizacoes: ["2026-06-01T12:00:00Z"] }),
    ];
    await montar();
    expect(
      screen.getByText("2026 é o seu melhor ano até agora: 2 leituras terminadas.")
    ).toBeTruthy();
  });
});

describe("as conquistas", () => {
  const rotulo = (texto: RegExp) => screen.getByLabelText(texto);

  it("cada conquista só informa: borda fina, e a barra sem contorno (ADR 0078)", async () => {
    mockObras = [obra()];
    await montar();
    await waitFor(() => expect(screen.getByText(/^Conquistas · /)).toBeTruthy());
    expect(cartaoDe(rotulo(/^Colecionador\./))?.props.discreto).toBe(true);
    const trilha = screen.getByTestId("progresso-colecionador").parent as ReactTestInstance;
    expect(StyleSheet.flatten(trilha.props.style as ViewStyle).borderWidth).toBeUndefined();
  });

  it("a feita tem a faixa dourada; a trancada não, e não fica apagada", async () => {
    mockObras = [obra()];
    await montar();
    await waitFor(() => expect(screen.getByText(/^Conquistas · /)).toBeTruthy());
    const faixa = (id: string) =>
      StyleSheet.flatten(screen.getByTestId(`faixa-${id}`).props.style as ViewStyle);
    expect(faixa("primeira-pagina")).toMatchObject({ width: 4, backgroundColor: cores.claro.gold });
    expect(faixa("colecionador")).toMatchObject({ width: 4, backgroundColor: "transparent" });
    expect(
      StyleSheet.flatten(rotulo(/^Colecionador\./).props.style as ViewStyle).opacity
    ).toBeUndefined();
  });

  it("o placar, a feita e a trancada com o quanto falta", async () => {
    mockObras = [obra()];
    await montar();
    await waitFor(() => expect(screen.getByText(/^Conquistas · /)).toBeTruthy());
    expect(rotulo(/^Primeira página\. Adicione sua primeira obra\. conquistada$/)).toBeTruthy();
    expect(rotulo(/^Colecionador\. 10 obras na estante\. ainda não\. 1 de 10$/)).toBeTruthy();
    expect(
      (screen.getByTestId("progresso-colecionador").props.style as { width: string }).width
    ).toBe("10%");
    // a feita mostra o desenho dela; as outras, o cadeado
    expect(screen.getByTestId("icone-Primeira página")).toBeTruthy();
    expect(screen.queryByTestId("icone-Colecionador")).toBeNull();
    // o placar e os cadeados contam a mesma coisa
    const feitas = Number(
      /Conquistas · (\d+)\/43/.exec(
        screen.getByText(/^Conquistas · /).props.children as string
      )?.[1]
    );
    expect(feitas).toBeGreaterThan(0);
    expect(screen.getAllByTestId("icone-trancado").length).toBe(43 - feitas);
  });

  it("o servidor diz amigos, grupos, importadas e o alvo: as seis viram respostas", async () => {
    mockServidor = { amigos: 1, grupos: 1, importadas: 1, alvo: 2 };
    mockObras = [obra()];
    mockLeituras = [{ delta: 3, created_at: "2026-09-30T15:00:00Z" }];
    await montar();
    await waitFor(() => expect(rotulo(/^Sociável\. .*conquistada$/)).toBeTruthy());
    expect(rotulo(/^Em boa companhia\. .*conquistada$/)).toBeTruthy();
    expect(rotulo(/^Boa indicação\. .*conquistada$/)).toBeTruthy();
    expect(rotulo(/^Meta batida\. .*conquistada$/)).toBeTruthy();
    expect(rotulo(/^Rede formada\. .*ainda não\. 1 de 5$/)).toBeTruthy();
    expect(screen.queryByText(/dependem de amigos/)).toBeNull();
    expect(screen.queryByText(/como na última conexão/)).toBeNull();
  });

  it("sem servidor e sem nada guardado: as seis ficam a conferir, e não trancadas", async () => {
    mockServidor = null;
    mockObras = [obra()];
    await montar();
    await waitFor(() =>
      expect(screen.getByText(/^6 dependem de amigos, grupos e da meta/)).toBeTruthy()
    );
    expect(rotulo(/^Sociável\. .*falta conferir com a internet$/)).toBeTruthy();
    expect(rotulo(/^Meta batida\. .*falta conferir com a internet$/)).toBeTruthy();
    expect(screen.getAllByText("Falta conferir")).toHaveLength(6);
  });

  it("sem servidor, o que ficou da última vez, com a data", async () => {
    mockMarcas.set(
      "conquistas:contagens:ana",
      JSON.stringify({ amigos: 5, grupos: 0, importadas: 0, alvo: 30, em: "2026-09-20T12:00:00Z" })
    );
    mockServidor = null;
    mockObras = [obra()];
    await montar();
    await waitFor(() =>
      expect(
        screen.getByText("Amigos, grupos e meta como na última conexão, em 20/09.")
      ).toBeTruthy()
    );
    expect(rotulo(/^Rede formada\. .*conquistada$/)).toBeTruthy();
    expect(screen.queryByText("Falta conferir")).toBeNull();
  });

  it("sem backup exportado no aparelho: nem feita, nem trancada — e a tela diz como abrir", async () => {
    await montar();
    await waitFor(() =>
      expect(rotulo(/^Precavido\. .*o app só sabe do backup exportado nele/)).toBeTruthy()
    );
    expect(screen.getByText("Exporte a estante para abrir")).toBeTruthy();
  });

  it("o backup exportado neste aparelho abre a Precavido (Passo 12f)", async () => {
    mockMarcas.set("conquistas:backup:ana", "1");
    await montar();
    await waitFor(() => expect(rotulo(/^Precavido\. .*conquistada$/)).toBeTruthy());
    expect(screen.queryByText("Exporte a estante para abrir")).toBeNull();
  });

  it("a leitura de madrugada abre a Coruja e deixa a marca, que não fecha", async () => {
    mockLeituras = [{ delta: 1, created_at: "2026-09-30T05:30:00Z" }];
    await montar();
    await waitFor(() => expect(rotulo(/^Coruja\. .*conquistada$/)).toBeTruthy());
    expect(mockMarcas.get("conquistas:coruja:ana")).toBe("1");
  });

  it("a marca sozinha basta, quando a leitura já saiu da janela", async () => {
    mockMarcas.set("conquistas:coruja:ana", "1");
    await montar();
    await waitFor(() => expect(rotulo(/^Coruja\. .*conquistada$/)).toBeTruthy());
  });

  it("a maior semana conta para o Velocista", async () => {
    mockLeituras = [{ delta: 50, created_at: "2026-09-29T15:00:00Z" }];
    await montar();
    await waitFor(() => expect(rotulo(/^Velocista\. .*conquistada$/)).toBeTruthy());
  });
});
