import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { Alert, type AlertButton } from "react-native";

import {
  IconeBaixar,
  IconeBrilho,
  IconeCadeado,
  IconeCaixa,
  IconeChevronDir,
  IconeCompartilhar,
  IconeGuia,
  IconeOlho,
} from "@/componentes/Icones";
import { ProvedorDeTema } from "@/design/tema";
import { cores } from "@/design/tokens";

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
jest.mock("@/recursos/auth/servico", () => ({
  avisoDePendencias: () => null,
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

beforeEach(() => jest.clearAllMocks());

// O ícone de cada linha é o da linha das Configurações do site (Passo
// 16d, ADR 0059); o nome acessível é só o rótulo.
it.each([
  ["Quem vê o seu perfil e a sua estante", "/privacidade", IconeOlho],
  ["Bloqueados", "/bloqueados", IconeCadeado],
  ["Estante pública (link só de leitura)", "/compartilhar", IconeCompartilhar],
  ["Importar lista do AniList", "/importar", IconeBaixar],
  ["Dados e backup", "/dados", IconeCaixa],
  ["Aparência", "/aparencia", IconeBrilho],
  ["Versão, termos, privacidade e suporte", "/sobre", IconeGuia],
] as const)("%s abre %s", async (rotulo, rota, Icone) => {
  render(
    <ProvedorDeTema>
      <Conta />
    </ProvedorDeTema>
  );
  await waitFor(() => expect(screen.getByText(rotulo)).toBeTruthy());
  const linha = screen.getByRole("button", { name: rotulo });
  expect(linha.props.accessibilityLabel).toBe(rotulo);
  expect(within(linha).UNSAFE_getAllByType(Icone)).toHaveLength(1);
  expect(within(linha).UNSAFE_getAllByType(IconeChevronDir)).toHaveLength(1);
  fireEvent.press(screen.getByText(rotulo));
  expect(mockPush).toHaveBeenCalledWith(rota);
});

// ---------- a lista agrupada do Steely (ADR 0062) ----------
// Cada linha diz embaixo do nome o que tem lá dentro; o nome acessível
// continua só o rótulo, e a frase vai na dica. O ícone mora num quadro da
// cor do assunto — e o dourado cheio não passa 3:1 sobre o próprio tom no
// claro, então a Aparência usa a tinta dourada da nota.
it("a linha diz o que tem dentro, e o ícone dourado é a tinta da nota", async () => {
  render(
    <ProvedorDeTema>
      <Conta />
    </ProvedorDeTema>
  );
  const aparencia = await screen.findByRole("button", { name: "Aparência" });
  expect(within(aparencia).getByText("Do sistema, claro ou escuro")).toBeTruthy();
  expect(aparencia.props.accessibilityHint).toBe("Escolhe o tema: do sistema, claro ou escuro");
  expect(within(aparencia).UNSAFE_getByType(IconeBrilho).props.cor).toBe(
    cores.claro.badgeRatingInk
  );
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
  const alerta = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  render(
    <ProvedorDeTema>
      <Conta />
    </ProvedorDeTema>
  );
  fireEvent.press(await screen.findByRole("button", { name: "Sair da conta" }));
  const botoes = alerta.mock.calls[0]?.[2] as AlertButton[];
  expect(alerta.mock.calls[0]?.[0]).toBe("Sair da conta?");
  await act(async () => {
    botoes.find((b) => b.text === "Sair")?.onPress?.();
  });
  expect(sair).toHaveBeenCalledTimes(1);
  // o "Sair" do alerta guarda o fecho de quando o alerta abriu: um segundo
  // toque nele não sai de novo
  await act(async () => {
    botoes.find((b) => b.text === "Sair")?.onPress?.();
  });
  expect(sair).toHaveBeenCalledTimes(1);
  expect(
    screen.getByRole("button", { name: "Sair da conta", busy: true, disabled: true })
  ).toBeTruthy();
  alerta.mockRestore();
});

it("se a saída falha de um jeito não previsto, a trava solta e dá para tentar de novo", async () => {
  const { sair } = jest.requireMock<{ sair: jest.Mock }>("@/recursos/auth/servico");
  sair.mockRejectedValue(new Error("cofre"));
  const alerta = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  render(
    <ProvedorDeTema>
      <Conta />
    </ProvedorDeTema>
  );
  const sairDoAlerta = async () => {
    fireEvent.press(await screen.findByRole("button", { name: "Sair da conta", busy: false }));
    const botoes = alerta.mock.calls.at(-1)?.[2] as AlertButton[];
    await act(async () => {
      botoes.find((b) => b.text === "Sair")?.onPress?.();
    });
  };
  await sairDoAlerta();
  await sairDoAlerta();
  expect(sair).toHaveBeenCalledTimes(2);
  alerta.mockRestore();
});
