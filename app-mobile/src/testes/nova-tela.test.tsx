import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { StyleSheet, type TextStyle, type ViewStyle } from "react-native";

import { ProvedorDeTema } from "@/design/tema";
import { cores } from "@/design/tokens";
import type { SugestaoComNota } from "@/nucleo/catalogo/mesclar";
import { uuidDeTeste } from "@/testes/uuid-de-teste";

// ---------- a Nova obra vincula a sugestão escolhida (ADR 0031) ----------
// A regra mora em `vinculoDaEscolha` e tem teste próprio; aqui se prova a
// LIGAÇÃO dela na tela: escolher dispara o vínculo, salvar usa o que já
// chegou, e trocar o tipo o descarta.
const mockVoltar = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ back: mockVoltar, push: jest.fn() }) }));
jest.mock("expo-haptics", () => ({
  selectionAsync: jest.fn(),
  notificationAsync: jest.fn(),
  NotificationFeedbackType: { Success: "success", Warning: "warning" },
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
const mockRepo = {
  adicionar: jest.fn(),
  mudarCampos: jest.fn(),
  mudarNota: jest.fn(),
  todas: jest.fn(),
};
jest.mock("@/recursos/estante/contexto", () => ({ obterRepositorio: async () => mockRepo }));
const mockBuscar = jest.fn();
jest.mock("@/recursos/catalogo/buscar", () => ({
  MINIMO_DE_LETRAS: 3,
  buscarSugestoes: (...args: unknown[]) => mockBuscar(...args),
}));
jest.mock("@/recursos/catalogo/contexto", () => ({ ambienteDoCatalogo: async () => ({}) }));
jest.mock("@/recursos/descobrir/contexto", () => ({ fonteDaDescoberta: () => ({}) }));
const mockVincular = jest.fn();
jest.mock("@/recursos/descobrir/servico", () => ({
  vincular: (...args: unknown[]) => mockVincular(...args),
}));

const M1 = uuidDeTeste(901);

const sugestao: SugestaoComNota = {
  id: "anilist:30002",
  titulo: "Berserk",
  capa: null,
  total: 0,
  ids: { anilist: "30002" },
} as unknown as SugestaoComNota;

const NovaObra = (
  jest.requireActual("../../app/obra/nova") as { default: () => React.ReactElement }
).default;

async function escolherBerserk() {
  render(
    <ProvedorDeTema>
      <NovaObra />
    </ProvedorDeTema>
  );
  fireEvent.changeText(screen.getByLabelText("Nome da obra"), "Berserk");
  fireEvent.press(screen.getByLabelText("Buscar no catálogo"));
  fireEvent.press(await screen.findByLabelText("Usar Berserk"));
}

beforeEach(() => {
  jest.clearAllMocks();
  mockBuscar.mockResolvedValue([sugestao]);
  mockRepo.adicionar.mockResolvedValue({});
  mockRepo.todas.mockResolvedValue([]);
});

// ---------- o "Buscar", ocupado (Passo 14c, ADR 0050) ----------
it("buscando, o botão diz que está ocupado, e volta quando a busca chega", async () => {
  let entregar: (v: SugestaoComNota[]) => void = () => {};
  mockBuscar.mockReturnValue(
    new Promise((r) => {
      entregar = r;
    })
  );
  render(
    <ProvedorDeTema>
      <NovaObra />
    </ProvedorDeTema>
  );
  fireEvent.changeText(screen.getByLabelText("Nome da obra"), "Berserk");
  const buscar = screen.getByLabelText("Buscar no catálogo");
  // dois toques antes de a tela redesenhar: uma busca só (ADR 0050)
  await act(async () => {
    fireEvent.press(buscar);
    fireEvent.press(buscar);
  });
  expect(mockBuscar).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("button", { name: "Buscar no catálogo", busy: true })).toBeTruthy();
  await act(async () => entregar([sugestao]));
  expect(screen.getByRole("button", { name: "Buscar no catálogo", busy: false })).toBeTruthy();
  // e a trava soltou: buscar de novo busca
  await act(async () => {
    fireEvent.press(screen.getByLabelText("Buscar no catálogo"));
  });
  expect(mockBuscar).toHaveBeenCalledTimes(2);
});

describe("o vínculo na Nova obra", () => {
  it("escolher pede o vínculo; salvar depois que ele chegou leva o midia_id", async () => {
    mockVincular.mockResolvedValue(M1);
    await escolherBerserk();
    expect(mockVincular).toHaveBeenCalledWith({}, sugestao, "manga");
    await act(async () => {});
    fireEvent.press(screen.getByText("Adicionar à estante"));
    await waitFor(() => expect(mockRepo.adicionar).toHaveBeenCalled());
    expect(mockRepo.adicionar.mock.calls[0]?.[1]).toMatchObject({ name: "Berserk", midiaId: M1 });
  });

  it("salvar não espera o vínculo: sem resposta ainda, a obra vai sem ele", async () => {
    mockVincular.mockReturnValue(new Promise(() => {}));
    await escolherBerserk();
    fireEvent.press(screen.getByText("Adicionar à estante"));
    await waitFor(() => expect(mockRepo.adicionar).toHaveBeenCalled());
    expect(mockRepo.adicionar.mock.calls[0]?.[1]).toMatchObject({ midiaId: null });
  });

  // O vínculo é com o registro do MANGÁ: o anime de mesmo nome é outro.
  it("trocar o tipo depois de escolher descarta o vínculo", async () => {
    mockVincular.mockResolvedValue(M1);
    await escolherBerserk();
    await act(async () => {});
    fireEvent.press(screen.getByText("Anime"));
    fireEvent.press(screen.getByText("Adicionar à estante"));
    await waitFor(() => expect(mockRepo.adicionar).toHaveBeenCalled());
    expect(mockRepo.adicionar.mock.calls[0]?.[1]).toMatchObject({ tipo: "anime", midiaId: null });
  });

  it("tocar no tipo que já está escolhido não descarta nada", async () => {
    mockVincular.mockResolvedValue(M1);
    await escolherBerserk();
    await act(async () => {});
    fireEvent.press(screen.getByText("Mangá/Manhwa"));
    fireEvent.press(screen.getByText("Adicionar à estante"));
    await waitFor(() => expect(mockRepo.adicionar).toHaveBeenCalled());
    expect(mockRepo.adicionar.mock.calls[0]?.[1]).toMatchObject({ midiaId: M1 });
  });
});

// ---------- mais detalhes (Passo 16o, ADR 0069) ----------
describe("os detalhes na Nova obra", () => {
  const abrir = () => {
    render(
      <ProvedorDeTema>
        <NovaObra />
      </ProvedorDeTema>
    );
    fireEvent.changeText(screen.getByLabelText("Nome da obra"), "Berserk");
    fireEvent.press(screen.getByRole("button", { name: "Mais detalhes" }));
  };

  beforeEach(() => {
    mockRepo.mudarCampos.mockResolvedValue({});
    mockRepo.mudarNota.mockResolvedValue(undefined);
    mockRepo.adicionar.mockResolvedValue({ id: "tmp_1" });
  });

  // A cópia do chip que a Nova obra tinha deixava a letra no papel sobre
  // o dourado: no claro, creme sobre amarelo. Agora é o chip da Estante,
  // e o dourado leva a `sobreGold` (ADR 0075).
  it("favoritar acende o dourado com a letra escura; o tipo escolhido é a tinta", () => {
    abrir();
    fireEvent.press(screen.getByRole("button", { name: "☆ Favoritar" }));
    const favorita = screen.getByRole("button", { name: "★ Favorita" });
    expect(StyleSheet.flatten(favorita.props.style as ViewStyle).backgroundColor).toBe(
      cores.claro.gold
    );
    expect(StyleSheet.flatten(screen.getByText("★ Favorita").props.style as TextStyle).color).toBe(
      cores.claro.sobreGold
    );
    const manga = screen.getByRole("button", { name: "Mangá/Manhwa" });
    expect(manga.props.accessibilityState).toMatchObject({ selected: true });
    expect(StyleSheet.flatten(manga.props.style as ViewStyle).backgroundColor).toBe(
      cores.claro.ink
    );
  });

  it("fechado por padrão; aberto, conta o que já foi preenchido", () => {
    render(
      <ProvedorDeTema>
        <NovaObra />
      </ProvedorDeTema>
    );
    expect(screen.queryByLabelText("Pasta")).toBeNull();
    fireEvent.press(screen.getByRole("button", { name: "Mais detalhes" }));
    fireEvent.changeText(screen.getByLabelText("Pasta"), "Marvel");
    expect(screen.getByText("1 preenchido")).toBeTruthy();
  });

  it("salvar leva a capa no adicionar e o resto pela porta das edições", async () => {
    abrir();
    fireEvent.press(screen.getByLabelText("Dar nota 9"));
    fireEvent.press(screen.getByRole("button", { name: "☆ Favoritar" }));
    fireEvent.changeText(screen.getByLabelText("Pasta"), "Clássicos");
    fireEvent.changeText(screen.getByLabelText("Endereço da capa"), "https://capas.exemplo/b.jpg");
    fireEvent.changeText(screen.getByLabelText(/inicial$/), "40");
    // mangá não tem temporada
    expect(screen.queryByLabelText("Temporada")).toBeNull();
    fireEvent.changeText(screen.getByLabelText("Anotação"), "reler o arco");
    fireEvent.press(screen.getByRole("button", { name: "Só eu vejo" }));
    await act(async () => {
      fireEvent.press(screen.getByText("Adicionar à estante"));
    });
    expect(mockRepo.adicionar).toHaveBeenCalledWith(
      "ana",
      expect.objectContaining({ coverUrl: "https://capas.exemplo/b.jpg" })
    );
    expect(mockRepo.mudarCampos).toHaveBeenCalledWith("ana", "tmp_1", {
      favorite: true,
      rating: 9,
      serie: "Clássicos",
      primeiroCapitulo: 40,
    });
    expect(mockRepo.mudarNota).toHaveBeenCalledWith("ana", "tmp_1", "reler o arco", true);
    expect(mockVoltar).toHaveBeenCalled();
  });

  it("um detalhe recusado segura a obra antes de ela entrar", async () => {
    abrir();
    fireEvent.changeText(screen.getByLabelText("Endereço da capa"), "http://inseguro/a.jpg");
    await act(async () => {
      fireEvent.press(screen.getByText("Adicionar à estante"));
    });
    expect(mockRepo.adicionar).not.toHaveBeenCalled();
    expect(screen.getByText("Cole o endereço da imagem, começando por https://.")).toBeTruthy();
  });

  it("sem detalhes, nenhum passo a mais; detalhe que falha depois não segura a tela", async () => {
    render(
      <ProvedorDeTema>
        <NovaObra />
      </ProvedorDeTema>
    );
    fireEvent.changeText(screen.getByLabelText("Nome da obra"), "Berserk");
    await act(async () => {
      fireEvent.press(screen.getByText("Adicionar à estante"));
    });
    expect(mockRepo.mudarCampos).not.toHaveBeenCalled();
    expect(mockRepo.mudarNota).not.toHaveBeenCalled();

    jest.clearAllMocks();
    abrir();
    mockRepo.mudarCampos.mockRejectedValueOnce(new Error("disco"));
    fireEvent.changeText(screen.getByLabelText("Pasta"), "X");
    await act(async () => {
      fireEvent.press(screen.getAllByText("Adicionar à estante").at(-1) as never);
    });
    expect(mockVoltar).toHaveBeenCalled();
  });
});

// ---------- as tags que já existem (Passo 16r) ----------
describe("as tags da estante", () => {
  it("oferece as tags das outras obras, e tocar põe no campo", async () => {
    mockRepo.todas.mockResolvedValue([
      { tags: ["ação", "seinen"] },
      { tags: ["Ação", "_arquivada"] },
    ]);
    render(
      <ProvedorDeTema>
        <NovaObra />
      </ProvedorDeTema>
    );
    expect(await screen.findByText("+ ação")).toBeTruthy();
    expect(screen.getByText("+ seinen")).toBeTruthy();
    expect(screen.queryByText("+ _arquivada")).toBeNull();
    fireEvent.press(screen.getByText("+ ação"));
    expect(screen.getByLabelText("Tags, separadas por vírgula").props.value).toBe("ação, ");
    expect(screen.queryByText("+ ação")).toBeNull();
  });

  it("filtra pelo pedaço digitado", async () => {
    mockRepo.todas.mockResolvedValue([{ tags: ["ação", "seinen", "drama"] }]);
    render(
      <ProvedorDeTema>
        <NovaObra />
      </ProvedorDeTema>
    );
    await screen.findByText("+ ação");
    fireEvent.changeText(screen.getByLabelText("Tags, separadas por vírgula"), "ação, se");
    expect(screen.getByText("+ seinen")).toBeTruthy();
    expect(screen.queryByText("+ drama")).toBeNull();
    fireEvent.press(screen.getByText("+ seinen"));
    expect(screen.getByLabelText("Tags, separadas por vírgula").props.value).toBe("ação, seinen, ");
  });
});
