import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { StyleSheet, type ViewStyle } from "react-native";

import { Esqueleto } from "@/componentes/Esqueleto";
import { ProvedorDeTema } from "@/design/tema";
import { borda, cores } from "@/design/tokens";
import { TAG_ARQUIVO } from "@/nucleo/filtros";
import { avisarEstante } from "@/recursos/estante/avisos";
import type { Leitura } from "@/nucleo/streak";
import type { Obra } from "@/recursos/estante/repositorio";
import { sumiu } from "@/testes/esperar";

// ---------- a tela de Perfil (Passo 12c, ADR 0039) ----------
// O foco da tela vira um efeito comum: abrir é focar.
const mockPush = jest.fn();
const mockReplace = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ back: jest.fn(), push: mockPush, replace: mockReplace }),
  router: { push: (...a: unknown[]) => mockPush(...a) },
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
jest.mock("@/dados/local", () => ({
  local: {
    ler: async (k: string) => mockMarcas.get(k) ?? null,
    gravar: async (k: string, v: string) => void mockMarcas.set(k, v),
    apagar: async (k: string) => void mockMarcas.delete(k),
  },
}));

let mockObras: Obra[] = [];
let mockLeituras: Leitura[] = [];
let mockFalhaDoAparelho = false;
jest.mock("@/recursos/estante/contexto", () => ({
  obterRepositorio: async () => {
    if (mockFalhaDoAparelho) throw new Error("disco");
    return {
      todas: async () => mockObras,
      leituras: { desde: async () => mockLeituras },
    };
  },
}));

// As contagens das conquistas: um servidor de mentira que responde (ou não).
let mockAmigos: number | null = 1;
jest.mock("@/recursos/conquistas/contexto", () => ({
  fonteDasContagens: () => {
    const responder = async (n: number) => {
      if (mockAmigos === null) throw new Error("Network request failed");
      return { count: n, error: null };
    };
    return {
      amigos: () => responder(mockAmigos ?? 0),
      grupos: () => responder(0),
      importadas: () => responder(0),
      alvo: async () => {
        if (mockAmigos === null) throw new Error("Network request failed");
        return null;
      },
    };
  },
}));

// O perfil: a linha, a gravação e os totais do nível.
type Linha = Record<string, unknown> | null;
let mockLinha: Linha = null;
let mockSemRede = false;
let mockTotais: unknown = null;
let mockNome: unknown = "Ana Clara";
let mockDatas: { criadaEm: string | null; ultimoAcesso: string | null } = {
  criadaEm: null,
  ultimoAcesso: null,
};
let mockRecentes: { id: string; obraId: string; delta: number; createdAt: string }[] = [];
const mockGravar = jest.fn();
jest.mock("@/recursos/perfil/contexto", () => ({
  fonteDoPerfil: () => ({
    ler: async () => {
      if (mockSemRede) throw new TypeError("Network request failed");
      return { data: mockLinha, error: null };
    },
    gravar: (u: string, campos: object, colunas: string) => mockGravar(u, campos, colunas),
    totais: async () => {
      if (mockSemRede) throw new TypeError("Network request failed");
      return { data: mockTotais, error: null };
    },
  }),
  fusoDoAparelho: () => "America/Sao_Paulo",
  nomeDaSessao: async () => mockNome,
  datasDaSessao: async () => mockDatas,
  leiturasDoPerfil: async () => mockRecentes,
}));

const mockAviso = jest.fn();
const mockErro = jest.fn();
jest.mock("@/seguranca/logger", () => ({
  registrar: {
    erro: (...a: unknown[]) => mockErro(...a),
    aviso: (...a: unknown[]) => mockAviso(...a),
    info: jest.fn(),
  },
}));

const Perfil = (jest.requireActual("../../app/perfil") as { default: () => React.ReactElement })
  .default;

const obra = (i: number): Obra => ({
  id: `o${i}`,
  name: `Obra ${i}`,
  chapter: 12,
  lastChapter: null,
  status: "em_pausa",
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
});

// Dez obras com 120 capítulos e um amigo: Primeira página, Colecionador,
// Centenário e Sociável. As outras 39 estão trancadas.
const DEZ = Array.from({ length: 10 }, (_, i) => obra(i));

const LINHA = {
  user_id: "ana",
  display_name: "Ana",
  username: "ana_le",
  titulo: "Colecionador",
  insignias: ["colecionador", "lendario", "sociavel"],
  mostrar_nivel: true,
};

// 1200 + 2·40 + 3000/20 + 600/12 = 1480 XP: nível 16 (de 1452 a 1600).
const TOTAIS = [
  { total_capitulos: 1200, total_episodios: 40, total_paginas: 3000, total_minutos: 600 },
];

// A grade das insígnias abertas fica atrás de um toque quando já há
// escolhidas (Passo 16n, ADR 0068); os casos que mexem nela a abrem aqui.
async function montar({ grade = true } = {}) {
  render(
    <ProvedorDeTema>
      <Perfil />
    </ProvedorDeTema>
  );
  await waitFor(() => sumiu(screen.queryByLabelText("Carregando")));
  const abrir = screen.queryByRole("button", { name: /^Escolher insígnias/ });
  if (grade && abrir) fireEvent.press(abrir);
}

// ---------- o primeiro desenho é o mais caro ----------
// Com o cache do jest frio (o do CI), o primeiro render paga a
// transformação dos módulos do React Native que a tela puxa: 5,2 s no primeiro teste desta tela
// medidos em 02/10, contra os 5 s de prazo de um teste. O aquecimento fica
// fora dos testes, com prazo próprio: eles medem a tela, e não o babel.
beforeAll(async () => {
  const { unmount } = render(
    <ProvedorDeTema>
      <Perfil />
    </ProvedorDeTema>
  );
  await waitFor(() => sumiu(screen.queryByLabelText("Carregando")));
  unmount();
}, 30_000);

beforeEach(() => {
  jest.clearAllMocks();
  mockMarcas.clear();
  mockObras = DEZ;
  mockLeituras = [];
  mockFalhaDoAparelho = false;
  mockAmigos = 1;
  mockLinha = { ...LINHA };
  mockSemRede = false;
  mockTotais = TOTAIS;
  mockNome = "Ana Clara";
  mockDatas = { criadaEm: null, ultimoAcesso: null };
  mockRecentes = [];
  mockGravar.mockImplementation(async (_u: string, campos: object) => {
    mockLinha = { ...(mockLinha ?? {}), ...campos };
    return { data: mockLinha, error: null };
  });
});

const botaoDoTitulo = () => screen.getByRole("button", { name: /^Título da conta: / });

describe("como os outros veem", () => {
  it("o nome do login, o apelido, o título guardado e as insígnias que ainda valem", async () => {
    await montar();
    expect(screen.getByRole("header", { name: "Ana Clara" })).toBeTruthy();
    // A inicial no quadrado é enfeite: o nome vem ao lado (Passo 16c).
    expect(screen.getByText("A", { includeHiddenElements: true })).toBeTruthy();
    expect(screen.queryByText("A")).toBeNull();
    expect(screen.getByText("@ana_le")).toBeTruthy();
    expect(screen.getByLabelText("Título: Colecionador")).toBeTruthy();
    // "Lendário" pede 1000 capítulos: guardada, mas não aparece
    expect(screen.getByLabelText("Insígnia: Colecionador")).toBeTruthy();
    expect(screen.getByLabelText("Insígnia: Sociável")).toBeTruthy();
    expect(screen.queryByLabelText("Insígnia: Lendário")).toBeNull();
  });

  it("sem nome no login, o apelido; sem título escolhido, nenhum selo", async () => {
    mockNome = undefined;
    mockLinha = { ...LINHA, titulo: null, insignias: null };
    await montar();
    await waitFor(() => expect(screen.getByRole("header", { name: "ana_le" })).toBeTruthy());
    expect(screen.queryByLabelText(/^Título: /)).toBeNull();
    expect(screen.queryByLabelText(/^Insígnia: /)).toBeNull();
  });

  it("o título guardado aparece mesmo quando a conquista dele trancou — é o que os outros veem", async () => {
    mockLinha = { ...LINHA, titulo: "Lendário" };
    await montar();
    expect(screen.getByLabelText("Título: Lendário")).toBeTruthy();
    // e a escolha, que é recalculada, volta ao padrão
    expect(botaoDoTitulo().props.accessibilityLabel).toBe("Título da conta: Leitor. Trocar");
  });
});

// ---------- o status e o Personalizar (Passo 16o, ADR 0069) ----------
describe("o status e o Personalizar", () => {
  it("o status que vale aparece ao lado do nome; o vencido, não", async () => {
    mockLinha = {
      ...LINHA,
      status_emoji: "📖",
      status_texto: "lendo Berserk",
      status_expira_em: null,
    };
    await montar();
    expect(screen.getByLabelText("Status: 📖 lendo Berserk")).toBeTruthy();
    screen.unmount();
    mockLinha = {
      ...LINHA,
      status_emoji: "📖",
      status_texto: "lendo Berserk",
      status_expira_em: "2020-01-01T00:00:00Z",
    };
    await montar();
    expect(screen.queryByLabelText(/^Status: /)).toBeNull();
  });

  it("o status fica numa caixinha com a faixa vermelha à esquerda", async () => {
    mockLinha = {
      ...LINHA,
      status_emoji: "📖",
      status_texto: "lendo Berserk",
      status_expira_em: null,
    };
    await montar();
    expect(StyleSheet.flatten(screen.getByTestId("status-do-perfil").props.style)).toMatchObject({
      borderLeftWidth: borda.enfase,
      borderLeftColor: cores.claro.red,
      backgroundColor: cores.claro.surface2,
    });
  });

  it("enquanto carrega, o esqueleto do Perfil, com o nome Carregando", async () => {
    render(
      <ProvedorDeTema>
        <Perfil />
      </ProvedorDeTema>
    );
    expect(screen.getByLabelText("Carregando").findAllByType(Esqueleto).length).toBeGreaterThan(3);
    await waitFor(() => sumiu(screen.queryByLabelText("Carregando")));
  });

  it("o botão Personalizar leva à tela da moldura, das cores e do status", async () => {
    await montar();
    fireEvent.press(screen.getByRole("button", { name: "Personalizar" }));
    expect(mockPush).toHaveBeenCalledWith("/personalizar");
  });

  it("sem linha no servidor, não há o que personalizar", async () => {
    mockLinha = null;
    await montar();
    expect(screen.queryByRole("button", { name: "Personalizar" })).toBeNull();
  });
});

describe("o nível", () => {
  it("dos totais do servidor: o número, quanto falta e a barra", async () => {
    await montar();
    await waitFor(() => expect(screen.getByText("faltam 120 XP")).toBeTruthy());
    const barra = screen.getByRole("progressbar");
    expect(barra.props.accessibilityValue).toEqual({
      min: 0,
      max: 100,
      now: 19,
      text: "Nível 16, 28 de 148 XP",
    });
    expect(screen.getByTestId("barra-do-nivel").props.style).toEqual(
      expect.objectContaining({ width: "19%" })
    );
    expect(StyleSheet.flatten(barra.props.style as ViewStyle).borderWidth).toBeUndefined();
    expect(screen.queryByText(/última conexão/)).toBeNull();
  });

  it("escondido pela pessoa, não aparece", async () => {
    mockLinha = { ...LINHA, mostrar_nivel: false };
    await montar();
    expect(screen.getByText(/^Você escondeu o nível do seu perfil/)).toBeTruthy();
    expect(screen.queryByRole("progressbar")).toBeNull();
  });

  it("antes do primeiro XP, uma frase em vez da barra vazia", async () => {
    mockTotais = [{ total_capitulos: 0, total_episodios: 0, total_paginas: 0, total_minutos: 0 }];
    await montar();
    await waitFor(() =>
      expect(screen.getByText(/^O nível começa no primeiro capítulo/)).toBeTruthy()
    );
    expect(screen.queryByRole("progressbar")).toBeNull();
  });

  it("nível 1 com algum XP já tem barra", async () => {
    mockTotais = [{ total_capitulos: 10, total_episodios: 0, total_paginas: 0, total_minutos: 0 }];
    await montar();
    await waitFor(() => expect(screen.getByText("faltam 15 XP")).toBeTruthy());
    expect(screen.getByRole("progressbar").props.accessibilityValue.text).toBe(
      "Nível 1, 10 de 25 XP"
    );
  });

  it("a função antiga do servidor não inventa nível", async () => {
    mockTotais = [{ total_capitulos: 10, total_episodios: 1 }];
    await montar();
    await waitFor(() =>
      expect(screen.getByText("O servidor ainda não sabe somar o nível.")).toBeTruthy()
    );
  });

  it("no teto, nível máximo", async () => {
    mockTotais = [{ total_capitulos: 1e9, total_episodios: 0, total_paginas: 0, total_minutos: 0 }];
    await montar();
    await waitFor(() => expect(screen.getByText("nível máximo")).toBeTruthy());
  });
});

describe("sem servidor", () => {
  it("nada guardado: o perfil e o nível dizem que vêm do servidor, e nada se troca", async () => {
    mockSemRede = true;
    await montar();
    expect(screen.getByText(/^O perfil vem do servidor/)).toBeTruthy();
    await waitFor(() => expect(screen.getByText(/^O nível vem do servidor/)).toBeTruthy());
    expect(botaoDoTitulo().props.accessibilityState).toEqual({ disabled: true });
    // o nome continua: ele vem do login
    expect(screen.getByRole("header", { name: "Ana Clara" })).toBeTruthy();
  });

  it("o que ficou da última vez, com a data, e a troca travada", async () => {
    mockMarcas.set(
      "perfil:linha:ana",
      JSON.stringify({
        displayName: "Ana",
        username: "ana_le",
        titulo: "Centenário",
        insignias: ["centenario"],
        mostrarNivel: true,
        em: "2026-09-20T12:00:00Z",
      })
    );
    mockMarcas.set(
      "perfil:totais:ana",
      JSON.stringify({
        capitulos: 30,
        episodios: 0,
        paginas: 0,
        minutos: 0,
        em: "2026-09-21T12:00:00Z",
      })
    );
    mockSemRede = true;
    await montar();
    expect(screen.getByLabelText("Título: Centenário")).toBeTruthy();
    expect(screen.getByText(/^Perfil como na última conexão, em 20\/09\./)).toBeTruthy();
    await waitFor(() => expect(screen.getByText("Como na última conexão, em 21/09.")).toBeTruthy());
    expect(botaoDoTitulo().props.accessibilityState).toEqual({ disabled: true });
    fireEvent.press(screen.getByRole("button", { name: "Tirar Centenário" }));
    fireEvent.press(screen.getByRole("button", { name: /^Colecionador/ }));
    expect(mockGravar).not.toHaveBeenCalled();
  });

  it("sem as contagens do servidor, a troca espera — senão Sociável sumiria da lista", async () => {
    mockAmigos = null;
    await montar();
    expect(screen.getByText(/conferir com o servidor as conquistas de amigos/)).toBeTruthy();
    expect(botaoDoTitulo().props.accessibilityState).toEqual({ disabled: true });
    fireEvent.press(screen.getByRole("button", { name: "Tirar Colecionador" }));
    expect(mockGravar).not.toHaveBeenCalled();
  });
});

describe("a conta sem linha em perfis", () => {
  it("diz que o perfil ainda não existe, e não cria a linha", async () => {
    mockLinha = null;
    await montar();
    expect(screen.getByText(/^O seu perfil ainda não existe no servidor/)).toBeTruthy();
    expect(botaoDoTitulo().props.accessibilityState).toEqual({ disabled: true });
    fireEvent.press(screen.getByRole("button", { name: /^Colecionador/ }));
    expect(mockGravar).not.toHaveBeenCalled();
    expect(screen.getByRole("header", { name: "Ana Clara" })).toBeTruthy();
  });
});

describe("o título", () => {
  it("a folha lista o padrão e as quatro abertas, e diz quantas faltam", async () => {
    await montar();
    expect(screen.getByText("Faltam 39 conquistas para liberar outros títulos.")).toBeTruthy();
    fireEvent.press(botaoDoTitulo());
    const radios = screen.getAllByRole("radio");
    expect(radios.map((r) => within(r).getByText(/./).props.children)).toEqual([
      "Leitor",
      "Primeira página",
      "Colecionador",
      "Centenário",
      "Sociável",
    ]);
    expect(screen.getByRole("radio", { name: "Colecionador" }).props.accessibilityState).toEqual({
      checked: true,
    });
  });

  it("escolher grava só o título, e a tela mostra o que o servidor devolveu", async () => {
    await montar();
    fireEvent.press(botaoDoTitulo());
    await act(async () => {
      fireEvent.press(screen.getByRole("radio", { name: "Centenário" }));
    });
    expect(mockGravar).toHaveBeenCalledWith(
      "ana",
      { titulo: "Centenário" },
      "user_id,display_name,username,titulo,insignias,mostrar_nivel,avatar_url,moldura,moldura_cor,cor_destaque,status_emoji,status_texto,status_expira_em"
    );
    await waitFor(() =>
      expect(screen.getByText('Título alterado para "Centenário".')).toBeTruthy()
    );
    expect(screen.getByLabelText("Título: Centenário")).toBeTruthy();
    expect(screen.queryAllByRole("radio")).toHaveLength(0);
  });

  it("Leitor grava nulo, e o selo sai", async () => {
    await montar();
    fireEvent.press(botaoDoTitulo());
    await act(async () => {
      fireEvent.press(screen.getByRole("radio", { name: "Leitor" }));
    });
    expect(mockGravar).toHaveBeenCalledWith("ana", { titulo: null }, expect.any(String));
    await waitFor(() => expect(screen.getByText("Título de volta ao padrão.")).toBeTruthy());
    expect(screen.queryByLabelText(/^Título: /)).toBeNull();
  });

  it("escolher o que já está só fecha a folha", async () => {
    await montar();
    fireEvent.press(botaoDoTitulo());
    fireEvent.press(screen.getByRole("radio", { name: "Colecionador" }));
    expect(mockGravar).not.toHaveBeenCalled();
    expect(screen.queryAllByRole("radio")).toHaveLength(0);
  });

  it("fechar a folha sem escolher não grava", async () => {
    await montar();
    fireEvent.press(botaoDoTitulo());
    // o fundo fica fora da árvore acessível (a folha é modal): o "voltar"
    // e o toque fora a fecham
    fireEvent.press(
      screen.getByLabelText("Fechar a escolha do título", { includeHiddenElements: true })
    );
    expect(screen.queryAllByRole("radio")).toHaveLength(0);
    expect(mockGravar).not.toHaveBeenCalled();
  });

  it("o banco que recusa: a frase diz que nada mudou, e o selo fica", async () => {
    mockGravar.mockResolvedValueOnce({
      data: null,
      error: { code: "23514", message: "violates check constraint", details: "Failing row" },
    });
    await montar();
    fireEvent.press(botaoDoTitulo());
    await act(async () => {
      fireEvent.press(screen.getByRole("radio", { name: "Centenário" }));
    });
    await waitFor(() =>
      expect(screen.getByText("O servidor recusou o título. Nada mudou.")).toBeTruthy()
    );
    expect(screen.getByLabelText("Título: Colecionador")).toBeTruthy();
    expect(mockAviso).toHaveBeenCalledWith("não deu para salvar o título", expect.anything());
  });

  it("a linha que sumiu entre abrir e gravar: dito, e nada criado", async () => {
    mockGravar.mockResolvedValueOnce({ data: null, error: null });
    await montar();
    fireEvent.press(botaoDoTitulo());
    await act(async () => {
      fireEvent.press(screen.getByRole("radio", { name: "Centenário" }));
    });
    await waitFor(() =>
      expect(screen.getByText(/^O seu perfil ainda não existe no servidor: ele nasce/)).toBeTruthy()
    );
  });

  it("a rede que cai na hora de gravar", async () => {
    mockGravar.mockRejectedValueOnce(new TypeError("Network request failed"));
    await montar();
    fireEvent.press(botaoDoTitulo());
    await act(async () => {
      fireEvent.press(screen.getByRole("radio", { name: "Sociável" }));
    });
    await waitFor(() =>
      expect(
        screen.getByText(
          "Não foi possível salvar o título. Nada mudou: confira a internet e tente de novo."
        )
      ).toBeTruthy()
    );
  });
});

describe("as insígnias", () => {
  it("resumidas: com escolhidas, a grade fica atrás de um toque, e fecha de novo", async () => {
    await montar({ grade: false });
    expect(screen.queryByRole("button", { name: /, escolhida$/ })).toBeNull();
    fireEvent.press(screen.getByRole("button", { name: /^Escolher insígnias \(\d+ liberadas\)$/ }));
    expect(screen.getAllByRole("button", { name: /, escolhida$/ }).length).toBeGreaterThan(0);
    fireEvent.press(screen.getByRole("button", { name: "Esconder a lista" }));
    expect(screen.queryByRole("button", { name: /, escolhida$/ })).toBeNull();
  });

  it("as escolhidas em ordem, e as abertas para pôr ou tirar", async () => {
    await montar();
    expect(screen.getByText("1. Colecionador")).toBeTruthy();
    expect(screen.getByText("2. Sociável")).toBeTruthy();
    expect(screen.queryByText(/Lendário/)).toBeNull();
    expect(screen.getByRole("button", { name: "Colecionador, escolhida" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Primeira página" })).toBeTruthy();
    // a primeira não sobe; a última não desce
    expect(
      screen.getByRole("button", { name: "Subir Colecionador" }).props.accessibilityState
    ).toEqual({ disabled: true });
    expect(
      screen.getByRole("button", { name: "Descer Sociável" }).props.accessibilityState
    ).toEqual({ disabled: true });
    expect(
      screen.getByRole("button", { name: "Descer Colecionador" }).props.accessibilityState
    ).toEqual({ disabled: false });
  });

  it("pôr grava a lista nova, sem a que não vale mais", async () => {
    await montar();
    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: "Centenário" }));
    });
    expect(mockGravar).toHaveBeenCalledWith(
      "ana",
      { insignias: ["colecionador", "sociavel", "centenario"] },
      expect.any(String)
    );
    await waitFor(() => expect(screen.getByText("Insígnias salvas.")).toBeTruthy());
    expect(screen.getByText("3. Centenário")).toBeTruthy();
  });

  it("subir, descer e tirar", async () => {
    await montar();
    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: "Subir Sociável" }));
    });
    expect(mockGravar).toHaveBeenLastCalledWith(
      "ana",
      { insignias: ["sociavel", "colecionador"] },
      expect.any(String)
    );
    await waitFor(() => expect(screen.getByText("1. Sociável")).toBeTruthy());
    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: "Descer Sociável" }));
    });
    expect(mockGravar).toHaveBeenLastCalledWith(
      "ana",
      { insignias: ["colecionador", "sociavel"] },
      expect.any(String)
    );
    await waitFor(() => expect(screen.getByText("1. Colecionador")).toBeTruthy());
    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: "Tirar Colecionador" }));
    });
    expect(mockGravar).toHaveBeenLastCalledWith(
      "ana",
      { insignias: ["sociavel"] },
      expect.any(String)
    );
  });

  it("a quarta não entra: a frase diz por quê, e nada é gravado", async () => {
    mockLinha = { ...LINHA, insignias: ["colecionador", "sociavel", "centenario"] };
    await montar();
    fireEvent.press(screen.getByRole("button", { name: "Primeira página" }));
    expect(screen.getByText("Você já escolheu 3 insígnias. Tire uma para pôr outra.")).toBeTruthy();
    expect(mockGravar).not.toHaveBeenCalled();
  });

  it("a Precavido escolhida na web fica — o app não sabe julgar o backup", async () => {
    mockLinha = { ...LINHA, titulo: "Precavido", insignias: ["precavido", "colecionador"] };
    await montar();
    expect(screen.getByLabelText("Insígnia: Precavido")).toBeTruthy();
    expect(botaoDoTitulo().props.accessibilityLabel).toBe("Título da conta: Precavido. Trocar");
    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: "Sociável" }));
    });
    expect(mockGravar).toHaveBeenCalledWith(
      "ana",
      { insignias: ["precavido", "colecionador", "sociavel"] },
      expect.any(String)
    );
  });

  it("sem nenhuma aberta, a frase da web", async () => {
    mockObras = [];
    mockAmigos = 0;
    await montar();
    expect(screen.getByText(/^Você ainda não desbloqueou nenhuma conquista/)).toBeTruthy();
  });

  it("a falha diz que nada mudou, e a lista fica", async () => {
    mockGravar.mockResolvedValueOnce({ data: null, error: { code: "PGRST301", message: "jwt" } });
    await montar();
    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: "Tirar Sociável" }));
    });
    await waitFor(() =>
      expect(
        screen.getByText(
          "Não foi possível salvar as insígnias. Nada mudou: confira a internet e tente de novo."
        )
      ).toBeTruthy()
    );
    expect(screen.getByText("2. Sociável")).toBeTruthy();
  });
});

// ---------- o erro tenta de novo, e tem saída (Passo 16f, ADR 0061) ----------
// No terceiro APK, a leitura do aparelho falhou enquanto a sincronização
// gravava, e a tela ficou no erro até a pessoa sair e voltar.
describe("o aparelho que não lê", () => {
  afterEach(() => jest.useRealTimers());

  const montarComFalha = () =>
    render(
      <ProvedorDeTema>
        <Perfil />
      </ProvedorDeTema>
    );

  it("tenta de novo duas vezes antes de dizer o erro, e o erro tem o Tentar de novo", async () => {
    jest.useFakeTimers();
    mockFalhaDoAparelho = true;
    montarComFalha();
    await act(async () => {
      await jest.advanceTimersByTimeAsync(1000);
    });
    expect(screen.queryByRole("alert")).toBeNull();
    // Cada passo do relógio num `act` próprio: o React só roda os efeitos
    // no fim de cada um.
    for (const passo of [600, 4100]) {
      await act(async () => {
        await jest.advanceTimersByTimeAsync(passo);
      });
    }
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(mockErro).toHaveBeenCalledTimes(3);
    expect(mockErro).toHaveBeenCalledWith(
      "as conquistas não conseguiram ler o aparelho",
      expect.any(Error)
    );
    // O aparelho voltou: o botão lê de novo, e o perfil aparece.
    mockFalhaDoAparelho = false;
    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: "Tentar de novo" }));
      await jest.advanceTimersByTimeAsync(100);
    });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(await screen.findByRole("header", { name: "Ana Clara" })).toBeTruthy();
  });

  it("quando a sincronização avisa que a estante mudou, a tela relê", async () => {
    await montar();
    expect(screen.getByLabelText("Obras na estante: 10")).toBeTruthy();
    mockObras = [...DEZ, obra(10)];
    await act(async () => avisarEstante("ana"));
    expect(await screen.findByLabelText("Obras na estante: 11")).toBeTruthy();
    // O aviso de outra conta não é com esta tela.
    mockObras = DEZ;
    await act(async () => avisarEstante("outra"));
    expect(screen.getByLabelText("Obras na estante: 11")).toBeTruthy();
  });

  it("depois de uma leitura boa, a próxima falha ganha as duas tentativas de novo", async () => {
    jest.useFakeTimers();
    mockFalhaDoAparelho = true;
    montarComFalha();
    await act(async () => {
      await jest.advanceTimersByTimeAsync(100);
    });
    mockFalhaDoAparelho = false;
    await act(async () => {
      await jest.advanceTimersByTimeAsync(1600);
    });
    expect(screen.getByRole("header", { name: "Ana Clara" })).toBeTruthy();
    expect(mockErro).toHaveBeenCalledTimes(1);
    // Falha de novo: a primeira tentativa volta a ser a curta.
    mockFalhaDoAparelho = true;
    await act(async () => {
      avisarEstante("ana");
      await jest.advanceTimersByTimeAsync(100);
    });
    expect(mockErro).toHaveBeenCalledTimes(2);
    await act(async () => {
      await jest.advanceTimersByTimeAsync(1600);
    });
    expect(mockErro).toHaveBeenCalledTimes(3);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("se o aparelho volta durante as tentativas, a tela nem chega a mostrar o erro", async () => {
    jest.useFakeTimers();
    mockFalhaDoAparelho = true;
    montarComFalha();
    await act(async () => {
      await jest.advanceTimersByTimeAsync(500);
    });
    mockFalhaDoAparelho = false;
    await act(async () => {
      await jest.advanceTimersByTimeAsync(2000);
    });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("header", { name: "Ana Clara" })).toBeTruthy();
    expect(mockErro).toHaveBeenCalledTimes(1);
  });
});

// ---------- o Perfil do site (Passo 16e, ADR 0060) ----------
// A tela virou a pilha de cartões do Perfil da web. Aqui, o que ela junta:
// as abas, as caixinhas do topo, o "Lendo agora" e a divisão entre o que
// conta a estante inteira (o acervo) e o que mostra só o que está à vista.
describe("o Perfil do site", () => {
  const arquivada = (o: Obra): Obra => ({ ...o, tags: [TAG_ARQUIVO] });

  it("as abas: o Perfil está aberto, e as Configurações trocam de tela sem empilhar", async () => {
    await montar();
    const perfil = screen.getByRole("tab", { name: "Perfil" });
    expect(perfil.props.accessibilityState).toMatchObject({ selected: true });
    fireEvent.press(perfil);
    expect(mockReplace).not.toHaveBeenCalled();
    fireEvent.press(screen.getByRole("tab", { name: "Configurações" }));
    expect(mockReplace).toHaveBeenCalledWith("/conta");
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("as quatro caixinhas do topo e o Leitor desde; as arquivadas contam na estante", async () => {
    mockDatas = { criadaEm: "2025-03-03T15:00:00Z", ultimoAcesso: "2024-12-31T23:30:00Z" };
    mockObras = [...DEZ, arquivada(obra(10))];
    await montar();
    expect(screen.getByLabelText("Entrou: 3 mar 2025")).toBeTruthy();
    // 23h30 em UTC são 20h30 em São Paulo; de outro ano, o ano entra.
    expect(screen.getByLabelText("Última vez online: 31 dez 2024 · 20:30")).toBeTruthy();
    expect(await screen.findByLabelText("Amigos: 1")).toBeTruthy();
    expect(screen.getByLabelText("Obras na estante: 11")).toBeTruthy();
    expect(screen.getByLabelText("Leitor desde 3 mar 2025")).toBeTruthy();
  });

  it("sem as datas da sessão e sem o servidor: travessões, e nenhum Leitor desde", async () => {
    mockAmigos = null;
    await montar();
    expect(screen.getByLabelText("Entrou: —")).toBeTruthy();
    expect(screen.getByLabelText("Última vez online: —")).toBeTruthy();
    expect(screen.getByLabelText("Amigos: —")).toBeTruthy();
    expect(screen.queryByLabelText(/^Leitor desde/)).toBeNull();
  });

  it("Lendo agora: a obra do capítulo marcado mais recente, e tocar abre a obra", async () => {
    const frieren: Obra = {
      ...obra(1),
      name: "Frieren",
      tipo: "anime",
      status: "lendo",
      chapter: 3,
      lastChapter: 12,
    };
    // A outra foi mexida por último, mas a leitura mais recente é da Frieren.
    const berserk: Obra = { ...obra(2), name: "Berserk", status: "lendo", atualizadaEm: 99 };
    mockObras = [frieren, berserk];
    mockRecentes = [
      { id: "l1", obraId: "o2", delta: 1, createdAt: "2026-09-01T10:00:00Z" },
      { id: "l2", obraId: "o1", delta: 1, createdAt: "2026-10-01T10:00:00Z" },
    ];
    await montar();
    expect(await screen.findByRole("header", { name: "Vendo agora" })).toBeTruthy();
    const abrir = screen.getByRole("button", { name: "Abrir Frieren, Anime, Episódio 3 de 12" });
    expect(within(abrir).getByText("→")).toBeTruthy();
    fireEvent.press(abrir);
    expect(mockPush).toHaveBeenCalledWith("/obra/o1");
  });

  it("sem nada em leitura, o Lendo agora não aparece", async () => {
    await montar();
    expect(screen.queryByRole("header", { name: /agora$/ })).toBeNull();
  });

  it("o acervo conta a estante inteira; o diário e as favoritas, só o que está à vista", async () => {
    const vista: Obra = {
      ...obra(1),
      name: "Vista",
      status: "finalizado",
      favorite: true,
      criadaEm: "2026-08-01T12:00:00Z",
      finalizacoes: ["2026-09-10T12:00:00Z"],
    };
    const guardada = arquivada({
      ...obra(2),
      name: "Guardada",
      status: "finalizado",
      favorite: true,
      criadaEm: "2026-08-02T12:00:00Z",
      finalizacoes: ["2026-09-12T12:00:00Z"],
    });
    mockObras = [vista, guardada];
    await montar();
    expect(screen.getByRole("header", { name: "Acervo" })).toBeTruthy();
    expect(screen.getByText("2 obras")).toBeTruthy();
    expect(screen.getByLabelText("Total: 2")).toBeTruthy();
    expect(screen.getByRole("button", { name: /terminou Vista$/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Guardada$/ })).toBeNull();
    expect(screen.getByRole("button", { name: "Abrir Vista" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Abrir Guardada" })).toBeNull();
  });

  it("os números levam às Estatísticas", async () => {
    await montar();
    const botoes = screen.getAllByRole("button", { name: "Ver estatísticas detalhadas" });
    expect(botoes).toHaveLength(2);
    fireEvent.press(botoes[1] as (typeof botoes)[number]);
    expect(mockPush).toHaveBeenCalledWith("/estatisticas");
  });
});
