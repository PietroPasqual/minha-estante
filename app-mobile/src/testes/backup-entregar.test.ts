import { Platform, Share } from "react-native";

import { entregarArquivo, foiCancelado } from "@/recursos/backup/entregar";

// ---------- o arquivo sai do app (Passo 12f, ADR 0042) ----------
// O `expo-file-system` de mentira: guarda o que foi criado e escrito.
const mockPassos: unknown[][] = [];
let mockEscolha: (() => Promise<unknown>) | null = null;
let mockExiste = false;
jest.mock("expo-file-system", () => {
  class File {
    uri: string;
    constructor(pasta: { uri: string }, nome: string) {
      this.uri = `${pasta.uri}/${nome}`;
    }
    get exists() {
      return mockExiste;
    }
    delete() {
      mockPassos.push(["apaga", this.uri]);
    }
    create() {
      mockPassos.push(["cria", this.uri]);
    }
    write(texto: string) {
      mockPassos.push(["escreve", this.uri, texto]);
    }
  }
  return {
    File,
    Paths: { cache: { uri: "file:///cache" } },
    Directory: {
      pickDirectoryAsync: () => (mockEscolha as () => Promise<unknown>)(),
    },
  };
});

const pastaEscolhida = {
  createFile: (nome: string, mime: string) => {
    mockPassos.push(["cria na pasta", nome, mime]);
    return { write: (texto: string) => mockPassos.push(["escreve na pasta", texto]) };
  },
};

beforeEach(() => {
  mockPassos.length = 0;
  mockExiste = false;
  mockEscolha = async () => pastaEscolhida;
  jest.restoreAllMocks();
});

describe("no Android: a pessoa escolhe a pasta", () => {
  beforeEach(() => jest.replaceProperty(Platform, "OS", "android"));

  it("o arquivo é criado como JSON na pasta escolhida, com o texto inteiro", async () => {
    expect(await entregarArquivo("estanty-2026-10-02.json", '{"a":1}')).toBe("salvo");
    expect(mockPassos).toEqual([
      ["cria na pasta", "estanty-2026-10-02.json", "application/json"],
      ["escreve na pasta", '{"a":1}'],
    ]);
  });

  it("desistir do seletor não é falha: nada é salvo", async () => {
    mockEscolha = async () => {
      throw Object.assign(new Error("The file picker was cancelled by the user"), {
        code: "ERR_PICKER_CANCELLED",
      });
    };
    expect(await entregarArquivo("x.json", "{}")).toBe("cancelado");
    expect(mockPassos).toEqual([]);
  });

  it("outro erro do seletor sobe", async () => {
    mockEscolha = async () => {
      throw new Error("sem permissão");
    };
    await expect(entregarArquivo("x.json", "{}")).rejects.toThrow("sem permissão");
  });
});

describe("no iOS: a folha do sistema", () => {
  beforeEach(() => jest.replaceProperty(Platform, "OS", "ios"));

  it("grava no cache e manda pela folha; só é salvo se a folha disser que foi", async () => {
    const folha = jest
      .spyOn(Share, "share")
      .mockResolvedValue({ action: Share.sharedAction, activityType: "salvar" });
    expect(await entregarArquivo("estanty-2026-10-02.json", "{}")).toBe("salvo");
    expect(mockPassos).toEqual([
      ["cria", "file:///cache/estanty-2026-10-02.json"],
      ["escreve", "file:///cache/estanty-2026-10-02.json", "{}"],
    ]);
    expect(folha).toHaveBeenCalledWith({
      url: "file:///cache/estanty-2026-10-02.json",
      title: "estanty-2026-10-02.json",
    });
  });

  it("fechar a folha sem escolher nada: nada foi salvo", async () => {
    jest.spyOn(Share, "share").mockResolvedValue({ action: Share.dismissedAction });
    expect(await entregarArquivo("x.json", "{}")).toBe("cancelado");
  });

  it("o arquivo de uma exportação anterior com o mesmo nome sai antes", async () => {
    mockExiste = true;
    jest.spyOn(Share, "share").mockResolvedValue({ action: Share.sharedAction });
    await entregarArquivo("x.json", "{}");
    expect(mockPassos[0]).toEqual(["apaga", "file:///cache/x.json"]);
  });
});

describe("o que é desistir", () => {
  it("pelo código ou pela mensagem, nos dois sistemas", () => {
    expect(foiCancelado({ code: "ERR_PICKER_CANCELLED" })).toBe(true);
    expect(foiCancelado(new Error("File picking was cancelled by the user"))).toBe(true);
    expect(foiCancelado(new Error("disco cheio"))).toBe(false);
    expect(foiCancelado(null)).toBe(false);
    expect(foiCancelado("cancelado")).toBe(false);
    expect(foiCancelado({})).toBe(false);
  });
});
