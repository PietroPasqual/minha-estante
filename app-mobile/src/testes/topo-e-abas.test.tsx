import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { fireEvent, render, screen, within } from "@testing-library/react-native";
import { ScrollView, StyleSheet, Text, type TextStyle, type ViewStyle } from "react-native";

import type { ReactTestInstance } from "react-test-renderer";

import { BarraDeAbas } from "@/componentes/BarraDeAbas";
import { IconeCasa, IconeGlobo, IconeLivroAberto, IconeLivroFechado } from "@/componentes/Icones";
import { Tela, TituloDeSecao } from "@/componentes/Tela";
import { ESCALA_MAXIMA_DO_SIMBOLO } from "@/design/acessibilidade";
import { ProvedorDeTema } from "@/design/tema";
import { cores, familias } from "@/design/tokens";

// Os ícones do site (Passo 16d, ADR 0059): a casa do início, o livro da
// Estante, o livro aberto do Ler e o globo do "For you".
const ICONES_DA_BARRA = {
  Home: IconeCasa,
  Estante: IconeLivroFechado,
  Ler: IconeLivroAberto,
  Descobrir: IconeGlobo,
} as const;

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
    expect(fimDaRolagem().paddingBottom).toBe(24 + INSERCOES.bottom);
  });

  it("a folga pedida pela tela soma com a do sistema, e o resto do estilo fica", () => {
    comTema(<Tela titulo="Perfil" contentContainerStyle={{ paddingBottom: 32, gap: 20 }} />);
    expect(fimDaRolagem()).toMatchObject({ paddingBottom: 32 + INSERCOES.bottom, gap: 20 });
  });

  it("o topo tem Voltar e Início, e não a porta do Perfil", () => {
    comTema(<Tela titulo="Perfil" />);
    expect(screen.getByRole("header", { name: "Perfil" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Voltar" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Início" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Perfil" })).toBeNull();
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
    expect(fimDaRolagem().paddingBottom).toBe(24);
  });

  // A pessoa do topo abre o Perfil, como no site (Passo 16e, ADR 0060).
  it("o topo tem a pessoa, que abre o Perfil", () => {
    comTema(<Tela titulo="Descobrir" naAba />);
    expect(screen.queryByRole("button", { name: "Voltar" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Início" })).toBeNull();
    fireEvent.press(screen.getByRole("button", { name: "Perfil" }));
    expect(mockPush).toHaveBeenCalledWith("/perfil");
    expect(mockPush).not.toHaveBeenCalledWith("/conta");
  });

  it("o título de seção abre um vão acima dele: com o gap de 12, 24 (ADR 0079)", () => {
    comTema(<TituloDeSecao>Últimos progressos</TituloDeSecao>);
    const caixa = screen.getByText("Últimos progressos").parent?.parent;
    expect(StyleSheet.flatten(caixa?.props.style as ViewStyle).marginTop).toBe(12);
  });

  // ---------- o topo do Steely (ADR 0062) ----------
  // A Pilha, que é o início, abre com a marca; as outras abas, com o nome
  // do lugar em título grande — o "Perfil" do protótipo.
  it("na Pilha, o topo é a marca do app", () => {
    comTema(<Tela titulo="Home" naAba comMarca />);
    expect(screen.getByLabelText("Estanty")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Perfil" })).toBeTruthy();
  });

  it("nas outras abas, o topo é o nome do lugar, como título", () => {
    comTema(<Tela titulo="Estante" naAba />);
    expect(screen.getByRole("header", { name: "Estante" })).toBeTruthy();
    expect(screen.queryByLabelText("Estanty")).toBeNull();
    expect(screen.getByRole("button", { name: "Perfil" })).toBeTruthy();
  });

  // ---------- a borda vermelha do `.masthead` do site (ADR 0074) ----------
  // Nos dois topos: o da aba e o da tela aberta por cima.
  it("o topo termina na borda vermelha do site, na aba e na tela de cima", () => {
    const borda = () =>
      StyleSheet.flatten(screen.getByTestId("topo-da-tela").props.style as ViewStyle);
    comTema(<Tela titulo="Estante" naAba />);
    expect(borda()).toMatchObject({ borderBottomWidth: 4, borderBottomColor: cores.claro.red });
    screen.unmount();
    comTema(<Tela titulo="Perfil" />);
    expect(borda()).toMatchObject({ borderBottomWidth: 4, borderBottomColor: cores.claro.red });
  });

  it("o rodapé fica fora da rolagem, acima da barra do sistema", () => {
    comTema(
      <Tela titulo="Nova obra" rodape={<Text>Adicionar</Text>}>
        <Text>campos</Text>
      </Tela>
    );
    const rolagem = screen.UNSAFE_getByType(ScrollView);
    expect(within(rolagem).queryByText("Adicionar")).toBeNull();
    const rodape = screen.getByTestId("rodape-da-tela");
    expect(within(rodape).getByText("Adicionar")).toBeTruthy();
    expect(StyleSheet.flatten(rodape.props.style as ViewStyle).paddingBottom).toBe(
      INSERCOES.bottom
    );
    // a rolagem não soma a barra do sistema de novo: o rodapé já a guarda
    expect(fimDaRolagem().paddingBottom).toBe(24);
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

  it("são quatro abas e o + no meio, sem a vaga vazia da Social", () => {
    montarBarra();
    expect(screen.getAllByRole("button").map((b) => b.props.accessibilityLabel)).toEqual([
      "Home",
      "Estante",
      "Adicionar obra",
      "Ler",
      "Descobrir",
    ]);
    // A linha da barra é a primeira caixa em fila acima do botão; a vaga
    // vazia era um quinto filho dela.
    let linha = screen.getByRole("button", { name: "Home" }).parent;
    while (
      linha &&
      !(
        typeof linha.type === "string" &&
        StyleSheet.flatten(linha.props.style as ViewStyle)?.flexDirection === "row"
      )
    ) {
      linha = linha.parent;
    }
    expect(linha?.children).toHaveLength(5);
  });

  // ---------- o + é ação, e não destino (ADR 0062) ----------
  it("o + do meio abre a obra nova, e nunca fica marcado", () => {
    const navigate = montarBarra(2);
    const mais = screen.getByRole("button", { name: "Adicionar obra" });
    expect(mais.props.accessibilityState?.selected).toBeUndefined();
    fireEvent.press(mais);
    expect(mockPush).toHaveBeenCalledWith("/obra/nova");
    expect(navigate).not.toHaveBeenCalled();
  });

  it("cada rótulo cabe numa linha, e cresce só até o teto dos símbolos", () => {
    montarBarra();
    for (const nome of ["Home", "Estante", "Ler", "Descobrir"]) {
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

  // ---------- o vermelho é da aba aberta (Passo 16c, ADR 0058) ----------
  // O dono, com a Descobrir aberta: "esse laranja é quando está
  // selecionado?". Era o Ler, vermelho sempre.
  //
  // Desde o ADR 0074, o vermelho da aba aberta é a `.bnav-marca` do site:
  // o risco colado na borda de cima, com o ícone e o nome na tinta.
  const vermelhos = (raiz: ReactTestInstance) =>
    raiz.findAll(
      (no) =>
        typeof no.type === "string" &&
        StyleSheet.flatten(no.props.style as ViewStyle)?.backgroundColor === cores.claro.red
    );
  const marcas = (raiz: ReactTestInstance) => within(raiz).queryAllByTestId("marca-da-aba");
  const corDoIcone = (nome: keyof typeof ICONES_DA_BARRA) =>
    within(screen.getByRole("button", { name: nome })).UNSAFE_getByType(ICONES_DA_BARRA[nome]).props
      .cor as string;
  const corDoRotulo = (nome: keyof typeof ICONES_DA_BARRA) =>
    StyleSheet.flatten(
      within(screen.getByRole("button", { name: nome })).getByText(nome).props.style as TextStyle
    ).color;

  it("fora do Ler, o Ler é como as outras abas: nada vermelho, nem degrau", () => {
    montarBarra(3);
    const ler = screen.getByRole("button", { name: "Ler" });
    expect(vermelhos(ler)).toHaveLength(0);
    expect(marcas(ler)).toHaveLength(0);
    expect(corDoIcone("Ler")).toBe(cores.claro.muted);
    expect(corDoRotulo("Ler")).toBe(cores.claro.muted);
    expect(StyleSheet.flatten(ler.props.style as ViewStyle).marginTop ?? 0).toBe(0);
    // a aba aberta: o ícone e o nome na tinta, e o risco vermelho em cima
    expect(corDoIcone("Descobrir")).toBe(cores.claro.ink);
    expect(corDoRotulo("Descobrir")).toBe(cores.claro.ink);
    expect(marcas(screen.getByRole("button", { name: "Descobrir" }))).toHaveLength(1);
  });

  it("no Ler, a marca vai para ele, e sai das outras", () => {
    montarBarra(2);
    expect(corDoIcone("Ler")).toBe(cores.claro.ink);
    expect(marcas(screen.getByRole("button", { name: "Ler" }))).toHaveLength(1);
    for (const nome of ["Home", "Estante", "Descobrir"] as const) {
      expect(corDoIcone(nome)).toBe(cores.claro.muted);
      expect(vermelhos(screen.getByRole("button", { name: nome }))).toHaveLength(0);
      expect(marcas(screen.getByRole("button", { name: nome }))).toHaveLength(0);
    }
  });

  // A marca é uma só, vermelha, colada na borda de cima da barra (a barra
  // tem `apertado` de folga em cima), e o rótulo tem o peso 800 do site.
  it("a marca da aba aberta é o risco do site, colado na borda", () => {
    montarBarra(1);
    const marca = within(screen.getByRole("button", { name: "Estante" })).getByTestId(
      "marca-da-aba"
    );
    expect(StyleSheet.flatten(marca.props.style as ViewStyle)).toMatchObject({
      position: "absolute",
      top: -8,
      backgroundColor: cores.claro.red,
    });
    expect(screen.getAllByTestId("marca-da-aba")).toHaveLength(1);
    const rotulo = within(screen.getByRole("button", { name: "Home" })).getByText("Home");
    expect(StyleSheet.flatten(rotulo.props.style as TextStyle).fontFamily).toBe(
      familias.corpoExtrabold
    );
  });

  it("a aba ativa é a do estado, e o toque leva à rota", () => {
    const navigate = montarBarra(3);
    expect(screen.getByRole("button", { name: "Descobrir" }).props.accessibilityState).toEqual({
      selected: true,
    });
    expect(screen.getByRole("button", { name: "Home" }).props.accessibilityState).toEqual({
      selected: false,
    });
    fireEvent.press(screen.getByRole("button", { name: "Ler" }));
    expect(navigate).toHaveBeenCalledWith("ler");
    fireEvent.press(screen.getByRole("button", { name: "Home" }));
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
