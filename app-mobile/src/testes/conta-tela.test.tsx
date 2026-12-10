import { act, fireEvent, render, screen, within } from "@testing-library/react-native";
import { StyleSheet, Text, type ViewStyle } from "react-native";

import {
  IconeBaixar,
  IconeBrilho,
  IconeCadeado,
  IconeCaixa,
  IconeChevronDir,
  IconeCompartilhar,
  IconeGuia,
  IconeLapis,
  IconeLixeira,
  IconeOlho,
} from "@/componentes/Icones";
import { GrupoDeLinhas } from "@/componentes/Lista";
import { ProvedorDeTema } from "@/design/tema";
import { tom } from "@/design/tom";
import { borda, cores } from "@/design/tokens";

// ---------- a Conta leva às telas da conta ----------
// Até o 12c a Conta não tinha teste próprio: as telas que ela abre tinham.
// Este confere só os caminhos — que cada botão abre a tela que diz abrir.
const mockPush = jest.fn();
const mockReplace = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace, back: jest.fn() }),
  useFocusEffect: (efeito: () => void | (() => void)) =>
    jest.requireActual<typeof import("react")>("react").useEffect(efeito, [efeito]),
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
jest.mock("expo-haptics", () => ({ selectionAsync: jest.fn() }));
jest.mock("@/dados/useSessao", () => ({
  useSessao: () => ({ userId: "ana", email: "ana@exemplo.invalid", pronto: true }),
}));
jest.mock("@/recursos/auth/contexto", () => ({
  clienteDeAuth: jest.fn(),
  faxinaDeSaida: jest.fn(),
}));
let mockPendencia: string | null = null;
jest.mock("@/recursos/auth/servico", () => ({
  avisoDePendencias: () => mockPendencia,
  sair: jest.fn(),
}));
jest.mock("@/sync/contexto", () => ({
  obterFila: async () => ({ diagnostico: async () => ({}) }),
}));
jest.mock("@/seguranca/logger", () => ({
  registrar: { erro: jest.fn(), aviso: jest.fn(), info: jest.fn() },
}));

const Conta = (jest.requireActual("../../app/conta") as { default: () => React.ReactElement })
  .default;

beforeEach(() => {
  jest.clearAllMocks();
  mockPendencia = null;
});

// ---------- as categorias do site (Passo 16n, ADR 0068) ----------
// Fechadas ao abrir; cada uma diz o que tem dentro e abre no lugar. O
// ícone de cada linha é o da linha das Configurações do site (Passo 16d,
// ADR 0059); o nome acessível é só o rótulo.
it.each([
  ["Sua conta", "Editar nome, @nick e bio", "/editar-conta", IconeLapis],
  ["Sua conta", "Apagar a minha conta", "/apagar-conta", IconeLixeira],
  ["Segurança", "Senha e aparelhos", "/seguranca", IconeCadeado],
  ["Privacidade", "Quem vê o seu perfil e a sua estante", "/privacidade", IconeOlho],
  ["Privacidade", "Bloqueados", "/bloqueados", IconeCadeado],
  ["Privacidade", "Estante pública (link só de leitura)", "/compartilhar", IconeCompartilhar],
  ["Seus dados", "Importar lista do AniList", "/importar", IconeBaixar],
  ["Seus dados", "Dados e backup", "/dados", IconeCaixa],
  ["Aparência", "Tema", "/aparencia", IconeBrilho],
  ["Aparência", "Moldura, cores e status", "/personalizar", IconeBrilho],
  ["Sobre", "Versão, termos, privacidade e suporte", "/sobre", IconeGuia],
] as const)("%s → %s abre %s", async (categoria, rotulo, rota, Icone) => {
  render(
    <ProvedorDeTema>
      <Conta />
    </ProvedorDeTema>
  );
  const cabeca = await screen.findByRole("button", { name: categoria });
  expect(cabeca.props.accessibilityState).toMatchObject({ expanded: false });
  expect(screen.queryByText(rotulo)).toBeNull();
  fireEvent.press(cabeca);
  expect(screen.getByRole("button", { name: categoria }).props.accessibilityState).toMatchObject({
    expanded: true,
  });
  const linha = screen.getByRole("button", { name: rotulo });
  expect(linha.props.accessibilityLabel).toBe(rotulo);
  expect(within(linha).UNSAFE_getAllByType(Icone)).toHaveLength(1);
  expect(within(linha).UNSAFE_getAllByType(IconeChevronDir)).toHaveLength(1);
  fireEvent.press(linha);
  expect(mockPush).toHaveBeenCalledWith(rota);
});

it("a categoria diz o que tem dentro, e tocar de novo fecha", async () => {
  render(
    <ProvedorDeTema>
      <Conta />
    </ProvedorDeTema>
  );
  // A conta mostra com que e-mail a pessoa entrou, sem abrir nada.
  expect(await screen.findByText("Entrou como ana@exemplo.invalid")).toBeTruthy();
  const privacidade = screen.getByRole("button", { name: "Privacidade" });
  expect(privacidade.props.accessibilityHint).toMatch(/^Quem vê seu perfil/);
  fireEvent.press(privacidade);
  expect(screen.getByText("Bloqueados")).toBeTruthy();
  fireEvent.press(screen.getByRole("button", { name: "Privacidade" }));
  expect(screen.queryByText("Bloqueados")).toBeNull();
  // Notificações não entrou: o app ainda não manda aviso nenhum.
  expect(screen.queryByRole("button", { name: "Notificações" })).toBeNull();
});

// ---------- a lista agrupada do Steely (ADR 0062) ----------
// Cada linha diz embaixo do nome o que tem lá dentro; o nome acessível
// continua só o rótulo, e a frase vai na dica. O dourado cheio não passa
// 3:1 sobre o próprio tom no claro, então o Tema usa a tinta dourada da nota.
it("a linha diz o que tem dentro, e o ícone dourado é a tinta da nota", async () => {
  render(
    <ProvedorDeTema>
      <Conta />
    </ProvedorDeTema>
  );
  fireEvent.press(await screen.findByRole("button", { name: "Aparência" }));
  const tema = screen.getByRole("button", { name: "Tema" });
  expect(within(tema).getByText("Do sistema, claro ou escuro")).toBeTruthy();
  expect(tema.props.accessibilityHint).toBe("Escolhe o tema: do sistema, claro ou escuro");
  expect(within(tema).UNSAFE_getByType(IconeBrilho).props.cor).toBe(cores.claro.badgeRatingInk);
});

// ---------- as Configurações são a outra aba do Perfil (Passo 16e, ADR 0060) ----------
// O título e as insígnias moram no Perfil: a linha que levava a eles saiu.
// Voltar ao Perfil SUBSTITUI a tela, como a troca de aba do site.
it("as Configurações têm as abas do Perfil, e a aba Perfil troca de tela sem empilhar", async () => {
  render(
    <ProvedorDeTema>
      <Conta />
    </ProvedorDeTema>
  );
  const config = await screen.findByRole("tab", { name: "Configurações" });
  expect(config.props.accessibilityState).toMatchObject({ selected: true });
  expect(screen.queryByText("Nível, título e insígnias")).toBeNull();
  fireEvent.press(config);
  expect(mockReplace).not.toHaveBeenCalled();
  fireEvent.press(screen.getByRole("tab", { name: "Perfil" }));
  expect(mockReplace).toHaveBeenCalledWith("/perfil");
  expect(mockPush).not.toHaveBeenCalled();
});

// ---------- sair (Passo 14c, ADR 0050) ----------
// Enquanto a saída corre, a roda gira no lugar do texto; o botão continua
// com nome para o leitor de tela, e diz que está ocupado.
it("sair pergunta, e o botão ocupado continua dizendo o que é", async () => {
  const { sair } = jest.requireMock<{ sair: jest.Mock }>("@/recursos/auth/servico");
  sair.mockReturnValue(new Promise(() => {}));
  render(
    <ProvedorDeTema>
      <Conta />
    </ProvedorDeTema>
  );
  fireEvent.press(await screen.findByRole("button", { name: "Sair da conta" }));
  // A pergunta é a `Confirmacao` do app, e não o Alert do sistema.
  expect(screen.getByRole("header", { name: "Sair da conta?" })).toBeTruthy();
  const sim = screen.getByRole("button", { name: "Sair" });
  await act(async () => {
    fireEvent.press(sim);
  });
  expect(sair).toHaveBeenCalledTimes(1);
  // o "Sair" da confirmação guarda o fecho de quando ela abriu: um segundo
  // toque nele não sai de novo
  await act(async () => {
    fireEvent.press(sim);
  });
  expect(sair).toHaveBeenCalledTimes(1);
  expect(
    screen.getByRole("button", { name: "Sair da conta", busy: true, disabled: true })
  ).toBeTruthy();
});

it("se a saída falha de um jeito não previsto, a trava solta e dá para tentar de novo", async () => {
  const { sair } = jest.requireMock<{ sair: jest.Mock }>("@/recursos/auth/servico");
  sair.mockRejectedValue(new Error("cofre"));
  render(
    <ProvedorDeTema>
      <Conta />
    </ProvedorDeTema>
  );
  const sairDoAlerta = async () => {
    fireEvent.press(await screen.findByRole("button", { name: "Sair da conta", busy: false }));
    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: "Sair" }));
    });
  };
  await sairDoAlerta();
  await sairDoAlerta();
  expect(sair).toHaveBeenCalledTimes(2);
});

describe("o desenho das Configurações", () => {
  const borda_ = (no: { props: Record<string, unknown> }) =>
    StyleSheet.flatten(no.props.style as ViewStyle);
  const cartaoDe = (categoria: string) => {
    let no = screen.getByRole("button", { name: categoria }).parent;
    while (no && borda_(no).borderWidth === undefined) no = no.parent;
    return no!;
  };

  it("a categoria aberta tem a borda na tinta e o cabeçalho tingido; as fechadas são discretas", async () => {
    render(
      <ProvedorDeTema>
        <Conta />
      </ProvedorDeTema>
    );
    fireEvent.press(await screen.findByRole("button", { name: "Privacidade" }));
    expect(borda_(cartaoDe("Privacidade"))).toMatchObject({
      borderWidth: borda.padrao,
      borderColor: cores.claro.ink,
    });
    expect(borda_(cartaoDe("Segurança"))).toMatchObject({
      borderWidth: borda.fina,
      borderColor: cores.claro.contorno,
    });
    expect(borda_(screen.getByTestId("cabecalho-de-Privacidade")).backgroundColor).toBe(
      tom(cores.claro.ink, 0.04)
    );
    expect(borda_(screen.getByTestId("cabecalho-de-Segurança")).backgroundColor).toBe(
      "transparent"
    );
    const cabeca = screen.getByRole("button", { name: "Privacidade" });
    expect(StyleSheet.flatten(cabeca.props.style)).toMatchObject({ minHeight: 68 });
    for (const divisor of screen.getAllByTestId("divisor-da-categoria")) {
      expect(StyleSheet.flatten(divisor.props.style).height).toBe(borda.fina);
    }
  });

  it("o aviso de pendências tem a seta e leva ao diagnóstico", async () => {
    mockPendencia = "2 alterações ainda não subiram.";
    render(
      <ProvedorDeTema>
        <Conta />
      </ProvedorDeTema>
    );
    const aviso = await screen.findByRole("button", {
      name: "2 alterações ainda não subiram. Abrir diagnóstico.",
    });
    const seta = screen.getByTestId("seta-da-pendencia", { includeHiddenElements: true });
    expect(within(seta).UNSAFE_getAllByType(IconeChevronDir)).toHaveLength(1);
    expect(seta.props.accessibilityElementsHidden).toBe(true);
    expect(
      StyleSheet.flatten(screen.getByTestId("conteudo-da-pendencia").props.style)
    ).toMatchObject({ flexDirection: "row", opacity: 1 });
    fireEvent.press(aviso);
    expect(mockPush).toHaveBeenCalledWith("/sincronizacao");
  });
});

it("as linhas de um grupo são separadas pela linha fina", () => {
  render(
    <ProvedorDeTema>
      <GrupoDeLinhas>
        <Text>Um</Text>
        <Text>Dois</Text>
        <Text>Três</Text>
      </GrupoDeLinhas>
    </ProvedorDeTema>
  );
  const divisores = screen.getAllByTestId("divisor-do-grupo");
  expect(divisores).toHaveLength(2);
  for (const d of divisores) {
    expect(StyleSheet.flatten(d.props.style)).toMatchObject({
      height: borda.fina,
      backgroundColor: cores.claro.linha,
      marginLeft: 68,
    });
  }
});
