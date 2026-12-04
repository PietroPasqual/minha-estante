import { fireEvent, render, screen } from "@testing-library/react-native";
import { StyleSheet, Text, type TextStyle, type ViewStyle } from "react-native";

import { BotaoMaisUm } from "@/componentes/BotaoMaisUm";
import { Carimbo, DESLOCAMENTO_DO_CARIMBO } from "@/componentes/Carimbo";
import { Tela } from "@/componentes/Tela";
import { ProvedorDeTema } from "@/design/tema";
import { cores, familias } from "@/design/tokens";

jest.mock("expo-router", () => ({
  useRouter: () => ({
    push: jest.fn(),
    back: jest.fn(),
    canGoBack: () => false,
    dismissTo: jest.fn(),
  }),
}));
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 24, bottom: 48, left: 0, right: 0 }),
}));

const comTema = (no: React.ReactElement) =>
  render(<ProvedorDeTema escolhaInicial="claro">{no}</ProvedorDeTema>);
const estilo = (no: { props: { style?: unknown } }) =>
  StyleSheet.flatten(no.props.style as ViewStyle) as ViewStyle;

// ---------- o carimbo do site (Passo 16j) ----------
describe("o carimbo", () => {
  it("a sombra é a tinta, deslocada 3 para baixo e para a direita", () => {
    comTema(
      <Carimbo arredondamento={12} fundo={cores.claro.surface2}>
        <Text>x</Text>
      </Carimbo>
    );
    const sombra = estilo(screen.getByTestId("sombra-do-carimbo"));
    expect(sombra.backgroundColor).toBe(cores.claro.ink);
    expect([sombra.top, sombra.left]).toEqual([DESLOCAMENTO_DO_CARIMBO, DESLOCAMENTO_DO_CARIMBO]);
  });

  it("solto, a peça fica no lugar; apertado, desce sobre a sombra", () => {
    const { rerender } = comTema(
      <Carimbo arredondamento={12} fundo="#fff">
        <Text>peça</Text>
      </Carimbo>
    );
    const peca = () => estilo(screen.getByText("peça").parent!.parent as never);
    expect(peca().transform).toBeUndefined();
    rerender(
      <ProvedorDeTema escolhaInicial="claro">
        <Carimbo arredondamento={12} fundo="#fff" pressionado>
          <Text>peça</Text>
        </Carimbo>
      </ProvedorDeTema>
    );
    expect(peca().transform).toEqual([{ translateX: 2 }, { translateY: 2 }]);
    expect(peca().borderColor).toBe(cores.claro.ink);
  });

  it("o +1 continua tocável e mantém o alvo de 44", () => {
    const aoTocar = jest.fn();
    comTema(<BotaoMaisUm rotulo="Avançar um capítulo de Berserk" aoTocar={aoTocar} />);
    const botao = screen.getByRole("button", { name: "Avançar um capítulo de Berserk" });
    expect(estilo(botao).minHeight).toBe(44);
    fireEvent.press(botao);
    expect(aoTocar).toHaveBeenCalledTimes(1);
  });
});

describe("o título da aba lembra o site", () => {
  it("é a Anton, a letra da marca, em caixa alta", () => {
    comTema(<Tela titulo="Estante" naAba />);
    const titulo = StyleSheet.flatten(
      screen.getByRole("header").props.style as TextStyle
    ) as TextStyle;
    expect(titulo.fontFamily).toBe(familias.marca);
    expect(titulo.textTransform).toBe("uppercase");
  });

  it("as telas abertas por cima seguem na letra dos títulos", () => {
    comTema(<Tela titulo="Sobre" />);
    const titulo = StyleSheet.flatten(
      screen.getByRole("header").props.style as TextStyle
    ) as TextStyle;
    expect(titulo.fontFamily).toBe(familias.display);
  });
});
