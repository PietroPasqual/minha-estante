import { FONTES, colunasDaExportacao } from "@/nucleo/exportacao";
import {
  NadaVeioDoServidor,
  exportarMeusDados,
  reunirTodosOsDados,
  type Andamento,
  type FonteDosDados,
  type PaginaPedida,
} from "@/recursos/backup/meusDados";

// ---------- reunir todos os dados da conta (Passo 12h, ADR 0044) ----------
const mockAviso = jest.fn();
jest.mock("@/seguranca/logger", () => ({
  registrar: { erro: jest.fn(), aviso: (...a: unknown[]) => mockAviso(...a), info: jest.fn() },
}));

const ANA = "11111111-1111-4111-8111-111111111111";
const QUANDO = new Date("2026-10-03T12:00:00.000Z");

// Um servidor de mentira: as linhas de cada tabela, um teto por página
// (menor que o pedido, como o do PostgREST pode ser) e as tabelas que
// falham. Guarda cada pedido.
function servidor(
  tabelas: Record<string, unknown[]>,
  { teto = 1000, falham = {} as Record<string, unknown> } = {}
) {
  const pedidos: PaginaPedida[] = [];
  const fonte: FonteDosDados = {
    pagina: async (p) => {
      pedidos.push(p);
      if (p.tabela in falham) return { data: null, error: falham[p.tabela] };
      const todas = tabelas[p.tabela] ?? [];
      const ate = Math.min(p.ate, p.de + teto - 1);
      return { data: todas.slice(p.de, ate + 1), error: null };
    },
  };
  return { fonte, pedidos };
}

const linhas = (n: number, prefixo = "l") =>
  Array.from({ length: n }, (_, i) => ({ id: `${prefixo}${i}` }));

beforeEach(() => mockAviso.mockClear());

describe("reunir", () => {
  it("cada fonte vira uma parte do arquivo, com a contagem", async () => {
    const { fonte } = servidor({ obras: linhas(3), mensagens: linhas(2, "m") });
    const a = await reunirTodosOsDados(fonte, ANA, undefined, QUANDO);
    expect(Object.keys(a.dados)).toEqual(FONTES.map((f) => f.chave));
    expect(a.contagem).toMatchObject({ obras: 3, mensagens: 2, perfil: 0 });
    expect(a.completo).toBe(true);
    expect(a.exportado_em).toBe("2026-10-03T12:00:00.000Z");
    expect(a).not.toHaveProperty("incompleto");
  });

  it("pede página a página e só para na página VAZIA, mesmo com o teto do servidor menor", async () => {
    const { fonte, pedidos } = servidor({ leituras: linhas(1234) }, { teto: 200 });
    const a = await reunirTodosOsDados(fonte, ANA);
    expect(a.contagem.sessoes_de_leitura).toBe(1234);
    const das = pedidos.filter((p) => p.tabela === "leituras");
    expect(das.map((p) => [p.de, p.ate])).toEqual([
      [0, 499],
      [200, 699],
      [400, 899],
      [600, 1099],
      [800, 1299],
      [1000, 1499],
      [1200, 1699],
      [1234, 1733],
    ]);
    // nenhuma linha repetida nem pulada
    expect(new Set((a.dados.sessoes_de_leitura as { id: string }[]).map((l) => l.id)).size).toBe(
      1234
    );
  });

  it("cada pedido leva as colunas explícitas, o filtro e a ordem da fonte", async () => {
    const { fonte, pedidos } = servidor({});
    await reunirTodosOsDados(fonte, ANA);
    expect(pedidos).toHaveLength(FONTES.length);
    const de = (t: string) => pedidos.find((p) => p.tabela === t);
    expect(de("obras")).toEqual({
      tabela: "obras",
      colunas: colunasDaExportacao("obras"),
      por: "user_id",
      ordem: ["id"],
      userId: ANA,
      de: 0,
      ate: 499,
    });
    expect(de("mensagens")).toMatchObject({ ou: ["de", "para"] });
    expect(de("mensagens")).not.toHaveProperty("por");
    expect(de("grupos")).not.toHaveProperty("por");
    expect(de("grupos")).not.toHaveProperty("ou");
    expect(de("visitas")).toMatchObject({ por: "dono", ordem: ["dono"] });
    expect(de("push_inscricoes")?.colunas).not.toMatch(/p256dh|auth/);
  });

  it("uma tabela que falha não leva as outras, e aparece no incompleto com o motivo", async () => {
    const { fonte } = servidor(
      { obras: linhas(2) },
      { falham: { mensagens: { code: "42501", message: "permission denied" } } }
    );
    const a = await reunirTodosOsDados(fonte, ANA);
    expect(a.completo).toBe(false);
    expect(a.incompleto).toEqual([{ o_que: "mensagens", motivo: "o servidor recusou a gravação" }]);
    expect(a.dados.mensagens).toEqual([]);
    expect(a.contagem.obras).toBe(2);
    expect(mockAviso).toHaveBeenCalledWith("a exportação não leu mensagens", {
      code: "42501",
      message: "permission denied",
    });
  });

  it("uma página que lança no meio também vira parte que faltou", async () => {
    const fonte: FonteDosDados = {
      pagina: async (p) => {
        if (p.tabela === "obras" && p.de > 0) throw new Error("Network request failed");
        return { data: p.tabela === "obras" ? linhas(500) : [], error: null };
      },
    };
    const a = await reunirTodosOsDados(fonte, ANA);
    // o que veio antes da queda não vai pela metade: a parte inteira falta
    expect(a.dados.obras).toEqual([]);
    expect(a.incompleto).toEqual([{ o_que: "obras", motivo: "a conexão caiu no meio" }]);
  });

  it("nada veio: não sai arquivo", async () => {
    const falham = Object.fromEntries(
      FONTES.map((f) => [f.tabela, { message: "Failed to fetch" }])
    );
    const { fonte } = servidor({}, { falham });
    const erro = await reunirTodosOsDados(fonte, ANA).catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(NadaVeioDoServidor);
    expect((erro as NadaVeioDoServidor).message).toBe(
      "Não deu para falar com o servidor. Nada foi exportado."
    );
    expect((erro as NadaVeioDoServidor).motivo).toBe("a conexão caiu no meio");
  });

  it("dezenove de vinte falhando ainda sai, com as dezenove no incompleto", async () => {
    const falham = Object.fromEntries(
      FONTES.filter((f) => f.tabela !== "obras").map((f) => [f.tabela, { code: "500" }])
    );
    const { fonte } = servidor({ obras: linhas(1) }, { falham });
    const a = await reunirTodosOsDados(fonte, ANA);
    expect(a.incompleto).toHaveLength(19);
    expect(a.contagem.obras).toBe(1);
  });

  it("o andamento diz qual parte está sendo reunida, e o fim", async () => {
    const passos: Andamento[] = [];
    const { fonte } = servidor({});
    await reunirTodosOsDados(fonte, ANA, (a) => passos.push(a));
    expect(passos).toHaveLength(FONTES.length + 1);
    expect(passos[0]).toEqual({ feitas: 0, total: 20, o_que: "perfil" });
    expect(passos[19]).toEqual({ feitas: 19, total: 20, o_que: "visitas_ao_perfil" });
    expect(passos[20]).toEqual({ feitas: 20, total: 20, o_que: "" });
  });

  it("as referências aos arquivos enviados saem das linhas", async () => {
    const url = "https://x.supabase.co/storage/v1/object/public/avatars/a.png";
    const { fonte } = servidor({ perfis: [{ user_id: ANA, avatar_url: url }] });
    const a = await reunirTodosOsDados(fonte, ANA);
    expect(a.arquivos_enviados).toEqual([url]);
  });
});

describe("reunir e entregar", () => {
  it("o arquivo vai inteiro, indentado como o da web, com o nome do dia", async () => {
    const { fonte } = servidor({ obras: linhas(2) });
    const entregar = jest.fn().mockResolvedValue("salvo");
    const r = await exportarMeusDados({ fonte, userId: ANA, entregar, agora: () => QUANDO });
    expect(r.entrega).toBe("salvo");
    const [nome, texto] = entregar.mock.calls[0] as [string, string];
    expect(nome).toBe("estanty-meus-dados-2026-10-03.json");
    expect(JSON.parse(texto)).toEqual(r.arquivo);
    expect(texto.split("\n")[1]).toBe('  "app": "Estanty",');
  });

  it("desistir da entrega é 'cancelado', e o arquivo volta para a frase", async () => {
    const { fonte } = servidor({});
    const r = await exportarMeusDados({
      fonte,
      userId: ANA,
      entregar: async () => "cancelado",
    });
    expect(r.entrega).toBe("cancelado");
  });

  it("nada veio: não abre a entrega", async () => {
    const falham = Object.fromEntries(FONTES.map((f) => [f.tabela, { code: "x" }]));
    const { fonte } = servidor({}, { falham });
    const entregar = jest.fn();
    await expect(exportarMeusDados({ fonte, userId: ANA, entregar })).rejects.toBeInstanceOf(
      NadaVeioDoServidor
    );
    expect(entregar).not.toHaveBeenCalled();
  });

  it("uma falha da entrega sobe", async () => {
    const { fonte } = servidor({});
    await expect(
      exportarMeusDados({ fonte, userId: ANA, entregar: () => Promise.reject(new Error("disco")) })
    ).rejects.toThrow("disco");
  });
});
