import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { StyleSheet, type TextStyle, type ViewStyle } from "react-native";

import { IconeBusca } from "@/componentes/Icones";
import { ProvedorDeTema } from "@/design/tema";
import { cores } from "@/design/tokens";
import type { SugestaoComNota } from "@/nucleo/catalogo/mesclar";
import type { Obra } from "@/recursos/estante/repositorio";
import { uuidDeTeste } from "@/testes/uuid-de-teste";

// ---------- a tela Editar obra (ADR 0034) ----------
const mockVoltar = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ back: mockVoltar, push: jest.fn() }),
  useLocalSearchParams: () => ({ id: "o1" }),
  Stack: { Screen: () => null },
}));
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
const mockRepo = { porId: jest.fn(), mudarCampos: jest.fn() };
jest.mock("@/recursos/estante/contexto", () => ({ obterRepositorio: async () => mockRepo }));
const mockBuscar = jest.fn();
jest.mock("@/recursos/catalogo/buscar", () => ({
  MINIMO_DE_LETRAS: 3,
  buscarSugestoes: (...args: unknown[]) => mockBuscar(...args),
}));
jest.mock("@/recursos/catalogo/contexto", () => ({
  ambienteDoCatalogo: async () => ({ cache: "c" }),
  ambienteDaContagem: () => ({ lerCatalogo: "l" }),
}));
const mockCompletar = jest.fn();
const mockVolumes = jest.fn();
jest.mock("@/recursos/catalogo/completar", () => ({
  completarObra: (...args: unknown[]) => mockCompletar(...args),
  buscarVolumes: (...args: unknown[]) => mockVolumes(...args),
}));
jest.mock("@/recursos/descobrir/contexto", () => ({ fonteDaDescoberta: () => ({}) }));
const mockVincular = jest.fn();
jest.mock("@/recursos/descobrir/servico", () => ({
  vincular: (...args: unknown[]) => mockVincular(...args),
}));

const MIDIA = uuidDeTeste(871);

const obra = (campos: Partial<Obra> = {}): Obra =>
  ({
    id: "o1",
    name: "Dark",
    chapter: 5,
    lastChapter: 26,
    status: "lendo",
    tipo: "serie",
    coverUrl: null,
    favorite: false,
    rating: null,
    tags: ["suspense"],
    serie: null,
    primeiroCapitulo: null,
    releituras: [],
    finalizacoes: [],
    criadaEm: null,
    resenha: null,
    resenhaSpoiler: false,
    nota: null,
    notaPublica: false,
    volumes: [
      { v: 1, de: 1, ate: 10 },
      { v: 2, de: 11, ate: 18 },
    ],
    temporada: 2,
    midiaId: null,
    pubStatus: "finalizada",
    link: null,
    atualizadaEm: 1,
    ...campos,
  }) as Obra;

const EditarObra = (
  jest.requireActual("../../app/obra/editar") as { default: () => React.ReactElement }
).default;

async function abrir(campos: Partial<Obra> = {}) {
  mockRepo.porId.mockResolvedValue(obra(campos));
  render(
    <ProvedorDeTema>
      <EditarObra />
    </ProvedorDeTema>
  );
  await screen.findByLabelText("Nome da obra");
}

const salvar = () => fireEvent.press(screen.getByText("Salvar alterações"));

beforeEach(() => {
  jest.clearAllMocks();
  mockRepo.mudarCampos.mockResolvedValue({});
});

describe("abrir e salvar", () => {
  it("abre com o que está gravado; sem mexer, salvar só volta", async () => {
    await abrir();
    expect(screen.getByLabelText("Nome da obra").props.value).toBe("Dark");
    expect(screen.getByLabelText("Mapa de temporadas").props.value).toBe("1:1-10, 2:11-18");
    expect(screen.getByLabelText("Temporada (se esta entrada é uma só)").props.value).toBe("2");
    salvar();
    await waitFor(() => expect(mockVoltar).toHaveBeenCalled());
    expect(mockRepo.mudarCampos).not.toHaveBeenCalled();
  });

  it("só sobe o que mudou", async () => {
    await abrir();
    fireEvent.changeText(screen.getByLabelText("Link do site"), "netflix.com/title/1");
    fireEvent.changeText(screen.getByLabelText("Endereço da capa"), "https://img.exemplo/d.jpg");
    fireEvent.press(screen.getByLabelText("Em lançamento"));
    salvar();
    await waitFor(() =>
      expect(mockRepo.mudarCampos).toHaveBeenCalledWith("ana", "o1", {
        link: "netflix.com/title/1",
        pubStatus: "lancamento",
        coverUrl: "https://img.exemplo/d.jpg",
      })
    );
    expect(mockVoltar).toHaveBeenCalled();
  });

  it("número ilegível fica no campo, e nada é gravado", async () => {
    await abrir();
    fireEvent.changeText(screen.getByLabelText("Episódio inicial (se não começa no 1)"), "um");
    salvar();
    expect(await screen.findByText("Isso não é um número.")).toBeTruthy();
    expect(mockRepo.mudarCampos).not.toHaveBeenCalled();
    expect(mockVoltar).not.toHaveBeenCalled();
  });

  it("a recusa da porta única aparece no campo dela", async () => {
    mockRepo.mudarCampos.mockRejectedValue(
      Object.assign(new Error("Cole o endereço da imagem, começando por https://."), {
        campo: "capa",
      })
    );
    await abrir();
    fireEvent.changeText(screen.getByLabelText("Endereço da capa"), "http://img.exemplo/d.jpg");
    salvar();
    expect(
      await screen.findByText("Cole o endereço da imagem, começando por https://.")
    ).toBeTruthy();
    expect(mockVoltar).not.toHaveBeenCalled();
  });

  it("um erro qualquer não some: a tela diz que não salvou", async () => {
    mockRepo.mudarCampos.mockRejectedValue(new Error("disco"));
    await abrir();
    fireEvent.changeText(screen.getByLabelText("Link do site"), "x");
    salvar();
    expect(await screen.findByText("Não deu para salvar. Tente de novo.")).toBeTruthy();
  });
});

describe("trocar o tipo", () => {
  it("série -> filme: temporada e mapa somem da tela e são limpos; o vínculo sai", async () => {
    await abrir({ midiaId: MIDIA });
    expect(screen.getByText("✓ Vinculada ao catálogo")).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Filme"));
    expect(screen.queryByLabelText("Mapa de temporadas")).toBeNull();
    expect(screen.queryByLabelText("Temporada (se esta entrada é uma só)")).toBeNull();
    expect(screen.queryByText("✓ Vinculada ao catálogo")).toBeNull();
    salvar();
    await waitFor(() =>
      expect(mockRepo.mudarCampos).toHaveBeenCalledWith("ana", "o1", {
        tipo: "filme",
        temporada: null,
        volumes: [],
        midiaId: null,
      })
    );
  });

  it("série -> anime: o mapa de temporadas continua", async () => {
    await abrir();
    fireEvent.press(screen.getByLabelText("Anime"));
    expect(screen.getByLabelText("Mapa de temporadas").props.value).toBe("1:1-10, 2:11-18");
  });
});

describe("o mapa", () => {
  it("avisa a sobreposição, resume, e o atalho põe o capítulo no fim do volume", async () => {
    await abrir({ tipo: "manga", temporada: null });
    const campo = screen.getByLabelText("Mapa de volumes");
    fireEvent.changeText(campo, "1:1-5, 2:5-10");
    expect(screen.getByText("Volumes 1 e 2 se sobrepõem no capítulo 5.")).toBeTruthy();
    fireEvent.changeText(campo, "1:1-4, 2:5-10");
    expect(screen.getByText(/2 volumes\s*, cobrindo até o capítulo 10\./)).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Terminei o volume 2: capítulo 10"));
    expect(screen.getByLabelText("Capítulo atual").props.value).toBe("10");
  });

  it("buscar volumes preenche o mapa; falha e 'não achei' dizem coisas diferentes", async () => {
    await abrir({ tipo: "manga", temporada: null, volumes: [] });
    mockVolumes.mockResolvedValueOnce({
      estado: "achou",
      valor: { titulo: "Dark", mapa: [{ v: 1, de: 1, ate: 6 }] },
    });
    // a lupa do site no lugar do 🔎 (Passo 16d, ADR 0059)
    expect(
      within(
        screen.getByRole("button", { name: /Buscar volumes no MangaDex/ })
      ).UNSAFE_getAllByType(IconeBusca)
    ).toHaveLength(1);
    fireEvent.press(screen.getByText("Buscar volumes no MangaDex"));
    expect(await screen.findByText('1 volumes de "Dark" preenchidos.')).toBeTruthy();
    expect(screen.getByLabelText("Mapa de volumes").props.value).toBe("1:1-6");
    expect(mockVolumes).toHaveBeenCalledWith("Dark", { cache: "c" });

    mockVolumes.mockResolvedValueOnce({ estado: "falhou" });
    fireEvent.press(screen.getByText("Buscar volumes no MangaDex"));
    expect(await screen.findByText("O MangaDex não respondeu agora. Tente de novo.")).toBeTruthy();
    mockVolumes.mockResolvedValueOnce({ estado: "nao_achou" });
    fireEvent.press(screen.getByText("Buscar volumes no MangaDex"));
    expect(await screen.findByText("Não achei os volumes dessa obra no MangaDex.")).toBeTruthy();
  });

  it("temporada não tem botão do MangaDex", async () => {
    await abrir();
    expect(screen.queryByText("Buscar volumes no MangaDex")).toBeNull();
  });
});

describe("buscar total e capa", () => {
  const achou = (valor: Record<string, unknown>) => ({
    estado: "achou",
    valor: {
      titulo: "Dark",
      total: 26,
      aprox: false,
      pub: "finalizada",
      capa: null,
      temporadas: [],
      generos: [],
      ...valor,
    },
  });
  const buscarTotal = () => fireEvent.press(screen.getByText("Buscar episódio final e capa"));

  it("preenche capa e mapa vazios, a situação, e oferece os gêneros como tag", async () => {
    await abrir({ volumes: [], pubStatus: "lancamento" });
    mockCompletar.mockResolvedValue(
      achou({
        total: 30,
        capa: "https://img.exemplo/dark.jpg",
        temporadas: [
          { v: 1, de: 1, ate: 10 },
          { v: 2, de: 11, ate: 18 },
        ],
        generos: ["Drama", "Mistério"],
      })
    );
    buscarTotal();
    expect(await screen.findByText('"Dark": 30 ep. + capa + 2 temporadas.')).toBeTruthy();
    expect(mockCompletar).toHaveBeenCalledWith("Dark", "serie", { cache: "c", lerCatalogo: "l" });
    expect(screen.getByLabelText("Episódio final").props.value).toBe("30");
    expect(screen.getByLabelText("Endereço da capa").props.value).toBe(
      "https://img.exemplo/dark.jpg"
    );
    expect(screen.getByLabelText("Mapa de temporadas").props.value).toBe("1:1-10, 2:11-18");
    fireEvent.press(screen.getByLabelText("Acrescentar a tag Drama"));
    expect(screen.getByLabelText("Tags, separadas por vírgula").props.value).toBe(
      "suspense, Drama"
    );
    salvar();
    await waitFor(() =>
      expect(mockRepo.mudarCampos).toHaveBeenCalledWith(
        "ana",
        "o1",
        expect.objectContaining({ lastChapter: 30, pubStatus: "finalizada" })
      )
    );
  });

  it("não rebaixa o total escrito, e não troca a capa nem o mapa que já existem", async () => {
    await abrir({ coverUrl: "https://img.exemplo/minha.jpg" });
    mockCompletar.mockResolvedValue(
      achou({
        total: 20,
        capa: "https://img.exemplo/outra.jpg",
        temporadas: [{ v: 1, de: 1, ate: 9 }],
      })
    );
    buscarTotal();
    expect(
      await screen.findByText('"Dark": a fonte só tem até 20 ep. e você já tem 26 — mantive o seu.')
    ).toBeTruthy();
    expect(screen.getByLabelText("Episódio final").props.value).toBe("26");
    expect(screen.getByLabelText("Endereço da capa").props.value).toBe(
      "https://img.exemplo/minha.jpg"
    );
    expect(screen.getByLabelText("Mapa de temporadas").props.value).toBe("1:1-10, 2:11-18");
  });

  it("não achou, sem contagem, e falhou têm cada um a sua frase", async () => {
    await abrir();
    mockCompletar.mockResolvedValueOnce({ estado: "nao_achou" });
    buscarTotal();
    expect(
      await screen.findByText(
        'Não encontrei essa obra com certeza nas bases — preencha à mão o campo "Episódio final".'
      )
    ).toBeTruthy();
    mockCompletar.mockResolvedValueOnce(achou({ total: 0 }));
    buscarTotal();
    expect(
      await screen.findByText('"Dark" encontrado, mas sem contagem — preencha à mão.')
    ).toBeTruthy();
    mockCompletar.mockResolvedValueOnce({ estado: "falhou" });
    buscarTotal();
    expect(await screen.findByText("As bases não responderam agora. Tente de novo.")).toBeTruthy();
  });

  it("sem nome, nem pergunta", async () => {
    await abrir();
    fireEvent.changeText(screen.getByLabelText("Nome da obra"), "Da");
    buscarTotal();
    expect(await screen.findByText("Digite o nome primeiro.")).toBeTruthy();
    expect(mockCompletar).not.toHaveBeenCalled();
  });
});

describe("vincular uma obra que já existe", () => {
  const sugestao = {
    id: "tmdb:1",
    titulo: "Dark (2017)",
    capa: null,
    total: 26,
    ano: 2017,
    ids: { tmdb: "1" },
  } as unknown as SugestaoComNota;

  it("procura, escolhe, vincula — e só o vínculo muda", async () => {
    mockBuscar.mockResolvedValue([sugestao]);
    mockVincular.mockResolvedValue(MIDIA);
    await abrir();
    fireEvent.press(screen.getByText("Vincular ao catálogo"));
    fireEvent.press(await screen.findByLabelText("Vincular a Dark (2017), de 2017"));
    expect(
      await screen.findByText('Vinculada a "Dark (2017)" no catálogo. Salve para guardar.')
    ).toBeTruthy();
    expect(screen.getByText("✓ Vinculada ao catálogo")).toBeTruthy();
    // o nome NÃO virou o da sugestão
    expect(screen.getByLabelText("Nome da obra").props.value).toBe("Dark");
    salvar();
    await waitFor(() =>
      expect(mockRepo.mudarCampos).toHaveBeenCalledWith("ana", "o1", { midiaId: MIDIA })
    );
  });

  it("vínculo que não veio é dito, e a lista vazia também", async () => {
    mockBuscar.mockResolvedValueOnce([sugestao]);
    mockVincular.mockResolvedValue(null);
    await abrir();
    fireEvent.press(screen.getByText("Vincular ao catálogo"));
    fireEvent.press(await screen.findByLabelText("Vincular a Dark (2017), de 2017"));
    expect(
      await screen.findByText("Não consegui vincular agora. A obra salva do mesmo jeito.")
    ).toBeTruthy();

    mockBuscar.mockResolvedValueOnce([]);
    fireEvent.press(screen.getByText("Vincular ao catálogo"));
    expect(
      await screen.findByText(
        "Não achei essa obra no catálogo. Ela continua funcionando igual sem vínculo."
      )
    ).toBeTruthy();
    fireEvent.press(screen.getByText("Fechar sugestões"));
    expect(screen.getByText("Vincular ao catálogo")).toBeTruthy();
  });

  it("trocar o tipo no meio do vínculo descarta a resposta atrasada", async () => {
    mockBuscar.mockResolvedValue([sugestao]);
    let entregar: (id: string) => void = () => {};
    mockVincular.mockImplementation(
      () =>
        new Promise<string>((r) => {
          entregar = r;
        })
    );
    await abrir();
    fireEvent.press(screen.getByText("Vincular ao catálogo"));
    fireEvent.press(await screen.findByLabelText("Vincular a Dark (2017), de 2017"));
    fireEvent.press(screen.getByLabelText("Dorama"));
    await act(async () => entregar(MIDIA));
    expect(screen.queryByText("✓ Vinculada ao catálogo")).toBeNull();
  });
});

describe("a obra finalizada", () => {
  it("o capítulo fica parado, e a tela diz a saída", async () => {
    await abrir({ status: "finalizado", chapter: 26 });
    const campo = screen.getByLabelText("Episódio atual");
    expect(campo.props.editable).toBe(false);
    expect(
      screen.getByText("Obra finalizada: para voltar a ver, use o Rever no detalhe.")
    ).toBeTruthy();
    expect(screen.queryByLabelText(/Terminei a temporada/)).toBeNull();
  });
});

describe("a obra que sumiu", () => {
  it("diz que não está mais aqui", async () => {
    mockRepo.porId.mockResolvedValue(null);
    render(
      <ProvedorDeTema>
        <EditarObra />
      </ProvedorDeTema>
    );
    expect(await screen.findByText("Esta obra não está mais neste aparelho.")).toBeTruthy();
  });
});

// ---------- os botões de apoio são os do formulário do site (ADR 0075) ----------
// Eram só a letra em negrito, e "Vincular ao catálogo" se lia como o
// título de uma seção. Agora cada um é o botão que o site usa no mesmo
// lugar.
describe("os botões de apoio", () => {
  const caixa = (nome: string | RegExp) =>
    StyleSheet.flatten(screen.getByRole("button", { name: nome }).props.style as ViewStyle);
  const letra = (texto: string | RegExp) =>
    StyleSheet.flatten(screen.getByText(texto).props.style as TextStyle);

  it("vincular é o `.btn-more`: tracejado, na largura toda, na cor do contorno", async () => {
    await abrir();
    expect(caixa("Vincular ao catálogo")).toMatchObject({
      borderStyle: "dashed",
      borderColor: cores.claro.contorno,
      alignSelf: "stretch",
      minHeight: 44,
    });
    expect(letra("Vincular ao catálogo")).toMatchObject({
      color: cores.claro.muted,
      textTransform: "uppercase",
    });
  });

  it("buscar é o `.btn-fetch`: a borda cheia na tinta, com a lupa", async () => {
    await abrir();
    const nome = /^Buscar .* e capa$/;
    expect(caixa(nome)).toMatchObject({
      borderStyle: "solid",
      borderColor: cores.claro.ink,
      backgroundColor: cores.claro.surface,
      minHeight: 44,
    });
    expect(
      within(screen.getByRole("button", { name: nome })).UNSAFE_getAllByType(IconeBusca)
    ).toHaveLength(1);
    expect(letra(nome)).toMatchObject({ color: cores.claro.ink, textTransform: "uppercase" });
  });

  it("tirar a capa é o `.btn-capa-limpar`: a borda e a letra no vermelho", async () => {
    await abrir({ coverUrl: "https://capas.exemplo/dark.jpg" });
    expect(caixa("✕ Tirar a capa")).toMatchObject({
      borderColor: cores.claro.red,
      backgroundColor: cores.claro.surface,
    });
    expect(letra("✕ Tirar a capa").color).toBe(cores.claro.red);
  });
});

describe("paridade da edição com Nova obra e web", () => {
  it("Desfazer alterações restaura o nome salvo e desabilita o botão novamente", async () => {
    await abrir();
    const desfazer = screen.getByRole("button", { name: "Desfazer alterações" });
    expect(desfazer.props.accessibilityState).toEqual({ disabled: true });

    fireEvent.changeText(screen.getByLabelText("Nome da obra"), "Dark (Editado)");
    expect(
      screen.getByRole("button", { name: "Desfazer alterações" }).props.accessibilityState
    ).toEqual({
      disabled: false,
    });

    fireEvent.press(screen.getByText("Desfazer alterações"));
    expect(screen.getByLabelText("Nome da obra").props.value).toBe("Dark");
    expect(
      screen.getByRole("button", { name: "Desfazer alterações" }).props.accessibilityState
    ).toEqual({
      disabled: true,
    });
  });

  it("mostra prévia #tag das tags digitadas e detalhes extras na sugestão de vínculo", async () => {
    mockBuscar.mockResolvedValue([
      {
        id: "tmdb:70523",
        titulo: "Dark (2017)",
        ano: 2017,
        capa: null,
        total: 26,
        pub: "finalizada",
        generos: ["Mistério", "Ficção"],
        sinopse: "Viagem no tempo em Winden.",
        ids: { tmdb: "70523" },
      },
    ]);
    await abrir();
    fireEvent.changeText(screen.getByLabelText("Tags, separadas por vírgula"), "mistério, top");
    expect(screen.getByText("#mistério")).toBeTruthy();
    expect(screen.getByText("#top")).toBeTruthy();

    fireEvent.press(screen.getByText("Vincular ao catálogo"));
    expect(await screen.findByText("Viagem no tempo em Winden.")).toBeTruthy();
    expect(screen.getByText("2017 · 26 ep. · Finalizada · Mistério · Ficção")).toBeTruthy();
  });
});
