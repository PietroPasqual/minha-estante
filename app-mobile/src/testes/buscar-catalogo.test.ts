import {
  QUANTAS_SUGESTOES,
  buscarComPrazo,
  buscarSugestoes,
  fonteDe,
  porteiroOpenLibrary,
  type Ambiente,
} from "@/recursos/catalogo/buscar";
import { NOMES_DE_TIPO } from "@/nucleo/tipos";

type Chamada = { nome: string; corpo: Record<string, unknown> };

function ambiente(
  resposta: { data?: unknown; error?: unknown } | (() => never) = { data: null, error: null }
): Ambiente & { chamadas: Chamada[] } {
  const chamadas: Chamada[] = [];
  return {
    chamadas,
    async invocar(nome, corpo) {
      chamadas.push({ nome, corpo });
      if (typeof resposta === "function") resposta();
      const r = resposta as { data?: unknown; error?: unknown };
      return { data: r.data ?? null, error: r.error ?? null };
    },
  };
}

const resposta = (corpo: unknown, status = 200, cabecalhos: Record<string, string> = {}) =>
  ({
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (k: string) => cabecalhos[k] ?? null },
    json: async () => corpo,
  }) as unknown as Response;

const UMA_SERIE = {
  resultados: [
    { id: 1396, name: "Breaking Bad", poster_path: "/a.jpg", first_air_date: "2008-01-20" },
  ],
};

const UM_LIVRO = {
  docs: [{ key: "/works/OL1W", title: "Duna", number_of_pages_median: 412, cover_i: 9 }],
};

beforeEach(() => porteiroOpenLibrary.liberar());

// ---------- a chave do TMDB não pode aparecer no app ----------
// Série, dorama e filme passam pela Edge Function; livro vai direto,
// porque a Open Library é aberta e não pede chave.
describe("de onde vem cada tipo", () => {
  it.each([
    ["serie", "tmdb"],
    ["dorama", "tmdb"],
    ["filme", "tmdb"],
    ["livro", "openlibrary"],
    ["manga", "nenhuma"],
    ["anime", "nenhuma"],
  ])("%s vem de %s", (tipo, fonte) => {
    expect(fonteDe(tipo as (typeof NOMES_DE_TIPO)[number])).toBe(fonte);
  });

  it("todo tipo do app tem uma resposta, nem que seja 'nenhuma'", () => {
    expect(NOMES_DE_TIPO.map(fonteDe).filter(Boolean)).toHaveLength(NOMES_DE_TIPO.length);
  });
});

describe("a busca pelo TMDB", () => {
  it("chama a função pelo nome, com o termo e o tipo no corpo", async () => {
    const a = ambiente({ data: UMA_SERIE });
    await buscarSugestoes("  breaking bad  ", "serie", a);

    expect(a.chamadas).toEqual([
      { nome: "buscar-tmdb", corpo: { nome: "breaking bad", tipo: "serie" } },
    ]);
  });

  it("devolve as sugestões lidas da resposta", async () => {
    const achadas = await buscarSugestoes("bb", "serie", ambiente({ data: UMA_SERIE }));
    expect(achadas.map((s) => s.titulo)).toEqual(["Breaking Bad"]);
    expect(achadas[0]?.capa).toContain("image.tmdb.org");
  });

  // ---------- nenhum destes é erro ----------
  // Tratar "sem chave" como falha faria a pessoa tentar de novo contra uma
  // configuração que nunca vai mudar sozinha.
  it.each([
    ["fonte não configurada", { semChave: true }],
    ["cota estourada", { limite: true }],
    ["busca sem resultado", { vazio: true }],
    ["erro da função", { erro: "qualquer" }],
  ])("%s vira lista vazia, e não exceção", async (_nome, corpo) => {
    await expect(buscarSugestoes("x y", "serie", ambiente({ data: corpo }))).resolves.toEqual([]);
  });

  it("função ausente ou fora do ar não derruba a tela", async () => {
    const quebrada = ambiente(() => {
      throw new Error("function not found");
    });
    await expect(buscarSugestoes("x y", "filme", quebrada)).resolves.toEqual([]);
  });

  it("erro devolvido pelo cliente também vira lista vazia", async () => {
    await expect(
      buscarSugestoes("x y", "serie", ambiente({ data: null, error: { message: "rede" } }))
    ).resolves.toEqual([]);
  });
});

describe("a busca pela Open Library", () => {
  it("vai direto, pedindo só os campos que o app usa", async () => {
    let pedida = "";
    const a: Ambiente = {
      ...ambiente(),
      buscar: async (url) => {
        pedida = String(url);
        return resposta(UM_LIVRO);
      },
    };
    const achadas = await buscarSugestoes("duna", "livro", a);

    expect(pedida).toContain("openlibrary.org/search.json");
    expect(pedida).toContain("q=duna");
    expect(pedida).toContain(`limit=${QUANTAS_SUGESTOES}`);
    expect(pedida).toContain("number_of_pages_median");
    expect(pedida).not.toContain("*");
    expect(achadas.map((s) => s.titulo)).toEqual(["Duna"]);
  });

  it("o termo é escapado — um & no nome não vira outro parâmetro", async () => {
    let pedida = "";
    const a: Ambiente = {
      ...ambiente(),
      buscar: async (url) => {
        pedida = String(url);
        return resposta({ docs: [] });
      },
    };
    await buscarSugestoes("tom & jerry", "livro", a);
    expect(pedida).toContain("q=tom%20%26%20jerry");
  });

  // ---------- um 429 não é "não achei nada" ----------
  // Sem o porteiro, a pessoa apaga uma letra, digita de novo, e cada
  // tentativa empurra o limite mais para a frente.
  it("um 429 fecha a porta pelo tempo que o servidor pediu", async () => {
    let idas = 0;
    const a: Ambiente = {
      ...ambiente(),
      agora: () => 1_000_000,
      buscar: async () => {
        idas += 1;
        return resposta(null, 429, { "Retry-After": "120" });
      },
    };

    expect(await buscarSugestoes("duna", "livro", a)).toEqual([]);
    expect(idas).toBe(1);

    expect(await buscarSugestoes("duna", "livro", a)).toEqual([]);
    expect(idas).toBe(1);
    expect(porteiroOpenLibrary.espera(1_000_000)).toBe(120);
  });

  it("passado o tempo, a porta reabre", async () => {
    let agora = 1_000_000;
    let idas = 0;
    const a: Ambiente = {
      ...ambiente(),
      agora: () => agora,
      buscar: async () => {
        idas += 1;
        return idas === 1 ? resposta(null, 429, { "Retry-After": "60" }) : resposta(UM_LIVRO);
      },
    };

    await buscarSugestoes("duna", "livro", a);
    agora += 61_000;
    expect((await buscarSugestoes("duna", "livro", a)).map((s) => s.titulo)).toEqual(["Duna"]);
  });

  it("resposta ruim ou rede caída vira lista vazia", async () => {
    const comErro: Ambiente = {
      ...ambiente(),
      buscar: async () => {
        throw new TypeError("Network request failed");
      },
    };
    await expect(buscarSugestoes("duna", "livro", comErro)).resolves.toEqual([]);

    const com500: Ambiente = { ...ambiente(), buscar: async () => resposta(null, 500) };
    await expect(buscarSugestoes("duna", "livro", com500)).resolves.toEqual([]);
  });
});

describe("o que nem sai do app", () => {
  it("termo curto demais não vira requisição", async () => {
    const a = ambiente({ data: UMA_SERIE });
    expect(await buscarSugestoes("a", "serie", a)).toEqual([]);
    expect(await buscarSugestoes("   ", "serie", a)).toEqual([]);
    expect(a.chamadas).toEqual([]);
  });

  it("mangá e anime ainda não têm fonte, e isso não é erro", async () => {
    const a = ambiente({ data: UMA_SERIE });
    expect(await buscarSugestoes("berserk", "manga", a)).toEqual([]);
    expect(a.chamadas).toEqual([]);
  });
});

// ---------- sem prazo, a tela nunca sai de "buscando…" ----------
describe("o prazo da requisição", () => {
  it("aborta quando o tempo passa", async () => {
    const buscar = ((_url: string, opcoes: RequestInit) =>
      new Promise<Response>((_resolver, rejeitar) => {
        opcoes.signal?.addEventListener("abort", () => rejeitar(new Error("abortado")));
      })) as unknown as typeof fetch;

    await expect(buscarComPrazo("https://exemplo", 10, {}, buscar)).rejects.toThrow("abortado");
  });

  it("resposta rápida não é abortada", async () => {
    const buscar = (async () => resposta({ ok: 1 })) as unknown as typeof fetch;
    await expect(buscarComPrazo("https://exemplo", 1000, {}, buscar)).resolves.toBeTruthy();
  });
});
