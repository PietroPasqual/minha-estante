import { act, fireEvent, render, screen } from "@testing-library/react-native";

import { EscolherCapa } from "@/componentes/EscolherCapa";
import { ProvedorDeTema } from "@/design/tema";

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
});
