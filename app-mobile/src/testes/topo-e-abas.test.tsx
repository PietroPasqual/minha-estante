import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { fireEvent, render, screen, within } from "@testing-library/react-native";
import { ScrollView, StyleSheet, Text, type ViewStyle } from "react-native";

import { BarraDeAbas } from "@/componentes/BarraDeAbas";
import { IconeLivroAberto } from "@/componentes/Icones";
import { Tela } from "@/componentes/Tela";
import { ESCALA_MAXIMA_DO_SIMBOLO } from "@/design/acessibilidade";
import { ProvedorDeTema } from "@/design/tema";

// ---------- a margem de baixo e a barra de abas (Passo 16a, ADR 0056) ----------
// O que o primeiro APK mostrou no aparelho, e o roteador de mentira não
// mostra: o fim da rolagem atrás da barra do sistema, e a barra de abas
// com uma vaga vazia que quebrava "DESCOBRIR" em duas linhas.
const mockPush = jest.fn();
const mockBack = jest.fn();
const mockDismissTo = jest.fn();
let mockPodeVoltar = true;
jest.mock("expo-router", () => ({
  useRouter: () => ({
    push: mockPush,
    back: mockBack,
    dismissTo: mockDismissTo,
    canGoBack: () => mockPodeVoltar,
  }),
}));
const INSERCOES = { top: 24, bottom: 48, left: 0, right: 0 };
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => INSERCOES,
}));
jest.mock("expo-haptics", () => ({
  impactAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: "light" },
}));

const comTema = (no: React.ReactElement) => render(<ProvedorDeTema>{no}</ProvedorDeTema>);

const fimDaRolagem = () =>
  StyleSheet.flatten(screen.UNSAFE_getByType(ScrollView).props.contentContainerStyle) as {
    paddingBottom?: number;
    gap?: number;
  };

beforeAll(() => {
  // O primeiro render frio passa dos 5 s com a cobertura ligada.
  comTema(<Tela titulo="Aquecer" />);
  screen.unmount();
}, 30_000);

beforeEach(() => {
  mockPush.mockClear();
  mockBack.mockClear();
  mockDismissTo.mockClear();
  mockPodeVoltar = true;
});

describe("a Tela aberta por cima", () => {
  it("o fim da rolagem fica acima da barra do sistema", () => {
    comTema(
      <Tela titulo="Conta">
        <Text>fim</Text>
      </Tela>
    );
    expect(fimDaRolagem().paddingBottom).toBe(16 + INSERCOES.bottom);
  });

  it("a folga pedida pela tela soma com a do sistema, e o resto do estilo fica", () => {
    comTema(<Tela titulo="Perfil" contentContainerStyle={{ paddingBottom: 32, gap: 20 }} />);
    expect(fimDaRolagem()).toMatchObject({ paddingBottom: 32 + INSERCOES.bottom, gap: 20 });
  });

  it("o topo tem Voltar e Início, e não a porta da Conta", () => {
    comTema(<Tela titulo="Perfil" />);
    expect(screen.getByRole("header", { name: "Perfil" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Voltar" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Início" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Conta" })).toBeNull();
  });

  it("Voltar volta uma tela; Início desempilha até a Pilha", () => {
    comTema(<Tela titulo="Perfil" />);
    fireEvent.press(screen.getByRole("button", { name: "Voltar" }));
    expect(mockBack).toHaveBeenCalledTimes(1);
    expect(mockDismissTo).not.toHaveBeenCalled();
    fireEvent.press(screen.getByRole("button", { name: "Início" }));
    expect(mockDismissTo).toHaveBeenCalledWith("/");
  });

  it("sem para onde voltar, o Voltar leva ao início", () => {
    mockPodeVoltar = false;
    comTema(<Tela titulo="Perfil" />);
    fireEvent.press(screen.getByRole("button", { name: "Voltar" }));
    expect(mockBack).not.toHaveBeenCalled();
    expect(mockDismissTo).toHaveBeenCalledWith("/");
  });

  it("um título comprido não empurra o Início para fora: uma linha só", () => {
    comTema(<Tela titulo="Um título de obra comprido demais para o topo da tela" />);
    expect(
      screen.getByRole("header", { name: "Um título de obra comprido demais para o topo da tela" })
        .props.numberOfLines
    ).toBe(1);
    expect(screen.getByRole("button", { name: "Início" })).toBeTruthy();
  });

  it("os botões do topo têm o alvo de 48", () => {
    comTema(<Tela titulo="Perfil" />);
    for (const nome of ["Voltar", "Início"]) {
      const estilo = StyleSheet.flatten(screen.getByRole("button", { name: nome }).props.style);
      expect(estilo).toMatchObject({ width: 48, height: 48 });
    }
  });
});

describe("a Tela de uma aba", () => {
  it("não soma a barra do sistema: a barra de abas já a reserva", () => {
    comTema(<Tela titulo="Descobrir" naAba />);
    expect(fimDaRolagem().paddingBottom).toBe(16);
  });

  it("o topo tem a porta da Conta, que abre a Conta", () => {
    comTema(<Tela titulo="Descobrir" naAba />);
    expect(screen.queryByRole("button", { name: "Voltar" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Início" })).toBeNull();
    fireEvent.press(screen.getByRole("button", { name: "Conta" }));
    expect(mockPush).toHaveBeenCalledWith("/conta");
  });

  it("nas abas, o topo é a marca do app, como no site", () => {
    comTema(<Tela titulo="Pilha" naAba />);
    expect(screen.getByLabelText("Estanty")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Conta" })).toBeTruthy();
  });
});

describe("a barra de abas", () => {
  const ROTAS = ["index", "estante", "ler", "descobrir"];
  const montarBarra = (indice = 0) => {
    const navigate = jest.fn();
    const props = {
      state: { index: indice, routes: ROTAS.map((name) => ({ name, key: `${name}-1` })) },
      navigation: { navigate },
    } as unknown as React.ComponentProps<typeof BarraDeAbas>;
    comTema(<BarraDeAbas {...props} />);
    return navigate;
  };

  it("são quatro abas, sem a vaga vazia da Social", () => {
    montarBarra();
    expect(screen.getAllByRole("button").map((b) => b.props.accessibilityLabel)).toEqual([
      "Pilha",
      "Estante",
      "Ler",
      "Descobrir",
    ]);
    // A linha da barra é a primeira caixa em fila acima do botão; a vaga
    // vazia era um quinto filho dela.
    let linha = screen.getByRole("button", { name: "Pilha" }).parent;
    while (
      linha &&
      !(
        typeof linha.type === "string" &&
        StyleSheet.flatten(linha.props.style as ViewStyle)?.flexDirection === "row"
      )
    ) {
      linha = linha.parent;
    }
    expect(linha?.children).toHaveLength(4);
  });

  it("cada rótulo cabe numa linha, e cresce só até o teto dos símbolos", () => {
    montarBarra();
    for (const nome of ["Pilha", "Estante", "Ler", "Descobrir"]) {
      const rotulo = within(screen.getByRole("button", { name: nome })).getByText(nome);
      expect(rotulo.props.numberOfLines).toBe(1);
      expect(rotulo.props.maxFontSizeMultiplier).toBe(ESCALA_MAXIMA_DO_SIMBOLO);
    }
  });

  it("o Ler tem um ícone, e não um retângulo vazio", () => {
    montarBarra();
    expect(
      within(screen.getByRole("button", { name: "Ler" })).UNSAFE_getAllByType(IconeLivroAberto)
    ).toHaveLength(1);
  });

  it("a aba ativa é a do estado, e o toque leva à rota", () => {
    const navigate = montarBarra(3);
    expect(screen.getByRole("button", { name: "Descobrir" }).props.accessibilityState).toEqual({
      selected: true,
    });
    expect(screen.getByRole("button", { name: "Pilha" }).props.accessibilityState).toEqual({
      selected: false,
    });
    fireEvent.press(screen.getByRole("button", { name: "Ler" }));
    expect(navigate).toHaveBeenCalledWith("ler");
    fireEvent.press(screen.getByRole("button", { name: "Pilha" }));
    expect(navigate).toHaveBeenCalledWith("index");
  });
});

// ---------- o lugar de cada tela, no código ----------
// `naAba` é explícito (o topo não pergunta ao roteador onde está). Uma aba
// que o esqueça ganha "Voltar" e "Início"; uma tela de dentro que o ponha
// perde a margem de baixo e ganha a porta da Conta, que empilhava Contas.
describe("o naAba no código das telas", () => {
  const APP = join(__dirname, "..", "..", "app");
  const topos = (arquivo: string) =>
    readFileSync(arquivo, "utf8").match(/<(?:Tela|Masthead)\b[^>]*>/g) ?? [];

  it("toda tela das quatro abas desenha o topo de aba", () => {
    const abas = readdirSync(join(APP, "(abas)")).filter(
      (n) => n.endsWith(".tsx") && n !== "_layout.tsx"
    );
    expect(abas.sort()).toEqual(["descobrir.tsx", "estante.tsx", "index.tsx", "ler.tsx"]);
    for (const nome of abas) {
      const achados = topos(join(APP, "(abas)", nome));
      expect(achados.length).toBeGreaterThan(0);
      for (const topo of achados) expect(`${nome}: ${topo}`).toMatch(/\bnaAba\b/);
    }
  });

  it("nenhuma tela de fora das abas se diz aba", () => {
    const fora = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
        e.isDirectory()
          ? e.name === "(abas)"
            ? []
            : fora(join(dir, e.name))
          : e.name.endsWith(".tsx")
            ? [join(dir, e.name)]
            : []
      );
    const comNaAba = fora(APP).filter((a) => topos(a).some((t) => /\bnaAba\b/.test(t)));
    expect(comNaAba).toEqual([]);
  });
});
