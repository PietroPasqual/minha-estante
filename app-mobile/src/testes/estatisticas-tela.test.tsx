import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import { ProvedorDeTema } from "@/design/tema";
import type { Leitura } from "@/nucleo/streak";
import type { Obra } from "@/recursos/estante/repositorio";

// ---------- a tela de Estatísticas (ADR 0037) ----------
// O foco da tela vira um efeito comum: abrir é focar.
jest.mock("expo-router", () => ({
  useRouter: () => ({ back: jest.fn(), push: jest.fn() }),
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
  await waitFor(() => expect(screen.queryByLabelText("Carregando")).toBeNull());
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers({ now: AGORA, doNotFake: ["nextTick", "setImmediate", "queueMicrotask"] });
  mockMarcas.clear();
  mockObras = [];
  mockLeituras = [];
  mockFalha = null;
});

afterEach(() => {
  jest.useRealTimers();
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
    expect(screen.getByLabelText("Finalizadas: 1")).toBeTruthy();
    expect(screen.getByLabelText("Nota média: 8.5")).toBeTruthy();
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
    render(
      <ProvedorDeTema>
        <Estatisticas />
      </ProvedorDeTema>
    );
    await waitFor(() =>
      expect(screen.getByText(/Não foi possível ler a sua estante/)).toBeTruthy()
    );
    expect(screen.queryByLabelText("Obras: 0")).toBeNull();
    expect(mockErro).toHaveBeenCalledWith(
      "as estatísticas não conseguiram ler o aparelho",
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
    mockLocal.gravar.mockRejectedValueOnce(new Error("cheio"));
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
    expect(screen.getByLabelText(/^Quantas obras em cada nota, de 1 a 10\. 1: 0;/)).toBeTruthy();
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
