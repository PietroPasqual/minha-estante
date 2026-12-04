// ---------- ler a arte do pacote (Passo 16m, ADR 0067) ----------
const mockDownload = jest.fn();
const mockBase64 = jest.fn();
const mockAviso = jest.fn();
let mockPlataforma = "android";

jest.mock("react-native", () => ({
  Platform: {
    get OS() {
      return mockPlataforma;
    },
  },
}));
jest.mock("expo-asset", () => ({
  Asset: {
    fromModule: (m: number) => {
      const a = {
        uri: `http://servidor/${m}.lzma`,
        localUri: null as string | null,
        downloadAsync: async () => {
          await mockDownload(m);
          a.localUri = m === 99 ? null : `file:///cache/${m}.lzma`;
          return a;
        },
      };
      return a;
    },
  },
}));
jest.mock("expo-file-system", () => ({
  File: function MockFile(this: { base64: () => unknown }, mockUri: string) {
    this.base64 = () => mockBase64(mockUri);
  },
}));
jest.mock("@/seguranca/logger", () => ({
  registrar: { aviso: (...a: unknown[]) => mockAviso(...a), erro: jest.fn(), info: jest.fn() },
}));

type Modulo = typeof import("@/recursos/molduras/arquivos");
const carregar = (): Modulo => {
  let m: Modulo | undefined;
  jest.isolateModules(() => {
    m = jest.requireActual<Modulo>("@/recursos/molduras/arquivos");
  });
  return m as Modulo;
};

beforeEach(() => {
  jest.clearAllMocks();
  mockPlataforma = "android";
  mockBase64.mockImplementation(async (uri: string) => `b64:${uri}`);
});

describe("a arte do pacote", () => {
  it("no aparelho: copia o asset e lê em base64, uma vez por arquivo", async () => {
    const { lerArte } = carregar();
    const [a, b] = await Promise.all([lerArte(7), lerArte(7)]);
    expect(a).toBe("b64:file:///cache/7.lzma");
    expect(b).toBe(a);
    expect(await lerArte(7)).toBe(a);
    expect(mockDownload).toHaveBeenCalledTimes(1);
  });

  it("a leitura que falha vira null, avisa, e a próxima tenta de novo", async () => {
    const { lerArte } = carregar();
    mockBase64.mockRejectedValueOnce(new Error("disco"));
    expect(await lerArte(8)).toBeNull();
    expect(mockAviso).toHaveBeenCalledWith("não deu para ler a arte da moldura", expect.any(Error));
    expect(await lerArte(8)).toBe("b64:file:///cache/8.lzma");
  });

  it("o asset que não virou arquivo também é null", async () => {
    const { lerArte } = carregar();
    expect(await lerArte(99)).toBeNull();
  });

  it("na web: busca o endereço e converte os bytes", async () => {
    mockPlataforma = "web";
    const fetchAntes = global.fetch;
    global.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      arrayBuffer: async () => Uint8Array.from([65, 66, 67]).buffer,
    })) as never;
    try {
      const { lerArte } = carregar();
      expect(await lerArte(3)).toBe("QUJD");
      expect(global.fetch).toHaveBeenCalledWith("http://servidor/3.lzma");
      global.fetch = jest.fn(async () => ({ ok: false, status: 404 })) as never;
      expect(await lerArte(4)).toBeNull();
    } finally {
      global.fetch = fetchAntes;
    }
  });
});
