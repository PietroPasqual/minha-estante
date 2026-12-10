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
jest.mock("expo-router", () => ({
  useLocalSearchParams: () => ({}),
  useRouter: () => ({ back: mockVoltar, push: jest.fn() }),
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
const mockRepo = {
  adicionar: jest.fn(),
  mudarCampos: jest.fn(),
  mudarNota: jest.fn(),
  todas: jest.fn(),
};
jest.mock("@/recursos/estante/contexto", () => ({ obterRepositorio: async () => mockRepo }));
// `mockBuscar` devolve a lista; `mockFalhou` diz se o catálogo respondeu.
const mockBuscar = jest.fn();
let mockFalhou = false;
jest.mock("@/recursos/catalogo/buscar", () => ({
  MINIMO_DE_LETRAS: 3,
  buscarSugestoesComAviso: async (...args: unknown[]) => ({
    lista: await mockBuscar(...args),
    falhou: mockFalhou,
  }),
}));
const mockCompletar = jest.fn();
jest.mock("@/recursos/catalogo/completar", () => ({
  completarObra: (...args: unknown[]) => mockCompletar(...args),
}));
jest.mock("@/recursos/catalogo/contexto", () => ({
  ambienteDoCatalogo: async () => ({}),
  ambienteDaContagem: () => ({}),
}));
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
  mockFalhou = false;
  mockBuscar.mockResolvedValue([sugestao]);
  mockCompletar.mockResolvedValue({ estado: "nao_achou" });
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

// ---------- as sugestões chegam enquanto se digita, como no site ----------
// "Cavaleiro da Lua" entrou sem capa porque ninguém tocou em "Buscar": a
// capa só vem de escolher uma sugestão. Agora a lista vem sozinha, com as
// regras do `useSugestoes` da web: três letras e 600ms parado.
describe("as sugestões ao digitar", () => {
  const CAPA = "https://image.tmdb.org/t/p/w342/cavaleiro.jpg";
  const daLua = {
    id: "tmdb:92749",
    titulo: "Cavaleiro da Lua",
    capa: CAPA,
    total: 6,
    ids: { tmdb: "92749" },
  } as unknown as SugestaoComNota;

  const abrir = () =>
    render(
      <ProvedorDeTema>
        <NovaObra />
      </ProvedorDeTema>
    );
  const digitar = (texto: string) =>
    fireEvent.changeText(screen.getByLabelText("Nome da obra"), texto);
  const esperar = async (ms: number) => {
    await act(async () => {
      jest.advanceTimersByTime(ms);
    });
  };

  beforeEach(() => {
    jest.useFakeTimers();
    mockRepo.adicionar.mockResolvedValue({ id: "tmp_1" });
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it("série: parar de digitar traz a capa, e salvar leva a capa", async () => {
    mockBuscar.mockResolvedValue([daLua]);
    abrir();
    fireEvent.press(screen.getByText("Série/TV"));
    digitar("Cavaleiro da Lua");
    await esperar(599);
    expect(mockBuscar).not.toHaveBeenCalled();
    await esperar(1);
    expect(mockBuscar).toHaveBeenCalledWith("Cavaleiro da Lua", "serie", {});
    fireEvent.press(await screen.findByLabelText("Usar Cavaleiro da Lua"));
    expect(screen.getByLabelText("Tirar a capa")).toBeTruthy();
    // o título escolhido entrou no campo e não pergunta de novo
    await esperar(600);
    expect(mockBuscar).toHaveBeenCalledTimes(1);
    await act(async () => {
      fireEvent.press(screen.getByText("Adicionar à estante"));
    });
    expect(mockRepo.adicionar).toHaveBeenCalledWith(
      "ana",
      expect.objectContaining({ name: "Cavaleiro da Lua", tipo: "serie", coverUrl: CAPA })
    );
  });

  it.each([
    ["Anime", "anime", "Frieren"],
    ["Filme", "filme", "Akira"],
  ])("%s: a consulta vai para o catálogo do tipo", async (rotulo, tipo, nome) => {
    mockBuscar.mockResolvedValue([{ ...daLua, id: `x:${nome}`, titulo: nome }]);
    abrir();
    fireEvent.press(screen.getByText(rotulo));
    digitar(nome);
    await esperar(600);
    expect(mockBuscar).toHaveBeenCalledWith(nome, tipo, {});
    fireEvent.press(await screen.findByLabelText(`Usar ${nome}`));
    await act(async () => {
      fireEvent.press(screen.getByText("Adicionar à estante"));
    });
    expect(mockRepo.adicionar).toHaveBeenCalledWith(
      "ana",
      expect.objectContaining({ name: nome, tipo, coverUrl: CAPA })
    );
  });

  // ---------- o total da escolha anterior não fica (Passo 16ac) ----------
  // No aparelho: buscar Solo Leveling (201 capítulos), depois Overgeared,
  // e o "201" continuava no campo. O que a escolha pôs, a escolha troca; o
  // que a pessoa digitou, fica.
  it("trocar de sugestão troca o total que a anterior pôs", async () => {
    const solo = { ...daLua, id: "x:solo", titulo: "Solo Leveling", total: 201 };
    const over = { ...daLua, id: "x:over", titulo: "Overgeared", total: 12 };
    const semTotal = { ...daLua, id: "x:sem", titulo: "Sem Total", total: 0 };
    abrir();
    fireEvent.press(screen.getByText("Anime"));
    const escolherA = async (s: typeof solo) => {
      mockBuscar.mockResolvedValue([s]);
      digitar(`${s.titulo} `);
      await esperar(600);
      fireEvent.press(await screen.findByLabelText(`Usar ${s.titulo}`));
    };
    await escolherA(solo);
    expect(screen.getByLabelText("Episódio final").props.value).toBe("201");
    await escolherA(over);
    expect(screen.getByLabelText("Episódio final").props.value).toBe("12");
    await escolherA(semTotal);
    expect(screen.getByLabelText("Episódio final").props.value).toBe("");
    // o que a pessoa digitou vale mais que o catálogo
    fireEvent.changeText(screen.getByLabelText("Episódio final"), "50");
    await escolherA(over);
    expect(screen.getByLabelText("Episódio final").props.value).toBe("50");
  });

  // ---------- "Vendo" num anime (Passo 16ac) ----------
  // Como o `statusLabel` do site: o status "lendo" usa o verbo do tipo.
  it.each([
    ["Anime", "Vendo"],
    ["Filme", "Vendo"],
    ["Livro", "Lendo"],
    ["Mangá/Manhwa", "Lendo"],
  ])("%s: o primeiro status diz %s", (rotulo, verbo) => {
    abrir();
    fireEvent.press(screen.getByText(rotulo));
    expect(screen.getByText(verbo)).toBeTruthy();
    expect(screen.queryByText(verbo === "Vendo" ? "Lendo" : "Vendo")).toBeNull();
  });

  it("nome que não bate: diz que não achou, e a obra entra sem capa", async () => {
    mockBuscar.mockResolvedValue([]);
    abrir();
    digitar("xyzw qualquer coisa");
    await esperar(600);
    expect(
      await screen.findByText(
        'Não achei "xyzw qualquer coisa" entre mangás e livros. Dá para preencher à mão — funciona igual, só não vem a capa nem a contagem.'
      )
    ).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByText("Adicionar à estante"));
    });
    expect(mockRepo.adicionar).toHaveBeenCalledWith(
      "ana",
      expect.objectContaining({ name: "xyzw qualquer coisa", coverUrl: null })
    );
  });

  // ---------- o que se lê e o que se vê ----------
  // As frases mudam entre os dois lados: o catálogo é outro, e a saída
  // também (o que se vê acha melhor pelo título original).
  it.each([
    ["Mangá/Manhwa", "o que se lê", /^Não achei "Ninguem Existe" entre mangás e livros\./],
    ["Livro", "o que se lê", /^Não achei "Ninguem Existe" entre mangás e livros\./],
    ["Série/TV", "o que se vê", /^Não achei "Ninguem Existe" entre séries, filmes e animes\./],
    ["Dorama", "o que se vê", /título original/],
    ["Anime", "o que se vê", /entre séries, filmes e animes/],
    ["Filme", "o que se vê", /entre séries, filmes e animes/],
  ])("%s (%s): o 'não achei' certo", async (rotulo, _lado, frase) => {
    mockBuscar.mockResolvedValue([]);
    abrir();
    fireEvent.press(screen.getByText(rotulo));
    digitar("Ninguem Existe");
    await esperar(600);
    expect(await screen.findByText(frase)).toBeTruthy();
    expect(screen.queryByText(/não respondeu/)).toBeNull();
  });

  it.each([
    ["Livro", /^O catálogo de mangás e livros não respondeu agora\./],
    ["Filme", /^O catálogo de séries, filmes e animes não respondeu agora\./],
  ])("%s, catálogo fora do ar: diz que não respondeu, e não 'não achei'", async (rotulo, frase) => {
    mockBuscar.mockResolvedValue([]);
    mockFalhou = true;
    abrir();
    fireEvent.press(screen.getByText(rotulo));
    digitar("Akira");
    await esperar(600);
    expect(await screen.findByText(frase)).toBeTruthy();
    expect(screen.queryByText(/^Não achei/)).toBeNull();
    // a saída é a mesma: preencher à mão
    await act(async () => {
      fireEvent.press(screen.getByText("Adicionar à estante"));
    });
    expect(mockRepo.adicionar).toHaveBeenCalledWith(
      "ana",
      expect.objectContaining({ name: "Akira", coverUrl: null })
    );
  });

  it("a busca que estoura também é 'não respondeu'", async () => {
    mockBuscar.mockRejectedValue(new Error("rede"));
    abrir();
    digitar("Berserk");
    await esperar(600);
    expect(await screen.findByText(/^O catálogo de mangás e livros não respondeu/)).toBeTruthy();
  });

  it("digitando: uma consulta só, com o nome do fim; menos de três letras, nenhuma", async () => {
    abrir();
    digitar("Be");
    await esperar(600);
    expect(mockBuscar).not.toHaveBeenCalled();
    digitar("Ber");
    await esperar(300);
    digitar("Bers");
    await esperar(300);
    digitar("Berserk");
    await esperar(600);
    expect(mockBuscar).toHaveBeenCalledTimes(1);
    expect(mockBuscar).toHaveBeenCalledWith("Berserk", "manga", {});
  });

  it("a resposta velha não cobre a nova", async () => {
    let velha: (v: SugestaoComNota[]) => void = () => {};
    mockBuscar
      .mockReturnValueOnce(
        new Promise((r) => {
          velha = r;
        })
      )
      .mockResolvedValueOnce([sugestao]);
    abrir();
    digitar("Cavaleiro");
    await esperar(600);
    digitar("Berserk");
    await esperar(600);
    expect(await screen.findByLabelText("Usar Berserk")).toBeTruthy();
    await act(async () => velha([daLua]));
    expect(screen.queryByLabelText("Usar Cavaleiro da Lua")).toBeNull();
    expect(screen.getByLabelText("Usar Berserk")).toBeTruthy();
  });

  it("tocar em Buscar adianta a consulta e não deixa outra para depois", async () => {
    abrir();
    digitar("Berserk");
    await act(async () => {
      fireEvent.press(screen.getByLabelText("Buscar no catálogo"));
    });
    await esperar(600);
    expect(mockBuscar).toHaveBeenCalledTimes(1);
  });

  it("série do TMDB completa episódios, temporadas, situação, sinopse e gêneros do catálogo", async () => {
    mockBuscar.mockResolvedValue([
      {
        id: "tmdb:5920",
        titulo: "O Mentalista",
        ano: 2008,
        capa: CAPA,
        total: 0,
        generos: [],
        sinopse: "Patrick Jane ajuda a polícia da Califórnia.",
        ids: { tmdb: "5920" },
      } as unknown as SugestaoComNota,
    ]);
    mockCompletar.mockResolvedValue({
      estado: "achou",
      valor: {
        titulo: "O Mentalista",
        total: 151,
        aprox: false,
        pub: "finalizada",
        capa: CAPA,
        temporadas: [
          { v: 1, de: 1, ate: 23 },
          { v: 2, de: 24, ate: 46 },
        ],
        generos: ["Crime", "Mistério"],
      },
    });

    abrir();
    fireEvent.press(screen.getByText("Série/TV"));
    digitar("O Mentalista");
    await esperar(600);
    await act(async () => {
      fireEvent.press(await screen.findByLabelText("Usar O Mentalista, de 2008"));
    });

    expect(mockCompletar).toHaveBeenCalledWith("O Mentalista", "serie", {});
    expect(screen.getByLabelText("Episódio final").props.value).toBe("151");
    expect(screen.getByText("2008 · 151 ep. · 2 temporadas · Finalizada")).toBeTruthy();
    expect(screen.getByText("Patrick Jane ajuda a polícia da Califórnia.")).toBeTruthy();
    expect(screen.getByText("Do catálogo")).toBeTruthy();

    fireEvent.press(screen.getByText("+ Crime"));
    await act(async () => {
      fireEvent.press(screen.getByText("Adicionar à estante"));
    });

    expect(mockRepo.adicionar).toHaveBeenCalledWith(
      "ana",
      expect.objectContaining({
        name: "O Mentalista",
        tipo: "serie",
        lastChapter: 151,
        tags: ["Crime"],
      })
    );
    expect(mockRepo.mudarCampos).toHaveBeenCalledWith(
      "ana",
      "tmp_1",
      expect.objectContaining({
        pubStatus: "finalizada",
        volumes: [
          { v: 1, de: 1, ate: 23 },
          { v: 2, de: 24, ate: 46 },
        ],
      })
    );
  });

  it("adapta status para Vendo em série, salta para o total ao marcar Finalizado e oferece Suas pastas", async () => {
    mockRepo.todas.mockResolvedValue([
      { id: "o1", name: "Batman", tipo: "serie", tags: [], serie: "Universo DC" },
    ]);
    abrir();
    fireEvent.press(screen.getByText("Série/TV"));
    expect(screen.getByText("Vendo")).toBeTruthy();

    fireEvent.changeText(screen.getByLabelText("Episódio final"), "24");
    fireEvent.press(screen.getByText("Finalizado"));
    expect(screen.getByLabelText("Episódio atual").props.value).toBe("24");

    fireEvent.press(screen.getByLabelText("Mais detalhes"));
    expect(await screen.findByText("Suas pastas")).toBeTruthy();
    fireEvent.press(screen.getByText("Universo DC"));
    expect(screen.getByLabelText("Pasta").props.value).toBe("Universo DC");
    expect(screen.getByText("Situação da obra")).toBeTruthy();
  });
});
