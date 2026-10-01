import type { Resposta, Tabelas } from "@/dados/obras";
import {
  COLUNAS_DA_META,
  COLUNAS_DA_LEITURA,
  JANELA_EM_DIAS,
  baixarAlvo,
  baixarLeituras,
  inicioDaJanela,
  peneirarLeituras,
} from "@/recursos/leituras/baixar";

type Pedido = { tabela: string; colunas: string; coluna: string; valor: string };
type PedidoDeUma = Pedido & { ordem: string };

function tabelasFalsas(
  resposta: Resposta<Record<string, unknown>[]>
): Tabelas & { pedidos: Pedido[] } {
  const pedidos: Pedido[] = [];
  const naoUsado = async (): Promise<never> => {
    throw new Error("a recarga só lê");
  };
  return {
    pedidos,
    inserir: naoUsado,
    atualizar: naoUsado,
    apagar: naoUsado,
    gravar: naoUsado,
    apagarPor: naoUsado,
    uma: naoUsado,
    pagina: naoUsado,
    async desde(tabela, colunas, coluna, valor) {
      pedidos.push({ tabela, colunas, coluna, valor });
      return resposta;
    },
  };
}

const AGORA = new Date("2026-03-09T20:00:00.000Z").getTime();

describe("a recarga da história", () => {
  // ---------- a regra 3 vale também no select da própria tabela ----------
  // `*` hoje traz o que a tabela tem e amanhã traz o que alguém acrescentar
  // sem ninguém revisar esta linha.
  it("pede colunas explícitas, e nunca `*`", () => {
    expect(COLUNAS_DA_LEITURA).toBe("id,obra_id,delta,created_at");
    expect(COLUNAS_DA_LEITURA).not.toContain("*");
  });

  it("não pede o user_id — a RLS já limita ao dono", () => {
    expect(COLUNAS_DA_LEITURA.split(",")).not.toContain("user_id");
  });

  it("a janela é de 182 dias, contados do carimbo", async () => {
    const t = tabelasFalsas({ data: [], error: null });
    await baixarLeituras(t, AGORA);

    expect(t.pedidos).toEqual([
      {
        tabela: "leituras",
        colunas: COLUNAS_DA_LEITURA,
        coluna: "created_at",
        valor: "2025-09-08T20:00:00.000Z",
      },
    ]);
    expect(JANELA_EM_DIAS).toBe(182);
  });

  it("o começo da janela recua os dias pedidos", () => {
    expect(inicioDaJanela(AGORA, 1)).toBe("2026-03-08T20:00:00.000Z");
  });

  it("converte o que veio para a forma local", async () => {
    const t = tabelasFalsas({
      data: [{ id: "op-1", obra_id: "o1", delta: 3, created_at: "2026-03-09T20:00:00.000Z" }],
      error: null,
    });

    expect(await baixarLeituras(t, AGORA)).toEqual([
      { id: "op-1", obraId: "o1", delta: 3, createdAt: "2026-03-09T20:00:00.000Z" },
    ]);
  });

  // ---------- erro nunca é silenciado ----------
  // Uma recarga que falha e devolve lista vazia apagaria a sequência da
  // tela e diria que a pessoa não leu nada.
  it("erro do servidor estoura, e não vira lista vazia", async () => {
    const t = tabelasFalsas({ data: null, error: { code: "42501", message: "negado" } });
    await expect(baixarLeituras(t, AGORA)).rejects.toMatchObject({ code: "42501" });
  });

  it("linha sem id, sem obra, sem carimbo ou com delta ilegível é descartada", () => {
    const bons = peneirarLeituras([
      { id: "ok", obra_id: "o", delta: 1, created_at: "2026-03-09T00:00:00.000Z" },
      { obra_id: "o", delta: 1, created_at: "2026-03-09T00:00:00.000Z" },
      { id: "x", delta: 1, created_at: "2026-03-09T00:00:00.000Z" },
      { id: "x", obra_id: "o", delta: 1 },
      { id: "x", obra_id: "o", delta: "muitos", created_at: "2026-03-09T00:00:00.000Z" },
    ]);
    expect(bons.map((l) => l.id)).toEqual(["ok"]);
  });

  it("delta que veio como texto numérico continua valendo", () => {
    const [l] = peneirarLeituras([
      { id: "a", obra_id: "o", delta: "3", created_at: "2026-03-09T00:00:00.000Z" },
    ]);
    expect(l?.delta).toBe(3);
  });

  it("resposta nula não estoura", () => {
    expect(peneirarLeituras(null)).toEqual([]);
  });
});

function paraUma(
  resposta: Resposta<Record<string, unknown>>
): Tabelas & { pedidos: PedidoDeUma[] } {
  const pedidos: PedidoDeUma[] = [];
  const naoUsado = async (): Promise<never> => {
    throw new Error("a recarga só lê");
  };
  return {
    pedidos,
    inserir: naoUsado,
    atualizar: naoUsado,
    apagar: naoUsado,
    gravar: naoUsado,
    apagarPor: naoUsado,
    desde: naoUsado,
    pagina: naoUsado,
    async uma(tabela, colunas, coluna, valor, ordem) {
      pedidos.push({ tabela, colunas, coluna, valor, ordem });
      return resposta;
    },
  };
}

// ---------- "/ 30" fixo mente para quem mudou a meta ----------
// 30 é o padrão do banco, então o número fixo acerta a maioria. Quem mudou
// a meta é justamente quem olha a barra, e para essa pessoa a barra estaria
// medindo contra um alvo que não é o dela.
describe("o alvo da semana", () => {
  it("vem de `metas`, pelo dono, com as colunas nomeadas", async () => {
    const t = paraUma({ data: { alvo: 50, semana: "2026-03-09", lidos: 12 }, error: null });
    expect(await baixarAlvo(t, "ana")).toBe(50);
    expect(t.pedidos).toEqual([
      {
        tabela: "metas",
        colunas: COLUNAS_DA_META,
        coluna: "user_id",
        valor: "ana",
        ordem: "semana",
      },
    ]);
  });

  it("as colunas são explícitas, e `lidos` não é usado como verdade", () => {
    expect(COLUNAS_DA_META).toBe("alvo,semana,lidos");
    expect(COLUNAS_DA_META).not.toContain("*");
  });

  it("quem nunca mexeu na meta não tem linha, e isso não é erro", async () => {
    expect(await baixarAlvo(paraUma({ data: null, error: null }), "ana")).toBe(null);
  });

  it("alvo zero, negativo ou ilegível não vira barra dividindo por zero", async () => {
    for (const alvo of [0, -3, "muitos", null]) {
      expect(await baixarAlvo(paraUma({ data: { alvo }, error: null }), "ana")).toBe(null);
    }
  });

  it("erro do servidor estoura, e não vira alvo nulo silencioso", async () => {
    const t = paraUma({ data: null, error: { code: "42501", message: "negado" } });
    await expect(baixarAlvo(t, "ana")).rejects.toMatchObject({ code: "42501" });
  });
});
