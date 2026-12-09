import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Platform, Share } from "react-native";
import type { ReactTestInstance } from "react-test-renderer";

import { Cartao } from "@/componentes/Cartao";
import { ProvedorDeTema } from "@/design/tema";

const cartaoDe = (no: ReactTestInstance) => {
  let atual: ReactTestInstance | null = no;
  while (atual && atual.type !== Cartao) atual = atual.parent;
  return atual;
};

// ---------- a tela Dados e backup (Passo 12f, ADR 0042) ----------
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
  useFocusEffect: (efeito: () => void | (() => void)) =>
    jest.requireActual<typeof import("react")>("react").useEffect(efeito, [efeito]),
  Stack: { Screen: () => null },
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

type ObraDeMentira = { name: string };
let mockObras: ObraDeMentira[] = [];
const mockImportar = jest.fn();
jest.mock("@/recursos/estante/contexto", () => ({
  obterRepositorio: async () => ({
    todas: async () => mockObras,
    importar: (...a: unknown[]) => mockImportar(...a),
  }),
}));
// Passo 12g: o seletor, a trava da descida e a sincronização
jest.mock("expo-file-system", () => ({ File: {} }));
const mockEscolher = jest.fn();
jest.mock("@/recursos/backup/importar", () => ({
  ...jest.requireActual<object>("@/recursos/backup/importar"),
  escolherBackup: () => mockEscolher(),
}));
let mockDesceu = true;
jest.mock("@/recursos/estante/descer", () => ({ jaDesceu: () => mockDesceu }));
const mockDisparar = jest.fn();
jest.mock("@/sync/useSincronizacao", () => ({
  useSincronizacao: () => ({ disparar: mockDisparar }),
}));
// Passo 12h: o botão de exportar tudo (testado à parte, em
// exportar-meus-dados.test.tsx); aqui só a fila e o servidor de mentira.
jest.mock("@/sync/contexto", () => ({
  obterFila: async () => ({
    diagnostico: async () => ({
      pendentes: 0,
      quarentena: 0,
      esperandoBackoff: 0,
      deOutraConta: 0,
    }),
  }),
}));
jest.mock("@/recursos/backup/contexto", () => ({ fonteDosDados: () => ({ pagina: jest.fn() }) }));
const mockEntregar = jest.fn();
jest.mock("@/recursos/backup/entregar", () => ({
  entregarArquivo: (nome: string, texto: string) => mockEntregar(nome, texto),
}));
const mockMarcar = jest.fn();
jest.mock("@/recursos/conquistas/contagens", () => ({
  marcarBackup: (u: string) => mockMarcar(u),
}));
const mockAviso = jest.fn();
jest.mock("@/seguranca/logger", () => ({
  registrar: { erro: jest.fn(), aviso: (...a: unknown[]) => mockAviso(...a), info: jest.fn() },
}));

const Dados = (jest.requireActual("../../app/dados") as { default: () => React.ReactElement })
  .default;

// Uma obra completa o bastante para virar linha de backup.
const obra = (name: string) => ({
  name,
  link: null,
  chapter: 3,
  status: "lendo",
  favorite: false,
  rating: null,
  coverUrl: null,
  tags: [],
  lastChapter: null,
  primeiroCapitulo: null,
  serie: null,
  pubStatus: null,
  tipo: "manga",
  temporada: null,
  volumes: [],
  releituras: [],
  finalizacoes: [],
  resenha: null,
  resenhaSpoiler: false,
  nota: null,
});

async function montar() {
  render(
    <ProvedorDeTema>
      <Dados />
    </ProvedorDeTema>
  );
  await waitFor(() => expect(screen.getByText(/neste aparelho|está vazia/)).toBeTruthy());
}

// O primeiro render paga a transformação dos módulos com o cache frio (ver
// perfil-tela.test.tsx); o aquecimento fica fora do prazo dos testes.
beforeAll(async () => {
  const { unmount } = render(
    <ProvedorDeTema>
      <Dados />
    </ProvedorDeTema>
  );
  await waitFor(() => expect(screen.getByText(/neste aparelho|está vazia/)).toBeTruthy());
  unmount();
}, 30_000);

beforeEach(() => {
  jest.clearAllMocks();
  mockObras = [obra("Berserk"), obra("Vagabond")];
  mockEntregar.mockResolvedValue("salvo");
  mockMarcar.mockResolvedValue(undefined);
  mockDesceu = true;
  mockEscolher.mockResolvedValue("cancelado");
  mockImportar.mockImplementation(async (_u: string, obras: unknown[]) => ({
    criadas: obras.length,
    falhas: 0,
    naoEntraram: [],
  }));
});

const exportar = () => screen.getByRole("button", { name: "Exportar a estante" });

it("diz quantas obras saem, e avisa que as anotações privadas vão junto", async () => {
  await montar();
  expect(screen.getByText("2 obras neste aparelho.")).toBeTruthy();
  expect(screen.getByText("O arquivo leva as suas anotações privadas, em texto.")).toBeTruthy();
});

it("os cartões de explicação só informam: borda fina (ADR 0078)", async () => {
  await montar();
  const aviso = screen.getByText("O arquivo leva as suas anotações privadas, em texto.");
  expect(cartaoDe(aviso)?.props.discreto).toBe(true);
});

it("uma obra, no singular; nenhuma, a estante vazia", async () => {
  mockObras = [obra("Berserk")];
  await montar();
  expect(screen.getByText("1 obra neste aparelho.")).toBeTruthy();
});

it("salvo: diz quantas saíram e abre a Precavido", async () => {
  await montar();
  await act(async () => {
    fireEvent.press(exportar());
  });
  const [nome, texto] = mockEntregar.mock.calls[0] as [string, string];
  expect(nome).toMatch(/^estanty-\d{4}-\d{2}-\d{2}\.json$/);
  expect(JSON.parse(texto)).toMatchObject({ app: "Estanty", total: 2 });
  await waitFor(() => expect(screen.getByText("Exportadas 2 obras.")).toBeTruthy());
  expect(mockMarcar).toHaveBeenCalledWith("ana");
});

it("desistiu: nada foi salvo, e a Precavido fica fechada", async () => {
  mockEntregar.mockResolvedValueOnce("cancelado");
  await montar();
  await act(async () => {
    fireEvent.press(exportar());
  });
  await waitFor(() =>
    expect(screen.getByText("Nada foi salvo: o arquivo não saiu do aparelho.")).toBeTruthy()
  );
  expect(mockMarcar).not.toHaveBeenCalled();
});

it("estante vazia: a frase da web, sem abrir nada", async () => {
  mockObras = [];
  await montar();
  expect(screen.getByText("A estante deste aparelho está vazia.")).toBeTruthy();
  await act(async () => {
    fireEvent.press(exportar());
  });
  await waitFor(() => expect(screen.getByRole("alert")).toBeTruthy());
  expect(screen.getByText("Nada para exportar ainda.")).toBeTruthy();
  expect(mockEntregar).not.toHaveBeenCalled();
});

it("a falha diz que nada foi salvo, e o botão volta", async () => {
  mockEntregar.mockRejectedValueOnce(new Error("disco cheio"));
  await montar();
  await act(async () => {
    fireEvent.press(exportar());
  });
  await waitFor(() =>
    expect(screen.getByText("Não deu para exportar agora. Nada foi salvo.")).toBeTruthy()
  );
  expect(mockAviso).toHaveBeenCalledWith("não deu para exportar a estante", expect.any(Error));
  expect(exportar().props.accessibilityState).toEqual({ disabled: false });
});

it("um arquivo por vez", async () => {
  let soltar: (v: string) => void = () => {};
  mockEntregar.mockImplementationOnce(
    () =>
      new Promise<string>((r) => {
        soltar = r;
      })
  );
  await montar();
  fireEvent.press(exportar());
  await waitFor(() => expect(mockEntregar).toHaveBeenCalledTimes(1));
  expect(screen.getByLabelText("Exportando")).toBeTruthy();
  // o segundo toque, com a folha ainda aberta, não manda outro arquivo
  fireEvent.press(screen.getByLabelText("Exportando"));
  await act(async () => {
    soltar("salvo");
  });
  expect(mockEntregar).toHaveBeenCalledTimes(1);
  await waitFor(() => expect(screen.getByText("Exportadas 2 obras.")).toBeTruthy());
  // e o próximo vale
  await act(async () => {
    fireEvent.press(exportar());
  });
  expect(mockEntregar).toHaveBeenCalledTimes(2);
});

it("a frase de onde o arquivo vai é a do sistema", async () => {
  jest.replaceProperty(Platform, "OS", "android");
  await montar();
  expect(screen.getByText("Você escolhe a pasta onde o arquivo fica.")).toBeTruthy();
});

it("no iOS, a folha", async () => {
  jest.replaceProperty(Platform, "OS", "ios");
  await montar();
  expect(screen.getByText(/^Abre a folha do sistema/)).toBeTruthy();
});

// ---------- importar um backup (Passo 12g, ADR 0043) ----------
const escolher = () => screen.getByRole("button", { name: "Escolher o arquivo" });
const lido = (obras: unknown[]) => ({ dados: { app: "Estanty", versao: 1, obras }, tamanho: 100 });
// Berserk já está na estante; uma nova; uma sem nome; uma que o banco recusaria
const ARQUIVO = [{ name: "berserk" }, { name: "Nova" }, { name: "" }, { name: "Nota", rating: 11 }];

async function abrirPrevia(obras: unknown[] = ARQUIVO) {
  mockEscolher.mockResolvedValueOnce(lido(obras));
  await montar();
  await act(async () => {
    fireEvent.press(escolher());
  });
}

describe("importar um backup", () => {
  it("antes da primeira descida, recusa e pede a estante", async () => {
    mockDesceu = false;
    await montar();
    await act(async () => {
      fireEvent.press(escolher());
    });
    expect(screen.getByRole("alert").props.children).toMatch(/^Sua estante ainda está chegando/);
    expect(mockDisparar).toHaveBeenCalledWith("manual");
    expect(mockEscolher).not.toHaveBeenCalled();
  });

  it("desistiu do seletor: nada foi importado", async () => {
    await montar();
    await act(async () => {
      fireEvent.press(escolher());
    });
    await waitFor(() => expect(screen.getByText("Nada foi importado.")).toBeTruthy());
    expect(mockImportar).not.toHaveBeenCalled();
  });

  it("o arquivo com problema diz qual, e que nada foi importado", async () => {
    const { ProblemaNoBackup } = jest.requireActual<typeof import("@/recursos/backup/importar")>(
      "@/recursos/backup/importar"
    );
    mockEscolher.mockRejectedValueOnce(new ProblemaNoBackup("Arquivo não é um JSON válido."));
    await montar();
    await act(async () => {
      fireEvent.press(escolher());
    });
    expect(screen.getByRole("alert").props.children).toBe(
      "Arquivo não é um JSON válido. Nada foi importado."
    );
    expect(mockAviso).not.toHaveBeenCalled();
  });

  it("um erro de leitura vai ao registro, e a frase não culpa o arquivo", async () => {
    mockEscolher.mockRejectedValueOnce(new Error("sem permissão"));
    await montar();
    await act(async () => {
      fireEvent.press(escolher());
    });
    expect(screen.getByRole("alert").props.children).toBe(
      "Não deu para abrir o arquivo. Nada foi importado."
    );
    expect(mockAviso).toHaveBeenCalledWith("não deu para ler o backup", expect.any(Error));
  });

  it("a prévia mostra o que entra, o que já estava aqui e o que não entra — sem gravar", async () => {
    await abrirPrevia();
    expect(screen.getByText("1 obra vai entrar.")).toBeTruthy();
    expect(screen.getByText("1 já estava aqui (mesmo nome) e não entra de novo.")).toBeTruthy();
    expect(screen.getByText("2 não vão entrar:")).toBeTruthy();
    expect(screen.getByText("linha 3: (sem nome) — sem nome")).toBeTruthy();
    expect(screen.getByText("linha 4: Nota — A nota vai de 0 a 10.")).toBeTruthy();
    expect(screen.getByText("As anotações entram privadas, como na web.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Importar 1 obra" })).toBeTruthy();
    expect(mockImportar).not.toHaveBeenCalled();
  });

  it("a prévia só informa: borda fina (ADR 0078)", async () => {
    await abrirPrevia();
    expect(cartaoDe(screen.getByText("1 obra vai entrar."))?.props.discreto).toBe(true);
  });

  it("cancelar a prévia não grava nada e volta ao começo", async () => {
    await abrirPrevia();
    fireEvent.press(screen.getByRole("button", { name: "Cancelar" }));
    expect(escolher()).toBeTruthy();
    expect(mockImportar).not.toHaveBeenCalled();
  });

  it("nada novo: sem botão de importar, só voltar", async () => {
    await abrirPrevia([{ name: "Berserk" }, { name: "VAGABOND" }]);
    expect(screen.getByText("Nada novo para importar.")).toBeTruthy();
    expect(screen.getByText("2 já estavam aqui (mesmo nome) e não entram de novo.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Importar/ })).toBeNull();
    fireEvent.press(screen.getByRole("button", { name: "Fechar" }));
    expect(escolher()).toBeTruthy();
  });

  it("importa, diz o que aconteceu, manda subir e reconta a estante", async () => {
    await abrirPrevia();
    mockObras = [obra("Berserk"), obra("Vagabond"), obra("Nova")];
    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: "Importar 1 obra" }));
    });
    const [userId, obras] = mockImportar.mock.calls[0] as [string, { name: string }[]];
    expect(userId).toBe("ana");
    expect(obras.map((o) => o.name)).toEqual(["Nova"]);
    await waitFor(() =>
      expect(screen.getByText("2 não entraram, 1 importada, 1 já estava aqui.")).toBeTruthy()
    );
    expect(
      screen.getByText("Ela já está na estante deste aparelho e sobe quando houver internet.")
    ).toBeTruthy();
    expect(screen.getByText("linha 3: (sem nome) — sem nome")).toBeTruthy();
    expect(mockDisparar).toHaveBeenCalledWith("manual");
    await waitFor(() => expect(screen.getByText("3 obras neste aparelho.")).toBeTruthy());
    fireEvent.press(screen.getByRole("button", { name: "Escolher outro arquivo" }));
    expect(escolher()).toBeTruthy();
  });

  it("o andamento conta o que foi tentado", async () => {
    let andar: (feitas: number, total: number) => void = () => {};
    let soltar: (v: unknown) => void = () => {};
    mockImportar.mockImplementationOnce(
      (_u: string, _o: unknown[], aoAndar: (f: number, t: number) => void) =>
        new Promise((r) => {
          andar = aoAndar;
          soltar = r;
        })
    );
    await abrirPrevia([{ name: "A" }, { name: "B" }]);
    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: "Importar 2 obras" }));
    });
    expect(screen.getByText("Importando 0 de 2…")).toBeTruthy();
    expect(screen.getByLabelText("Importando")).toBeTruthy();
    await act(async () => {
      andar(2, 2);
    });
    expect(screen.getByText("Importando 2 de 2…")).toBeTruthy();
    await act(async () => {
      soltar({ criadas: 2, falhas: 0, naoEntraram: [] });
    });
    await waitFor(() => expect(screen.getByText("2 importadas.")).toBeTruthy());
    expect(
      screen.getByText("Elas já estão na estante deste aparelho e sobem quando houver internet.")
    ).toBeTruthy();
  });

  it("o que o aparelho não gravou fica à parte, com o conselho de importar de novo", async () => {
    mockImportar.mockResolvedValueOnce({ criadas: 0, falhas: 1, naoEntraram: [0] });
    await abrirPrevia();
    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: "Importar 1 obra" }));
    });
    await waitFor(() => expect(screen.getByText("3 não entraram, 1 já estava aqui.")).toBeTruthy());
    expect(
      screen.getByText(
        "1 não foi gravada neste aparelho. Importe o mesmo arquivo de novo: o que já entrou não entra repetido."
      )
    ).toBeTruthy();
    expect(screen.queryByText(/já está na estante deste aparelho/)).toBeNull();
  });

  it("a gravação que falha diz que nada foi importado, e volta ao começo", async () => {
    mockImportar.mockRejectedValueOnce(new Error("disco"));
    await abrirPrevia();
    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: "Importar 1 obra" }));
    });
    await waitFor(() =>
      expect(screen.getByText("Não deu para importar agora. Nada foi importado.")).toBeTruthy()
    );
    expect(mockAviso).toHaveBeenCalledWith("não deu para importar o backup", expect.any(Error));
    expect(escolher()).toBeTruthy();
  });

  it("um arquivo por vez, e uma importação por vez", async () => {
    let soltar: (v: unknown) => void = () => {};
    mockEscolher.mockImplementationOnce(
      () =>
        new Promise((r) => {
          soltar = r;
        })
    );
    await montar();
    const botao = escolher();
    // Os dois toques no MESMO ato, antes de a tela redesenhar o botão como
    // ocupado: é o dedo rápido, e só a trava por referência o segura.
    await act(async () => {
      fireEvent.press(botao);
      fireEvent.press(botao);
    });
    expect(screen.getByLabelText("Lendo o arquivo")).toBeTruthy();
    expect(mockEscolher).toHaveBeenCalledTimes(1);
    await act(async () => {
      soltar(lido([{ name: "Nova" }]));
    });
    const importar = screen.getByRole("button", { name: "Importar 1 obra" });
    await act(async () => {
      fireEvent.press(importar);
      fireEvent.press(importar);
    });
    expect(mockImportar).toHaveBeenCalledTimes(1);
  });

  it("as primeiras 20 na tela; o relatório completo vai pela folha", async () => {
    const share = jest.spyOn(Share, "share").mockResolvedValue({ action: "sharedAction" });
    await abrirPrevia(Array.from({ length: 25 }, () => ({ name: "" })));
    expect(screen.getByText("25 não vão entrar:")).toBeTruthy();
    expect(screen.getByText("linha 20: (sem nome) — sem nome")).toBeTruthy();
    expect(screen.queryByText("linha 21: (sem nome) — sem nome")).toBeNull();
    expect(screen.getByText("e mais 5.")).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: "Compartilhar o relatório" }));
    });
    const { message } = share.mock.calls[0]?.[0] as { message: string };
    expect(message).toMatch(/^Relatório de importação — Estanty\n/);
    expect(message).toContain("Não entraram: 25");
    expect(message).toContain("linha 25: (sem nome) — sem nome");
  });

  it("a folha que não abre diz isso", async () => {
    jest.spyOn(Share, "share").mockRejectedValueOnce(new Error("sem folha"));
    await abrirPrevia([{ name: "" }]);
    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: "Compartilhar o relatório" }));
    });
    await waitFor(() =>
      expect(screen.getByText("Não deu para abrir a folha de compartilhar.")).toBeTruthy()
    );
    expect(mockAviso).toHaveBeenCalledWith(
      "não deu para compartilhar o relatório",
      expect.any(Error)
    );
  });

  it("nada mais fica para a web: exportar tudo também é daqui (Passo 12h)", async () => {
    await montar();
    expect(screen.getByText("Exportar todos os seus dados")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Exportar todos os meus dados" })).toBeTruthy();
    expect(screen.queryByText("Ainda pela web")).toBeNull();
    expect(screen.queryByText(/pela web\.$/)).toBeNull();
  });
});
