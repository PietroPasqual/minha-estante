import { act, renderHook, waitFor } from "@testing-library/react-native";

import { AVISO_FIM_DA_LEITURA, criarSessaoLeitura, criarTimer } from "@/nucleo/sessaoLeitura";
import type { Obra } from "@/recursos/estante/repositorio";
import {
  PREFERENCIAS_PADRAO,
  criarRepositorioDaSessao,
  type RepositorioDaSessao,
} from "@/recursos/sessao/repositorio";
import { bancoDeTeste } from "@/testes/banco-de-teste";

// ---------- o hook da sessão de leitura (Passo 14b, ADR 0049) ----------
// A regra (nucleo/sessaoLeitura) e a orquestração (controle) já tinham
// teste; a casca React, não. Estes casos montam o hook com o SQLite de
// verdade em memória e fixam o que só ele faz: a volta à tela relê a
// sessão, a obra vale só para a sessão de agora, a tela acesa, a
// vibração e as preferências.
jest.mock("expo-router", () => ({
  useFocusEffect: (efeito: () => void | (() => void)) => {
    (jest.requireActual("react") as typeof import("react")).useEffect(efeito, [efeito]);
  },
}));
const mockVibrar = jest.fn();
jest.mock("expo-haptics", () => ({
  notificationAsync: (...a: unknown[]) => mockVibrar(...a),
  NotificationFeedbackType: { Success: "success" },
}));
const mockAcender = jest.fn(async () => undefined);
const mockApagar = jest.fn(async () => undefined);
jest.mock("expo-keep-awake", () => ({
  activateKeepAwakeAsync: (...a: unknown[]) => mockAcender(...(a as [])),
  deactivateKeepAwake: (...a: unknown[]) => mockApagar(...(a as [])),
}));
const mockGarantir = jest.fn(async () => true);
const mockAplicar = jest.fn(async () => undefined);
jest.mock("@/recursos/sessao/avisosDoSistema", () => ({
  avisosDoSistema: {
    garantirPermissao: () => mockGarantir(),
    aplicar: (...a: unknown[]) => mockAplicar(...(a as [])),
  },
}));
let mockRepoSessao: RepositorioDaSessao;
const mockAbrirSessao = jest.fn(async () => mockRepoSessao);
jest.mock("@/recursos/sessao/contexto", () => ({
  obterRepositorioDaSessao: () => mockAbrirSessao(),
}));
const mockEstante = { porId: jest.fn() };
jest.mock("@/recursos/estante/contexto", () => ({ obterRepositorio: async () => mockEstante }));
const mockErro = jest.fn();
const mockAviso = jest.fn();
jest.mock("@/seguranca/logger", () => ({
  registrar: {
    erro: (...a: unknown[]) => mockErro(...a),
    aviso: (...a: unknown[]) => mockAviso(...a),
    info: jest.fn(),
  },
}));

const { useSessaoLeitura } = jest.requireActual<
  typeof import("@/recursos/sessao/useSessaoLeitura")
>("@/recursos/sessao/useSessaoLeitura");

const ANA = "ana";
const MIN = 60_000;
const TAG = "sessao-leitura";

const obra = (id: string, name: string): Obra =>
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
  }) as Obra;

const BERSERK = obra("o1", "Berserk");
const VAGABOND = obra("o2", "Vagabond");
const ESTANTE: Record<string, Obra> = { o1: BERSERK, o2: VAGABOND };

// Uma sessão gravada como se o app tivesse morrido com ela aberta.
async function gravada(campos: Partial<ReturnType<typeof criarSessaoLeitura>> = {}) {
  await mockRepoSessao.gravar(ANA, {
    ...criarSessaoLeitura("o1", Date.now() - MIN, ANA),
    ...campos,
  });
}

function montar(userId: string | null = ANA) {
  return renderHook(({ id }: { id: string | null }) => useSessaoLeitura(id), {
    initialProps: { id: userId },
  });
}

beforeEach(async () => {
  jest.clearAllMocks();
  mockRepoSessao = criarRepositorioDaSessao(bancoDeTeste());
  await mockRepoSessao.preparar();
  mockAbrirSessao.mockImplementation(async () => mockRepoSessao);
  mockGarantir.mockResolvedValue(true);
  mockEstante.porId.mockImplementation(async (_u: string, id: string) => ESTANTE[id] ?? null);
});

describe("a abertura", () => {
  it("sem conta, não abre nada", async () => {
    const { result } = montar(null);
    await act(async () => {});
    expect(mockAbrirSessao).not.toHaveBeenCalled();
    expect(result.current.maquina.sessao).toBeNull();
    expect(result.current.obra).toBeUndefined();
    expect(result.current.preferencias).toEqual(PREFERENCIAS_PADRAO);
  });

  it("volta à sessão que ficou no aparelho, com a obra dela, e reaplica os avisos", async () => {
    await gravada();
    const { result } = montar();
    await waitFor(() => expect(result.current.obra?.name).toBe("Berserk"));
    expect(result.current.maquina.sessao?.obraId).toBe("o1");
    expect(mockEstante.porId).toHaveBeenCalledWith(ANA, "o1");
    expect(mockAplicar).toHaveBeenCalled();
  });

  it("as preferências vêm do aparelho", async () => {
    await mockRepoSessao.mudarPreferencia("som", true);
    const { result } = montar();
    await waitFor(() => expect(result.current.preferencias.som).toBe(true));
    expect(result.current.preferencias.vibrar).toBe(true);
  });

  it("a falha ao abrir vai ao registro", async () => {
    mockAbrirSessao.mockRejectedValueOnce(new Error("disco"));
    montar();
    await waitFor(() =>
      expect(mockErro).toHaveBeenCalledWith(
        "não foi possível abrir a sessão de leitura",
        expect.any(Error)
      )
    );
  });
});

describe("a obra da sessão", () => {
  it("a obra que saiu da estante é null, e não 'ainda lendo'", async () => {
    await gravada({ obraId: "sumiu" });
    const { result } = montar();
    await waitFor(() => expect(result.current.obra).toBeNull());
  });

  it("ao trocar de obra, a antiga deixa de valer na hora", async () => {
    await gravada();
    const { result } = montar();
    await waitFor(() => expect(result.current.obra?.name).toBe("Berserk"));

    let entregar: (o: Obra) => void = () => {};
    mockEstante.porId.mockImplementationOnce(
      () =>
        new Promise<Obra>((r) => {
          entregar = r;
        })
    );
    await act(async () => {
      await result.current.despachar({ tipo: "definirObraDaSessao", obra: VAGABOND });
    });
    expect(result.current.maquina.sessao?.obraId).toBe("o2");
    // ainda lendo a nova: nem a antiga, nem "saiu da estante"
    expect(result.current.obra).toBeUndefined();
    await act(async () => entregar(VAGABOND));
    expect(result.current.obra?.name).toBe("Vagabond");
  });

  it("sem conta, a obra não vale, mesmo com a sessão ainda na memória", async () => {
    await gravada();
    const { result, rerender } = montar();
    await waitFor(() => expect(result.current.obra?.name).toBe("Berserk"));
    rerender({ id: null });
    expect(result.current.obra).toBeUndefined();
  });

  it("recarregar relê a obra (o + da tela)", async () => {
    await gravada();
    const { result } = montar();
    await waitFor(() => expect(result.current.obra?.chapter).toBe(10));
    mockEstante.porId.mockResolvedValueOnce({ ...BERSERK, chapter: 11 });
    await act(async () => {
      await result.current.recarregarObra();
    });
    expect(result.current.obra?.chapter).toBe(11);
  });

  it("a falha ao ler a obra vai ao registro", async () => {
    mockEstante.porId.mockRejectedValue(new Error("banco"));
    await gravada();
    montar();
    await waitFor(() =>
      expect(mockErro).toHaveBeenCalledWith("não foi possível ler a obra", expect.any(Error))
    );
  });
});

describe("a conta", () => {
  it("trocar de conta é outra sessão: a da conta anterior não aparece", async () => {
    await gravada();
    const { result, rerender } = montar();
    await waitFor(() => expect(result.current.maquina.sessao?.obraId).toBe("o1"));
    rerender({ id: "bia" });
    await waitFor(() => expect(result.current.maquina.sessao).toBeNull());
    // e a sessão da Ana continua no aparelho, para quando ela voltar
    expect((await mockRepoSessao.ler(ANA, Date.now())).sessao?.obraId).toBe("o1");
  });
});

describe("as ações", () => {
  it("começar grava no aparelho: a sessão sobrevive ao app", async () => {
    const { result } = montar();
    await waitFor(() => expect(mockAplicar).toHaveBeenCalled());
    await act(async () => {
      await result.current.despachar({ tipo: "iniciarSessaoLeitura", obra: BERSERK });
    });
    expect(result.current.maquina.sessao?.estado).toBe("lendo");
    const lida = await mockRepoSessao.ler(ANA, Date.now());
    expect(lida.sessao?.obraId).toBe("o1");
  });

  it("o primeiro cronômetro pede a permissão, e a negada aparece", async () => {
    mockGarantir.mockResolvedValue(false);
    await gravada();
    const { result } = montar();
    await waitFor(() => expect(result.current.obra?.name).toBe("Berserk"));
    expect(result.current.permissao).toBeNull();
    await act(async () => {
      const passo = await result.current.despachar({ tipo: "iniciarLimiteLeitura", minutos: 25 });
      expect(passo?.retorno).toBe(true);
    });
    expect(mockGarantir).toHaveBeenCalledTimes(1);
    expect(result.current.permissao).toBe(false);
  });

  it("a ação que não grava vai ao registro e devolve nada", async () => {
    await gravada();
    const { result } = montar();
    await waitFor(() => expect(result.current.obra?.name).toBe("Berserk"));
    jest.spyOn(mockRepoSessao, "gravar").mockRejectedValueOnce(new Error("disco cheio"));
    let passo: unknown = "nada";
    await act(async () => {
      passo = await result.current.despachar({ tipo: "alternarPausaSessao" });
    });
    expect(passo).toBeNull();
    expect(mockErro).toHaveBeenCalledWith(
      "a sessão de leitura não aplicou a ação",
      expect.any(Error)
    );
  });
});

describe("o fim do cronômetro com a tela aberta", () => {
  // Um cronômetro que termina daqui a pouco mais de meio segundo: o tique
  // de 1 s da tela é quem o vê terminar.
  const quaseNoFim = () => ({ limiteLeitura: criarTimer(25, Date.now() - 25 * MIN + 600)! });

  it("avisa e vibra", async () => {
    await gravada(quaseNoFim());
    const { result } = montar();
    await waitFor(() => expect(result.current.aviso).toBe(AVISO_FIM_DA_LEITURA), {
      timeout: 4000,
    });
    expect(mockVibrar).toHaveBeenCalledWith("success");
    act(() => result.current.limparAviso());
    expect(result.current.aviso).toBeNull();
  });

  it("com a vibração desligada, só avisa", async () => {
    await mockRepoSessao.mudarPreferencia("vibrar", false);
    await gravada(quaseNoFim());
    const { result } = montar();
    await waitFor(() => expect(result.current.aviso).toBe(AVISO_FIM_DA_LEITURA), {
      timeout: 4000,
    });
    expect(mockVibrar).not.toHaveBeenCalled();
  });
});

describe("a tela acesa", () => {
  it("só com a preferência ligada e a sessão lendo", async () => {
    await mockRepoSessao.mudarPreferencia("telaAcesa", true);
    await gravada();
    const { result } = montar();
    await waitFor(() => expect(mockAcender).toHaveBeenCalledWith(TAG));
    mockAcender.mockClear();
    mockApagar.mockClear();
    await act(async () => {
      await result.current.despachar({ tipo: "alternarPausaSessao" });
    });
    expect(result.current.maquina.sessao?.estado).toBe("pausado");
    expect(mockApagar).toHaveBeenCalledWith(TAG);
    expect(mockAcender).not.toHaveBeenCalled();
  });

  it("com a preferência desligada, a tela pode apagar", async () => {
    await gravada();
    const { result } = montar();
    await waitFor(() => expect(result.current.obra?.name).toBe("Berserk"));
    expect(result.current.maquina.sessao?.estado).toBe("lendo");
    expect(mockAcender).not.toHaveBeenCalled();
  });

  it("sair da tela solta a tela acesa", async () => {
    await mockRepoSessao.mudarPreferencia("telaAcesa", true);
    await gravada();
    const { unmount } = montar();
    await waitFor(() => expect(mockAcender).toHaveBeenCalledWith(TAG));
    mockApagar.mockClear();
    unmount();
    expect(mockApagar).toHaveBeenCalledWith(TAG);
  });

  // O que o roteiro de ponta a ponta achou (Passo 16i): apagar a tela que
  // nunca acendeu rejeita, e a rejeição ficava solta.
  it("apagar o que nunca acendeu não deixa promessa rejeitada solta", async () => {
    mockApagar.mockRejectedValue(new Error("has not activated yet"));
    await gravada();
    const { unmount } = montar();
    await waitFor(() => expect(mockApagar).toHaveBeenCalledWith(TAG));
    unmount();
    await waitFor(() =>
      expect(mockAviso).toHaveBeenCalledWith("a tela acesa não mudou", expect.any(Error))
    );
    expect(mockErro).not.toHaveBeenCalled();
    mockApagar.mockResolvedValue(undefined);
  });

  it("apagar que lança na hora também vai ao aviso", async () => {
    mockApagar.mockImplementation(() => {
      throw new Error("sem suporte");
    });
    await gravada();
    const { unmount } = montar();
    await waitFor(() =>
      expect(mockAviso).toHaveBeenCalledWith("a tela acesa não mudou", expect.any(Error))
    );
    unmount();
    mockApagar.mockImplementation(async () => undefined);
  });

  it("acender negado pelo sistema vai ao aviso", async () => {
    mockAcender.mockRejectedValueOnce(new Error("negado"));
    await mockRepoSessao.mudarPreferencia("telaAcesa", true);
    await gravada();
    montar();
    await waitFor(() =>
      expect(mockAviso).toHaveBeenCalledWith("a tela acesa não mudou", expect.any(Error))
    );
  });
});

describe("as preferências", () => {
  it("mudar grava no aparelho", async () => {
    const { result } = montar();
    await waitFor(() => expect(mockAplicar).toHaveBeenCalled());
    await act(async () => {
      await result.current.mudarPreferencia("telaAcesa", true);
    });
    expect(result.current.preferencias.telaAcesa).toBe(true);
    expect((await mockRepoSessao.preferencias()).telaAcesa).toBe(true);
  });

  it("o som reagenda o aviso que já estava marcado, já com som", async () => {
    await gravada({ limiteLeitura: criarTimer(25, Date.now())! });
    const { result } = montar();
    await waitFor(() => expect(result.current.obra?.name).toBe("Berserk"));
    mockAplicar.mockClear();
    await act(async () => {
      await result.current.mudarPreferencia("som", true);
    });
    expect(mockAplicar).toHaveBeenCalledTimes(1);
    expect(mockAplicar).toHaveBeenCalledWith(expect.any(Array), true);
  });

  it("as outras não reagendam nada", async () => {
    await gravada();
    const { result } = montar();
    await waitFor(() => expect(result.current.obra?.name).toBe("Berserk"));
    mockAplicar.mockClear();
    await act(async () => {
      await result.current.mudarPreferencia("vibrar", false);
    });
    expect(mockAplicar).not.toHaveBeenCalled();
  });
});
