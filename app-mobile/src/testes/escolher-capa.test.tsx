import { act, fireEvent, render, screen, within } from "@testing-library/react-native";
import { ActivityIndicator, StyleSheet, type ViewStyle } from "react-native";

import { EscolherCapa } from "@/componentes/EscolherCapa";
import { ProvedorDeTema } from "@/design/tema";
import { borda, cores } from "@/design/tokens";

jest.mock("expo-haptics", () => ({
  selectionAsync: jest.fn(),
}));

const mockBuscarSugestoes = jest.fn();
jest.mock("@/recursos/catalogo/buscar", () => ({
  MINIMO_DE_LETRAS: 3,
  buscarSugestoes: (...args: unknown[]) => mockBuscarSugestoes(...args),
}));
jest.mock("@/recursos/catalogo/contexto", () => ({
  ambienteDoCatalogo: async () => ({}),
}));

function abrir(props: { nome: string; atual?: string; aoEscolher?: (u: string) => void }) {
  return render(
    <ProvedorDeTema>
      <EscolherCapa
        nome={props.nome}
        tipo="serie"
        atual={props.atual ?? ""}
        aoEscolher={props.aoEscolher ?? jest.fn()}
      />
    </ProvedorDeTema>
  );
}

describe("EscolherCapa", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("avisa quando o nome ainda não foi digitado e não consulta o catálogo", () => {
    abrir({ nome: "  " });
    fireEvent.press(screen.getByText("Escolher entre capas encontradas"));
    expect(screen.getByText("Digite o nome primeiro.")).toBeTruthy();
    expect(mockBuscarSugestoes).not.toHaveBeenCalled();
  });

  it("mostra até 4 capas únicas, marca a atual e chama aoEscolher ao tocar", async () => {
    const aoEscolher = jest.fn();
    mockBuscarSugestoes.mockResolvedValue([
      { id: "1", titulo: "A", capa: "https://ex.com/1.jpg" },
      { id: "2", titulo: "B", capa: "https://ex.com/1.jpg" }, // duplicada
      { id: "3", titulo: "C", capa: "https://ex.com/2.jpg" },
      { id: "4", titulo: "D", capa: "https://ex.com/3.jpg" },
      { id: "5", titulo: "E", capa: "https://ex.com/4.jpg" },
      { id: "6", titulo: "F", capa: "https://ex.com/5.jpg" }, // 5ª cortada
    ]);

    abrir({ nome: "O Mentalista", atual: "https://ex.com/1.jpg", aoEscolher });
    await act(async () => {
      fireEvent.press(screen.getByText("Escolher entre capas encontradas"));
    });

    expect(mockBuscarSugestoes).toHaveBeenCalledWith("O Mentalista", "serie", {});
    expect(screen.getByLabelText("Usar a capa 1").props.accessibilityState).toEqual({
      selected: true,
    });
    expect(screen.getByLabelText("Usar a capa 4")).toBeTruthy();
    expect(screen.queryByLabelText("Usar a capa 5")).toBeNull();

    fireEvent.press(screen.getByLabelText("Usar a capa 2"));
    expect(aoEscolher).toHaveBeenCalledWith("https://ex.com/2.jpg");
  });

  it("avisa quando não acha capas ou quando a busca falha", async () => {
    mockBuscarSugestoes.mockRejectedValueOnce(new Error("sem rede"));
    abrir({ nome: "Obra Sem Capa" });
    await act(async () => {
      fireEvent.press(screen.getByText("Escolher entre capas encontradas"));
    });
    expect(
      screen.getByText("Não achei capas para esse nome. Envie uma imagem ou cole a URL.")
    ).toBeTruthy();
  });

  describe("o desenho do seletor", () => {
    const capas = [
      { id: "1", titulo: "A", capa: "https://ex.com/1.jpg" },
      { id: "2", titulo: "B", capa: "https://ex.com/2.jpg" },
      { id: "3", titulo: "C", capa: "https://ex.com/3.jpg" },
    ];
    const estilo = (testID: string) =>
      StyleSheet.flatten(screen.getByTestId(testID).props.style) as ViewStyle;

    it("buscando, mostra quatro capas de esqueleto no tamanho da moldura e nenhuma rodinha", async () => {
      let soltar: (v: unknown) => void = () => undefined;
      mockBuscarSugestoes.mockReturnValue(new Promise((r) => (soltar = r)));
      abrir({ nome: "O Mentalista" });
      await act(async () => {
        fireEvent.press(screen.getByText("Escolher entre capas encontradas"));
      });

      const buscando = screen.getByLabelText("Buscando capas");
      const pecas = buscando.findAll(
        (n) =>
          typeof n.type === "string" && n.props.importantForAccessibility === "no-hide-descendants"
      );
      expect(pecas).toHaveLength(4);
      expect(StyleSheet.flatten(pecas[0]?.props.style)).toMatchObject({ width: 72, height: 100 });
      expect(screen.getByText("Procurando capas…")).toBeTruthy();
      expect(screen.UNSAFE_queryAllByType(ActivityIndicator)).toHaveLength(0);

      await act(async () => {
        soltar(capas);
      });
      expect(screen.queryByLabelText("Buscando capas")).toBeNull();
      expect(screen.getByLabelText("Capas encontradas")).toBeTruthy();
    });

    it("marca a capa escolhida com o selo, e a moldura tem o mesmo tamanho nas outras", async () => {
      mockBuscarSugestoes.mockResolvedValue(capas);
      abrir({ nome: "O Mentalista", atual: "https://ex.com/2.jpg" });
      await act(async () => {
        fireEvent.press(screen.getByText("Escolher entre capas encontradas"));
      });

      expect(screen.getByTestId("selo-da-capa-2", { includeHiddenElements: true })).toBeTruthy();
      expect(screen.queryByTestId("selo-da-capa-1", { includeHiddenElements: true })).toBeNull();
      expect(screen.queryByTestId("selo-da-capa-3", { includeHiddenElements: true })).toBeNull();
      expect(
        within(screen.getByTestId("selo-da-capa-2", { includeHiddenElements: true })).getByText(
          "✓",
          { includeHiddenElements: true }
        ).props.style
      ).toMatchObject({ color: cores.claro.sobreRed });
      expect(
        StyleSheet.flatten(
          screen.getByTestId("selo-da-capa-2", { includeHiddenElements: true }).props.style
        )
      ).toMatchObject({
        width: 20,
        height: 20,
        backgroundColor: cores.claro.red,
      });

      const escolhida = StyleSheet.flatten(screen.getByLabelText("Usar a capa 2").props.style);
      const outra = StyleSheet.flatten(screen.getByLabelText("Usar a capa 1").props.style);
      expect(escolhida).toMatchObject({ borderWidth: borda.padrao, borderColor: cores.claro.red });
      expect(outra).toMatchObject({ borderWidth: borda.padrao, borderColor: cores.claro.linha });
    });

    it("o botão tem 48 e responde ao toque na peça de dentro", async () => {
      mockBuscarSugestoes.mockResolvedValue(capas);
      abrir({ nome: "O Mentalista" });
      const botao = screen.getByRole("button", { name: /Escolher entre capas encontradas/ });
      expect(StyleSheet.flatten(botao.props.style)).toMatchObject({ minHeight: 48 });
      expect(estilo("fundo-de-escolher-capa").backgroundColor).toBe(cores.claro.surface);

      await act(async () => {
        fireEvent.press(botao);
      });
      expect(estilo("fundo-da-capa-1")).toMatchObject({ opacity: 1 });
    });
  });
});
