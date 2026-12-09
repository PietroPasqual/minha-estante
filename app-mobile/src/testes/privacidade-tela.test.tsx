import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import type { ReactTestInstance } from "react-test-renderer";

import { Cartao } from "@/componentes/Cartao";
import { ProvedorDeTema } from "@/design/tema";
import { sumiu } from "@/testes/esperar";

const cartaoDe = (no: ReactTestInstance) => {
  let atual: ReactTestInstance | null = no;
  while (atual && atual.type !== Cartao) atual = atual.parent;
  return atual;
};

// ---------- a tela de Privacidade (Passo 12d, ADR 0040) ----------
const mockPush = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn() }),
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

let mockLinha: Record<string, unknown> | null = null;
let mockSemRede = false;
const mockLer = jest.fn();
const mockGravar = jest.fn();
jest.mock("@/recursos/perfil/contexto", () => ({
  fonteDoPerfil: () => ({
    ler: (u: string, c: string) => mockLer(u, c),
    gravar: (u: string, campos: object, c: string) => mockGravar(u, campos, c),
    totais: jest.fn(),
  }),
}));

// As anotações em lote (Passo 12e): a estante do aparelho e o lote.
type ObraDeMentira = { nota: string | null; notaPublica: boolean };
let mockObras: ObraDeMentira[] = [];
const mockLote = jest.fn();
jest.mock("@/recursos/estante/contexto", () => ({
  obterRepositorio: async () => ({ todas: async () => mockObras }),
  marcarTodasAsNotasDaConta: (u: string, p: boolean) => mockLote(u, p),
}));

const mockAviso = jest.fn();
jest.mock("@/seguranca/logger", () => ({
  registrar: { erro: jest.fn(), aviso: (...a: unknown[]) => mockAviso(...a), info: jest.fn() },
}));

const Privacidade = (
  jest.requireActual("../../app/privacidade") as { default: () => React.ReactElement }
).default;

const LINHA = {
  user_id: "ana",
  visibilidade: "amigos",
  estante_visivel: "amigos",
  mostrar_nivel: true,
};
const COLUNAS = "user_id,visibilidade,estante_visivel,mostrar_nivel";

async function montar() {
  render(
    <ProvedorDeTema>
      <Privacidade />
    </ProvedorDeTema>
  );
  await waitFor(() => sumiu(screen.queryByLabelText("Carregando")));
}

// O primeiro render paga a transformação dos módulos com o cache frio (ver
// perfil-tela.test.tsx); o aquecimento fica fora do prazo dos testes.
beforeAll(async () => {
  mockLer.mockResolvedValue({ data: null, error: null });
  const { unmount } = render(
    <ProvedorDeTema>
      <Privacidade />
    </ProvedorDeTema>
  );
  await waitFor(() => sumiu(screen.queryByLabelText("Carregando")));
  unmount();
}, 30_000);

beforeEach(() => {
  jest.clearAllMocks();
  jest.restoreAllMocks();
  mockObras = [];
  mockLote.mockResolvedValue(0);
  mockLinha = { ...LINHA };
  mockSemRede = false;
  mockLer.mockImplementation(async () => {
    if (mockSemRede) throw new TypeError("Network request failed");
    return { data: mockLinha, error: null };
  });
  mockGravar.mockImplementation(async (_u: string, campos: object) => {
    mockLinha = { ...(mockLinha ?? {}), ...campos };
    return { data: mockLinha, error: null };
  });
});

const chip = (nome: string) => screen.getByRole("button", { name: nome });
const marcado = (nome: string) => chip(nome).props.accessibilityState?.selected;

describe("o que está valendo", () => {
  it("lê só do servidor, e marca o gravado", async () => {
    await montar();
    expect(mockLer).toHaveBeenCalledWith("ana", COLUNAS);
    expect(marcado("Quem vê seu perfil: Amigos")).toBe(true);
    expect(marcado("Quem vê seu perfil: Qualquer pessoa")).toBe(false);
    expect(marcado("Quem vê sua estante: Amigos")).toBe(true);
    expect(screen.getByRole("switch").props.value).toBe(true);
  });

  it("quem vê o quê, em palavras, com as regras da web", async () => {
    await montar();
    expect(screen.getByText(/vê o perfil e a estante\.$/)).toBeTruthy();
    expect(screen.getByText(/vê o perfil; a estante, não\.$/)).toBeTruthy();
    expect(screen.getByText(/não vê nem o perfil nem a estante\.$/)).toBeTruthy();
    expect(screen.queryByText(/sugerido a quem lê/)).toBeNull();
    expect(screen.queryByText(/link público da estante é separado/)).toBeNull();
  });

  it("o quadro de quem vê só informa: borda fina (ADR 0078)", async () => {
    await montar();
    expect(cartaoDe(screen.getByText(/vê o perfil e a estante\.$/))?.props.discreto).toBe(true);
  });

  it("os dois públicos: a tela diz que você pode ser sugerido a estranhos", async () => {
    mockLinha = { ...LINHA, visibilidade: "publico", estante_visivel: "publico" };
    await montar();
    expect(screen.getByText(/pode ser sugerido a quem lê as mesmas obras/)).toBeTruthy();
  });

  it("a estante só sua: o link público é outra porta, e a tela leva até ele", async () => {
    mockLinha = { ...LINHA, estante_visivel: "privado" };
    await montar();
    expect(screen.getByText(/link público da estante é separado disto/)).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "Ver o link público →" }));
    expect(mockPush).toHaveBeenCalledWith("/compartilhar");
    // e um amigo não vê mais a estante
    expect(screen.getAllByText(/vê o perfil; a estante, não\.$/)).toHaveLength(2);
  });
});

describe("mudar", () => {
  it("o perfil: só a coluna tocada, e a tela mostra a resposta", async () => {
    await montar();
    await act(async () => {
      fireEvent.press(chip("Quem vê seu perfil: Só eu"));
    });
    expect(mockGravar).toHaveBeenCalledWith("ana", { visibilidade: "privado" }, COLUNAS);
    await waitFor(() => expect(screen.getByText("Seu perfil agora: Só eu.")).toBeTruthy());
    expect(marcado("Quem vê seu perfil: Só eu")).toBe(true);
    // quem só segue deixa de ver o perfil
    expect(screen.getAllByText(/não vê nem o perfil nem a estante\.$/)).toHaveLength(2);
  });

  it("a estante", async () => {
    await montar();
    await act(async () => {
      fireEvent.press(chip("Quem vê sua estante: Qualquer pessoa"));
    });
    expect(mockGravar).toHaveBeenCalledWith("ana", { estante_visivel: "publico" }, COLUNAS);
    await waitFor(() =>
      expect(screen.getByText("Sua estante agora: Qualquer pessoa.")).toBeTruthy()
    );
  });

  it("o nível", async () => {
    await montar();
    await act(async () => {
      fireEvent(screen.getByRole("switch"), "valueChange", false);
    });
    expect(mockGravar).toHaveBeenCalledWith("ana", { mostrar_nivel: false }, COLUNAS);
    await waitFor(() => expect(screen.getByText("O nível saiu do seu perfil.")).toBeTruthy());
    expect(screen.getByRole("switch").props.value).toBe(false);
    await act(async () => {
      fireEvent(screen.getByRole("switch"), "valueChange", true);
    });
    await waitFor(() => expect(screen.getByText("O nível aparece no seu perfil.")).toBeTruthy());
  });

  it("tocar o que já está marcado não grava", async () => {
    await montar();
    fireEvent.press(chip("Quem vê seu perfil: Amigos"));
    expect(mockGravar).not.toHaveBeenCalled();
  });

  it("um toque por vez: o segundo, durante a gravação, não vale", async () => {
    let soltar: (v: unknown) => void = () => {};
    mockGravar.mockImplementationOnce(
      () =>
        new Promise((r) => {
          soltar = r;
        })
    );
    await montar();
    fireEvent.press(chip("Quem vê seu perfil: Só eu"));
    fireEvent.press(chip("Quem vê sua estante: Só eu"));
    // nem o interruptor do nível, que fica desligado enquanto grava
    fireEvent(screen.getByRole("switch"), "valueChange", false);
    expect(mockGravar).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText("Salvando")).toBeTruthy();
    await act(async () => {
      soltar({ data: { ...LINHA, visibilidade: "privado" }, error: null });
    });
    await waitFor(() => expect(screen.getByText("Seu perfil agora: Só eu.")).toBeTruthy());
  });

  it("o banco que recusa: nada mudou, e a tela continua no que vale", async () => {
    mockGravar.mockResolvedValueOnce({
      data: null,
      error: { code: "23514", message: "check", details: "Failing row" },
    });
    await montar();
    await act(async () => {
      fireEvent.press(chip("Quem vê seu perfil: Só eu"));
    });
    await waitFor(() =>
      expect(screen.getByText("O servidor recusou a mudança. Nada mudou.")).toBeTruthy()
    );
    expect(marcado("Quem vê seu perfil: Amigos")).toBe(true);
    expect(mockAviso).toHaveBeenCalledWith("não deu para salvar a privacidade", expect.anything());
  });

  it("a rede que cai na hora de gravar", async () => {
    mockGravar.mockRejectedValueOnce(new TypeError("Network request failed"));
    await montar();
    await act(async () => {
      fireEvent.press(chip("Quem vê sua estante: Só eu"));
    });
    await waitFor(() =>
      expect(
        screen.getByText(
          "Não foi possível salvar a mudança. Nada mudou: confira a internet e tente de novo."
        )
      ).toBeTruthy()
    );
    expect(marcado("Quem vê sua estante: Amigos")).toBe(true);
  });
});

describe("sem o que mostrar", () => {
  it("sem servidor, a tela diz que não sabe — e tenta de novo quando pedem", async () => {
    mockSemRede = true;
    await montar();
    expect(screen.getByText(/sem conexão, ele não sabe o que está valendo/)).toBeTruthy();
    expect(screen.queryByRole("switch")).toBeNull();
    mockSemRede = false;
    fireEvent.press(screen.getByRole("button", { name: "Tentar de novo" }));
    await waitFor(() => expect(screen.getByRole("switch")).toBeTruthy());
    expect(mockLer).toHaveBeenCalledTimes(2);
  });

  it("a conta sem linha: diz o que vale, e não oferece o que criaria um perfil público", async () => {
    mockLinha = null;
    await montar();
    expect(screen.getByText(/O seu perfil ainda não existe no servidor/)).toBeTruthy();
    expect(screen.getByText(/vale como "Amigos"/)).toBeTruthy();
    expect(screen.queryByRole("switch")).toBeNull();
    expect(screen.queryByRole("button", { name: /Quem vê seu perfil/ })).toBeNull();
  });
});

// ---------- as anotações no perfil, em lote (Passo 12e, ADR 0041) ----------
describe("as anotações em lote", () => {
  const TRES = [
    { nota: "a", notaPublica: true },
    { nota: "b", notaPublica: false },
    { nota: "c", notaPublica: false },
    { nota: null, notaPublica: false },
  ];
  // A pergunta é a `Confirmacao` do app: o título é o cabeçalho que a
  // tela ganha quando ela abre.
  const perguntaAberta = () =>
    screen.queryAllByRole("header").find((h) => /^Mostrar/.test(String(h.props.children))) ?? null;

  it("diz quantas há e quantas estão no perfil", async () => {
    mockObras = TRES;
    await montar();
    await waitFor(() => expect(screen.getByText("3 anotações; 1 no perfil agora.")).toBeTruthy());
  });

  it("esconder não pergunta: vai direto, e diz quantas saíram", async () => {
    mockObras = TRES;
    mockLote.mockResolvedValueOnce(1);
    await montar();
    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: "Esconder todas" }));
    });
    expect(perguntaAberta()).toBeNull();
    expect(mockLote).toHaveBeenCalledWith("ana", false);
    await waitFor(() => expect(screen.getByText("1 anotação saiu do seu perfil.")).toBeTruthy());
  });

  it("mostrar pergunta com o NÚMERO, e só publica no sim", async () => {
    mockObras = TRES;
    mockLote.mockResolvedValueOnce(2);
    await montar();
    await waitFor(() => expect(screen.getByText(/^3 anotações/)).toBeTruthy());
    const abrirPergunta = () =>
      fireEvent.press(screen.getByRole("button", { name: "Mostrar todas no perfil" }));
    abrirPergunta();
    expect(screen.getByRole("header", { name: "Mostrar 2 anotações no perfil?" })).toBeTruthy();
    expect(screen.getByText(/^Quem abrir seu perfil no app passa a ler esses textos/)).toBeTruthy();
    expect(mockLote).not.toHaveBeenCalled();
    // "Cancelar" não faz nada
    fireEvent.press(screen.getByRole("button", { name: "Cancelar" }));
    expect(perguntaAberta()).toBeNull();
    expect(mockLote).not.toHaveBeenCalled();
    abrirPergunta();
    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: "Mostrar" }));
    });
    expect(mockLote).toHaveBeenCalledWith("ana", true);
    await waitFor(() =>
      expect(screen.getByText("2 anotações aparecem no seu perfil.")).toBeTruthy()
    );
  });

  it("uma só: a pergunta no singular", async () => {
    mockObras = [{ nota: "a", notaPublica: false }];
    await montar();
    await waitFor(() => expect(screen.getByText("1 anotação; 0 no perfil agora.")).toBeTruthy());
    fireEvent.press(screen.getByRole("button", { name: "Mostrar todas no perfil" }));
    expect(screen.getByRole("header", { name: "Mostrar 1 anotação no perfil?" })).toBeTruthy();
  });

  it("nada a publicar: a pergunta vira aviso, sem botão de publicar", async () => {
    mockObras = [{ nota: "a", notaPublica: true }];
    await montar();
    await waitFor(() => expect(screen.getByText(/^1 anotação; 1 no perfil/)).toBeTruthy());
    fireEvent.press(screen.getByRole("button", { name: "Mostrar todas no perfil" }));
    expect(screen.getByText("Todas as suas anotações já aparecem no perfil.")).toBeTruthy();
    // um botão só, o de fechar
    expect(screen.queryByRole("button", { name: "Mostrar" })).toBeNull();
    fireEvent.press(screen.getByRole("button", { name: "Fechar" }));
    expect(perguntaAberta()).toBeNull();
    expect(mockLote).not.toHaveBeenCalled();
  });

  it("sem nenhuma anotação, a tela e o aviso dizem isso", async () => {
    await montar();
    await waitFor(() =>
      expect(screen.getAllByText("Você ainda não escreveu nenhuma anotação.")).toHaveLength(1)
    );
    fireEvent.press(screen.getByRole("button", { name: "Mostrar todas no perfil" }));
    // a mesma frase, agora também no aviso
    expect(screen.getAllByText("Você ainda não escreveu nenhuma anotação.")).toHaveLength(2);
  });

  it("a falha diz que nada mudou, e o botão volta", async () => {
    mockObras = TRES;
    mockLote.mockRejectedValueOnce(new TypeError("Network request failed"));
    await montar();
    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: "Esconder todas" }));
    });
    await waitFor(() =>
      expect(screen.getByText(/^Não deu para mudar as anotações agora\. Nada mudou/)).toBeTruthy()
    );
    expect(mockAviso).toHaveBeenCalledWith(
      "não deu para mudar as anotações em lote",
      expect.any(TypeError)
    );
    expect(screen.getByRole("button", { name: "Esconder todas" }).props.accessibilityState).toEqual(
      { disabled: false }
    );
  });

  it("um lote por vez", async () => {
    let soltar: (v: number) => void = () => {};
    mockLote.mockImplementationOnce(
      () =>
        new Promise<number>((r) => {
          soltar = r;
        })
    );
    mockObras = TRES;
    await montar();
    fireEvent.press(screen.getByRole("button", { name: "Esconder todas" }));
    fireEvent.press(screen.getByRole("button", { name: "Esconder todas" }));
    expect(mockLote).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText("Mudando as anotações")).toBeTruthy();
    await act(async () => soltar(1));
    await waitFor(() => sumiu(screen.queryByLabelText("Mudando as anotações")));
  });

  it("a pergunta que ficou aberta não dispara um segundo lote no meio do primeiro", async () => {
    let soltar: (v: number) => void = () => {};
    mockLote.mockImplementationOnce(
      () =>
        new Promise<number>((r) => {
          soltar = r;
        })
    );
    mockObras = TRES;
    await montar();
    await waitFor(() => expect(screen.getByText(/^3 anotações/)).toBeTruthy());
    fireEvent.press(screen.getByRole("button", { name: "Mostrar todas no perfil" }));
    fireEvent.press(screen.getByRole("button", { name: "Esconder todas" }));
    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: "Mostrar" }));
    });
    expect(mockLote).toHaveBeenCalledTimes(1);
    expect(mockLote).toHaveBeenCalledWith("ana", false);
    await act(async () => soltar(1));
  });

  it("terminado um lote, o próximo vale — também depois de uma falha", async () => {
    mockObras = TRES;
    mockLote
      .mockRejectedValueOnce(new TypeError("Network request failed"))
      .mockResolvedValueOnce(1);
    await montar();
    for (let i = 0; i < 2; i++) {
      await act(async () => {
        fireEvent.press(screen.getByRole("button", { name: "Esconder todas" }));
      });
    }
    expect(mockLote).toHaveBeenCalledTimes(2);
    await waitFor(() => expect(screen.getByText("1 anotação saiu do seu perfil.")).toBeTruthy());
  });

  it("depois do lote, as contas são refeitas", async () => {
    mockObras = TRES;
    mockLote.mockImplementationOnce(async () => {
      mockObras = TRES.map((o) => ({ ...o, notaPublica: false }));
      return 1;
    });
    await montar();
    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: "Esconder todas" }));
    });
    await waitFor(() => expect(screen.getByText("3 anotações; 0 no perfil agora.")).toBeTruthy());
  });

  it("a conta sem linha em perfis também tem a seção — a anotação não depende dela", async () => {
    mockLinha = null;
    mockObras = TRES;
    await montar();
    await waitFor(() => expect(screen.getByText("3 anotações; 1 no perfil agora.")).toBeTruthy());
    expect(screen.getByRole("button", { name: "Esconder todas" })).toBeTruthy();
  });

  it("sem servidor, a seção não aparece: a tela não sabe o que está valendo", async () => {
    mockSemRede = true;
    await montar();
    expect(screen.queryByRole("button", { name: "Esconder todas" })).toBeNull();
  });
});
