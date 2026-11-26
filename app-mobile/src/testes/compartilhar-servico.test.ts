import {
  FalhaDoLink,
  definirEstantePublica,
  girarLink,
  lerEstantePublica,
  type FonteDoLink,
  type LinhaDoLink,
  type Resposta,
} from "@/recursos/compartilhar/estantePublica";
import { compartilharLink } from "@/recursos/compartilhar/folha";

// ---------- o link da estante pública no servidor (ADR 0036) ----------
const TOKEN = "0f8e7d6c-5b4a-4321-9876-0123456789ab";
const NOVO = "11111111-2222-4333-8444-555555555555";

// Um `perfis_share` de mentira, com a semântica do upsert do PostgREST:
// a linha nasce com os padrões do banco e, dali em diante, só a coluna
// mandada muda.
function fonteDeMentira(inicial: { share_id: string; share_enabled: boolean } | null) {
  let linha = inicial ? { user_id: "ana", ...inicial } : null;
  const gravadas: LinhaDoLink[] = [];
  const colunasPedidas: string[] = [];
  let erro: Resposta["error"] = null;
  let resposta: ((l: typeof linha) => unknown) | null = null;
  const fonte: FonteDoLink = {
    async ler(userId, colunas) {
      colunasPedidas.push(colunas);
      if (erro) return { data: null, error: erro };
      return { data: linha && linha.user_id === userId ? linha : null, error: null };
    },
    async gravar(nova, colunas) {
      colunasPedidas.push(colunas);
      gravadas.push(nova);
      if (erro) return { data: null, error: erro };
      linha = {
        user_id: nova.user_id,
        share_id: nova.share_id ?? linha?.share_id ?? TOKEN,
        share_enabled: nova.share_enabled ?? linha?.share_enabled ?? false,
      };
      return { data: resposta ? resposta(linha) : linha, error: null };
    },
  };
  return {
    fonte,
    gravadas,
    colunasPedidas,
    falhar: (e: Resposta["error"]) => void (erro = e),
    responder: (r: (l: typeof linha) => unknown) => void (resposta = r),
  };
}

describe("ler", () => {
  it("as três colunas por extenso, e nunca `*`", async () => {
    const f = fonteDeMentira({ share_id: TOKEN, share_enabled: true });
    expect(await lerEstantePublica(f.fonte, "ana")).toEqual({ shareId: TOKEN, ligada: true });
    expect(f.colunasPedidas).toEqual(["user_id,share_id,share_enabled"]);
  });

  it("conta sem linha: desligada, sem link", async () => {
    const f = fonteDeMentira(null);
    expect(await lerEstantePublica(f.fonte, "ana")).toEqual({ shareId: null, ligada: false });
  });

  it("erro é erro, e não 'conta sem linha' (o defeito que a web corrigiu)", async () => {
    const f = fonteDeMentira({ share_id: TOKEN, share_enabled: true });
    f.falhar({ code: "", message: "Network request failed" });
    await expect(lerEstantePublica(f.fonte, "ana")).rejects.toBeInstanceOf(FalhaDoLink);
  });
});

describe("ligar e desligar", () => {
  it("manda o estado querido, e só ele", async () => {
    const f = fonteDeMentira({ share_id: TOKEN, share_enabled: false });
    expect(await definirEstantePublica(f.fonte, "ana", true)).toEqual({
      shareId: TOKEN,
      ligada: true,
    });
    expect(f.gravadas).toEqual([{ user_id: "ana", share_enabled: true }]);
    // tocar de novo não inverte
    expect(await definirEstantePublica(f.fonte, "ana", true)).toEqual({
      shareId: TOKEN,
      ligada: true,
    });
    expect(await definirEstantePublica(f.fonte, "ana", false)).toEqual({
      shareId: TOKEN,
      ligada: false,
    });
  });

  it("desligar não troca o link: religar devolve o MESMO endereço", async () => {
    const f = fonteDeMentira({ share_id: TOKEN, share_enabled: true });
    await definirEstantePublica(f.fonte, "ana", false);
    expect((await definirEstantePublica(f.fonte, "ana", true)).shareId).toBe(TOKEN);
  });

  it("a conta sem linha ganha uma, com o token que o banco sorteia", async () => {
    const f = fonteDeMentira(null);
    expect(await definirEstantePublica(f.fonte, "ana", true)).toEqual({
      shareId: TOKEN,
      ligada: true,
    });
    expect(f.gravadas[0]).not.toHaveProperty("share_id");
  });

  it("resposta que não confirma o pedido é falha", async () => {
    const f = fonteDeMentira({ share_id: TOKEN, share_enabled: false });
    f.responder((l) => ({ ...l, share_enabled: false }));
    await expect(definirEstantePublica(f.fonte, "ana", true)).rejects.toThrow(/não confirmou/);
    f.responder(() => null);
    await expect(definirEstantePublica(f.fonte, "ana", false)).rejects.toThrow(/não confirmou/);
  });

  it("o erro sobe sem o `details` — numa colisão ele traz o token", async () => {
    const f = fonteDeMentira({ share_id: TOKEN, share_enabled: false });
    const bruto = {
      code: "23505",
      message: 'duplicate key value violates unique constraint "perfis_share_share_id_key"',
      details: `Key (share_id)=(${TOKEN}) already exists.`,
    };
    f.falhar(bruto);
    const erro = await definirEstantePublica(f.fonte, "ana", true).catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(FalhaDoLink);
    expect((erro as FalhaDoLink).codigo).toBe("23505");
    expect(JSON.stringify(erro)).not.toContain(TOKEN);
    expect(String((erro as Error).message)).not.toContain(TOKEN);
    expect(erro).not.toHaveProperty("details");
  });

  it("erro sem código nem mensagem ainda é FalhaDoLink", async () => {
    const f = fonteDeMentira(null);
    f.falhar({});
    const erro = (await lerEstantePublica(f.fonte, "ana").catch((e: unknown) => e)) as FalhaDoLink;
    expect(erro.codigo).toBe("");
    expect(erro.message).toBe("");
    expect(erro.name).toBe("FalhaDoLink");
  });
});

describe("gerar um link novo", () => {
  it("manda só o token novo, e a resposta tem de trazê-lo de volta", async () => {
    const f = fonteDeMentira({ share_id: TOKEN, share_enabled: true });
    expect(await girarLink(f.fonte, "ana", NOVO)).toEqual({ shareId: NOVO, ligada: true });
    expect(f.gravadas).toEqual([{ user_id: "ana", share_id: NOVO }]);
  });

  it("girar com a estante desligada não a liga (a web inverteu um teste por isso)", async () => {
    const f = fonteDeMentira({ share_id: TOKEN, share_enabled: false });
    expect(await girarLink(f.fonte, "ana", NOVO)).toEqual({ shareId: NOVO, ligada: false });
  });

  it("id que não é uuid nem sai do aparelho", async () => {
    const f = fonteDeMentira({ share_id: TOKEN, share_enabled: true });
    await expect(girarLink(f.fonte, "ana", "abc")).rejects.toThrow(/uuid/);
    expect(f.gravadas).toEqual([]);
  });

  it("resposta com outro token é falha: a tela mostraria um link morto", async () => {
    const f = fonteDeMentira({ share_id: TOKEN, share_enabled: true });
    f.responder((l) => ({ ...l, share_id: TOKEN }));
    await expect(girarLink(f.fonte, "ana", NOVO)).rejects.toThrow(/link novo/);
    f.falhar({ code: "42501", message: "permission denied" });
    await expect(girarLink(f.fonte, "ana", NOVO)).rejects.toThrow("permission denied");
  });
});

describe("a folha do sistema", () => {
  const link = `https://estanty.com.br/?share=${TOKEN}`;

  it("abre com o conteúdo da plataforma e devolve o que a pessoa fez", async () => {
    const abrir = jest.fn(async () => ({ action: "dismissedAction" }));
    expect(await compartilharLink(link, abrir, "ios")).toBe("cancelado");
    expect(abrir).toHaveBeenCalledWith(
      { message: "Minha estante no Estanty", url: link },
      { subject: "Estanty" }
    );
    abrir.mockResolvedValueOnce({ action: "sharedAction" });
    expect(await compartilharLink(link, abrir, "android")).toBe("compartilhado");
    expect(abrir).toHaveBeenLastCalledWith(
      { title: "Estanty", message: `Minha estante no Estanty\n${link}` },
      { dialogTitle: "Estanty" }
    );
  });

  it("a folha que não abre é 'falhou', e não estoura", async () => {
    const abrir = jest.fn(async () => {
      throw new Error("sem atividade");
    });
    expect(await compartilharLink(link, abrir, "android")).toBe("falhou");
  });

  it("o padrão é o Share do React Native", async () => {
    const { Share } = jest.requireActual<typeof import("react-native")>("react-native");
    const espiao = jest.spyOn(Share, "share").mockResolvedValue({ action: "sharedAction" });
    expect(await compartilharLink(link)).toBe("compartilhado");
    expect(espiao).toHaveBeenCalledTimes(1);
    espiao.mockRestore();
  });
});

// ---------- a ligação com o cliente de verdade ----------
// Onde um nome de tabela ou de chave errado passaria sem nenhum outro teste
// ver: a `FonteDoLink` de mentira acima não fala com o Supabase.
const mockChamadas: unknown[][] = [];
jest.mock("@/dados/supabase", () => {
  const consulta = {
    select: (...a: unknown[]) => (mockChamadas.push(["select", ...a]), consulta),
    eq: (...a: unknown[]) => (mockChamadas.push(["eq", ...a]), consulta),
    upsert: (...a: unknown[]) => (mockChamadas.push(["upsert", ...a]), consulta),
    maybeSingle: async () => (mockChamadas.push(["maybeSingle"]), { data: null, error: null }),
  };
  return {
    obterCliente: () => ({
      from: (t: string) => (mockChamadas.push(["from", t]), consulta),
    }),
  };
});

describe("a fonte de verdade", () => {
  beforeEach(() => void (mockChamadas.length = 0));

  it("lê a própria linha de `perfis_share` com as colunas pedidas", async () => {
    const { fonteDoLink } = jest.requireActual<typeof import("@/recursos/compartilhar/contexto")>(
      "@/recursos/compartilhar/contexto"
    );
    await fonteDoLink().ler("ana", "user_id,share_id,share_enabled");
    expect(mockChamadas).toEqual([
      ["from", "perfis_share"],
      ["select", "user_id,share_id,share_enabled"],
      ["eq", "user_id", "ana"],
      ["maybeSingle"],
    ]);
  });

  it("grava por upsert na chave `user_id` e devolve as colunas pedidas", async () => {
    const { fonteDoLink } = jest.requireActual<typeof import("@/recursos/compartilhar/contexto")>(
      "@/recursos/compartilhar/contexto"
    );
    await fonteDoLink().gravar({ user_id: "ana", share_enabled: true }, "user_id,share_id");
    expect(mockChamadas).toEqual([
      ["from", "perfis_share"],
      ["upsert", { user_id: "ana", share_enabled: true }, { onConflict: "user_id" }],
      ["select", "user_id,share_id"],
      ["maybeSingle"],
    ]);
  });
});
