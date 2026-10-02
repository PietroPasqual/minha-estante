import { previaDoBackup, TAMANHO_MAX } from "@/nucleo/backup";
import type { ObraImportada } from "@/nucleo/importar";
import {
  ProblemaNoBackup,
  escolherBackup,
  juntarPorLinha,
  lerArquivo,
  restaurar,
} from "@/recursos/backup/importar";

// ---------- o arquivo entra no app (Passo 12g, ADR 0043) ----------
// O `expo-file-system` de mentira: o seletor devolve o que o teste mandar.
const mockPedidos: unknown[] = [];
let mockEscolha: unknown = { canceled: true, result: null };
jest.mock("expo-file-system", () => ({
  File: {
    pickFileAsync: async (opcoes: unknown) => {
      mockPedidos.push(opcoes);
      return mockEscolha;
    },
  },
}));

beforeEach(() => {
  mockPedidos.length = 0;
  mockEscolha = { canceled: true, result: null };
});

// Um arquivo que conta quantas vezes foi lido.
function arquivo(texto: string, size: number = texto.length) {
  const a = {
    size,
    leituras: 0,
    text: async () => {
      a.leituras += 1;
      return texto;
    },
  };
  return a;
}

const BACKUP = JSON.stringify({ app: "Estanty", versao: 1, obras: [{ name: "A" }] });

describe("ler o arquivo", () => {
  it("um backup bom volta lido, com o tamanho", async () => {
    await expect(lerArquivo(arquivo(BACKUP))).resolves.toEqual({
      dados: { app: "Estanty", versao: 1, obras: [{ name: "A" }] },
      tamanho: BACKUP.length,
    });
  });

  it("grande demais é recusado ANTES de ler", async () => {
    const a = arquivo(BACKUP, TAMANHO_MAX + 1);
    await expect(lerArquivo(a)).rejects.toThrow(
      new ProblemaNoBackup("Arquivo grande demais (20 MB; o limite é 20 MB).")
    );
    expect(a.leituras).toBe(0);
  });

  it("no limite, lê", async () => {
    await expect(lerArquivo(arquivo(BACKUP, TAMANHO_MAX))).resolves.toHaveProperty("dados");
  });

  it("sem tamanho conhecido, lê (como a web: `size ?? 0`)", async () => {
    const semTamanho = { text: async () => BACKUP } as unknown as {
      size: number;
      text(): Promise<string>;
    };
    await expect(lerArquivo(semTamanho)).resolves.toHaveProperty("tamanho", 0);
  });

  it.each<[string, string, string]>([
    ["JSON quebrado", "{obras:", "Arquivo não é um JSON válido."],
    ["texto solto", '"oi"', "Arquivo não é um backup do Estanty."],
    ["sem a lista", '{"obras":"x"}', "Arquivo sem a lista de obras."],
    [
      "versão mais nova",
      '{"versao":2,"obras":[]}',
      "Arquivo de uma versão mais nova (2) do que este app entende (1).",
    ],
  ])("%s", async (_n, texto, mensagem) => {
    const erro = await lerArquivo(arquivo(texto)).catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(ProblemaNoBackup);
    expect((erro as Error).message).toBe(mensagem);
  });

  it("a forma antiga, um array solto, é lida", async () => {
    await expect(lerArquivo(arquivo('[{"name":"A"}]'))).resolves.toHaveProperty("dados", [
      { name: "A" },
    ]);
  });

  it("um erro de LEITURA não vira 'JSON inválido': sobe como erro", async () => {
    const erro = await lerArquivo({
      size: 10,
      text: () => Promise.reject(new Error("sem permissão")),
    }).catch((e: unknown) => e);
    expect(erro).not.toBeInstanceOf(ProblemaNoBackup);
    expect((erro as Error).message).toBe("sem permissão");
  });
});

describe("escolher o arquivo", () => {
  it("o seletor do sistema, só com JSON e texto", async () => {
    await escolherBackup();
    expect(mockPedidos).toEqual([{ mimeTypes: ["application/json", "text/plain"] }]);
  });

  it("desistir é 'cancelado', e não falha", async () => {
    await expect(escolherBackup()).resolves.toBe("cancelado");
    mockEscolha = { canceled: false, result: null };
    await expect(escolherBackup()).resolves.toBe("cancelado");
  });

  it("o arquivo escolhido é lido pelas mesmas regras", async () => {
    mockEscolha = { canceled: false, result: arquivo(BACKUP) };
    await expect(escolherBackup()).resolves.toHaveProperty("dados.obras", [{ name: "A" }]);
    mockEscolha = { canceled: false, result: arquivo("nada") };
    await expect(escolherBackup()).rejects.toThrow("Arquivo não é um JSON válido.");
  });
});

describe("gravar o que a prévia aprovou", () => {
  const previa = previaDoBackup(
    {
      obras: [
        { name: "Um" },
        { name: "" },
        { name: "Dois" },
        { name: "Já tenho" },
        { name: "Nota onze", rating: 11 },
        { name: "Três" },
      ],
    },
    [{ name: "já tenho" }]
  );

  it("manda só as prontas, na ordem, e passa o andamento", async () => {
    const recebidas: string[] = [];
    const andamento: [number, number][] = [];
    const r = await restaurar(
      async (obras: readonly ObraImportada[], aoAndar) => {
        recebidas.push(...obras.map((o) => o.name));
        aoAndar?.(obras.length, obras.length);
        return { criadas: obras.length, naoEntraram: [] };
      },
      previa,
      (feitas, total) => andamento.push([feitas, total])
    );
    expect(recebidas).toEqual(["Um", "Dois", "Três"]);
    expect(andamento).toEqual([[3, 3]]);
    expect(r).toEqual({
      criadas: 3,
      duplicadas: 1,
      doArquivo: [
        { linha: 2, nome: "(sem nome)", motivo: "sem nome" },
        { linha: 5, nome: "Nota onze", motivo: "A nota vai de 0 a 10." },
      ],
      falhas: [],
    });
  });

  it("o que o aparelho não gravou volta com a LINHA do arquivo", async () => {
    const r = await restaurar(async () => ({ criadas: 1, naoEntraram: [0, 2] }), previa);
    expect(r.falhas).toEqual([
      { linha: 1, nome: "Um", motivo: "o aparelho não conseguiu gravar" },
      { linha: 6, nome: "Três", motivo: "o aparelho não conseguiu gravar" },
    ]);
    expect(r.criadas).toBe(1);
  });

  it("uma posição que não existe é ignorada, sem quebrar", async () => {
    const r = await restaurar(async () => ({ criadas: 3, naoEntraram: [9] }), previa);
    expect(r.falhas).toEqual([]);
  });

  it("o nome longo vai cortado em 80 no que não entrou", async () => {
    const longa = previaDoBackup({ obras: [{ name: "n".repeat(200) }] }, []);
    const r = await restaurar(async () => ({ criadas: 0, naoEntraram: [0] }), longa);
    expect(r.falhas[0]?.nome).toBe("n".repeat(80));
  });

  it("um erro da gravação sobe: a tela diz que nada foi importado", async () => {
    await expect(restaurar(() => Promise.reject(new Error("disco")), previa)).rejects.toThrow(
      "disco"
    );
  });

  it("juntar por linha", () => {
    expect(
      juntarPorLinha(
        [{ linha: 5, nome: "c", motivo: "x" }],
        [
          { linha: 1, nome: "a", motivo: "y" },
          { linha: 3, nome: "b", motivo: "z" },
        ]
      ).map((i) => i.linha)
    ).toEqual([1, 3, 5]);
  });
});
