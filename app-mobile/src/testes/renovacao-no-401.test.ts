import { JANELA_MS, criarFetchQueRenova, lerCarga } from "@/dados/sessaoRecusada";
import { renovarSessao } from "@/dados/supabase";
import vetores from "@/nucleo/vetores/sessao.json";

// ---------- o porte faz o que a web faz, cenário por cenário ----------
// Os rastros esperados foram produzidos rodando a implementação da WEB
// (vetores/gerar-sessao.mjs). Este executor é a cópia do de lá: monta os
// tokens a partir dos descritores, simula servidor e relógio, e devolve o
// rastro em descritores.

type Pedido = {
  grupo: number;
  em: number;
  token: string | null;
  url: string;
  corpo?: string;
  endereco?: string;
};
type Cenario = {
  nome: string;
  validos: string[];
  renovacoes: (string | null)[];
  pedidos: Pedido[];
  esperado: { pedidos: { enviados: (string | null)[]; status: number }[]; renovadas: number };
};

const b64url = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
function fazerToken(descritor: string): string {
  if (descritor === "publicavel") return "sb_publishable_de_teste";
  if (descritor === "anon") return `${b64url({ alg: "ES256" })}.${b64url({ role: "anon" })}.x`;
  const carga = {
    sub: `conta-${descritor[0]}`,
    role: "authenticated",
    n: Number(descritor.slice(1)),
  };
  return `${b64url({ alg: "ES256" })}.${b64url(carga)}.x`;
}

async function rodar(cenario: Cenario) {
  const tokens = new Map<string, string>();
  const tk = (d: string | null) => {
    if (d === null) return null;
    if (!tokens.has(d)) tokens.set(d, fazerToken(d));
    return tokens.get(d) as string;
  };
  const descritorDe = (t: string | null) => {
    for (const [d, s] of tokens) if (s === t) return d;
    return t === null ? null : "?";
  };
  const validos = new Set(cenario.validos.map(tk));
  const renovacoes = [...cenario.renovacoes];
  let renovadas = 0;
  let agora = 0;
  const enviados: (string | null)[][] = cenario.pedidos.map(() => []);

  const base = async (_input: RequestInfo | URL, init?: RequestInit) => {
    const h = new Headers(init && init.headers);
    const i = Number(h.get("x-pedido"));
    const auth = h.get("Authorization");
    const token = auth && auth.startsWith("Bearer ") ? auth.slice(7) : null;
    enviados[i]?.push(descritorDe(token));
    return { status: validos.has(token) ? 200 : 401 } as Response;
  };
  const renovar = async () => {
    renovadas += 1;
    const r = renovacoes.shift();
    if (r === "erro") throw new Error("a renovação falhou");
    return r === undefined || r === null ? null : tk(r);
  };
  const f = criarFetchQueRenova({ renovar, base, agora: () => agora });

  const status: number[] = [];
  const grupos = [...new Set(cenario.pedidos.map((x) => x.grupo))];
  for (const g of grupos) {
    const doGrupo = cenario.pedidos.map((x, i) => [x, i] as const).filter(([x]) => x.grupo === g);
    agora = doGrupo[0]?.[0].em ?? 0;
    const res = await Promise.all(
      doGrupo.map(([x, i]) => {
        const headers: Record<string, string> = { "x-pedido": String(i) };
        if (x.token !== null) headers.Authorization = `Bearer ${tk(x.token)}`;
        const corpo =
          x.corpo === "stream" ? new ReadableStream() : x.corpo === "texto" ? '{"a":1}' : undefined;
        const init: RequestInit = {
          method: corpo ? "POST" : "GET",
          headers,
          ...(corpo ? { body: corpo } : {}),
        };
        const url = `https://exemplo.supabase.co${x.url}`;
        return f(x.endereco === "request" ? new Request(url) : url, init);
      })
    );
    doGrupo.forEach(([, i], k) => (status[i] = res[k]?.status ?? 0));
  }
  return { pedidos: enviados.map((e, i) => ({ enviados: e, status: status[i] })), renovadas };
}

describe("a renovação no 401 bate com a da web", () => {
  it("a janela é a mesma", () => {
    expect(JANELA_MS).toBe(vetores.janela_ms);
  });

  it.each((vetores.cenarios as Cenario[]).map((c) => [c.nome, c] as const))("%s", async (_, c) => {
    expect(await rodar(c)).toEqual(c.esperado);
  });
});

describe("a carga do JWT", () => {
  it("lê base64url com acento, como um JWT de verdade", () => {
    const carga = Buffer.from(JSON.stringify({ sub: "u1", nome: "Joãozinho" })).toString(
      "base64url"
    );
    expect(lerCarga(`h.${carga}.s`)).toEqual({ sub: "u1", nome: "Joãozinho" });
  });

  it("o que não é JWT não vira carga", () => {
    expect(lerCarga("sb_publishable_x")).toBe(null);
    expect(lerCarga(null)).toBe(null);
    expect(lerCarga("a.!!!.c")).toBe(null);
  });
});

describe("a renovação que o cliente do app usa", () => {
  it("devolve o token da sessão renovada", async () => {
    const c = {
      auth: {
        refreshSession: async () => ({ data: { session: { access_token: "novo" } }, error: null }),
      },
    };
    expect(await renovarSessao(c)).toBe("novo");
  });

  it("erro ou sessão vazia devolvem nada, e o 401 fica como veio", async () => {
    const comErro = {
      auth: {
        refreshSession: async () => ({ data: { session: { access_token: "x" } }, error: "falhou" }),
      },
    };
    const vazia = {
      auth: { refreshSession: async () => ({ data: { session: null }, error: null }) },
    };
    expect(await renovarSessao(comErro)).toBe(null);
    expect(await renovarSessao(vazia)).toBe(null);
  });
});
