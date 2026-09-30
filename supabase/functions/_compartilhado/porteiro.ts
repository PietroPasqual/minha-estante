// ============================================================
//  O porteiro das funções de catálogo
//
//  As três funções de busca (TMDB, MangaUpdates, MangaDex) recebiam
//  qualquer método, qualquer tamanho de corpo, quantas vezes quisessem,
//  e devolviam o erro cru na resposta. Elas gastam cota de API paga e
//  falam com serviços de terceiros em nome do projeto.
//
//  Sem Deno e sem rede de propósito: é o que permite testar a regra.
// ============================================================

const json = (corpo: unknown, status: number, cors: Record<string, string>) =>
  new Response(JSON.stringify(corpo), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });

// ---------- método ----------
// `req.method === "GET" ? ... : await req.json()` mandava PUT, DELETE e
// PATCH para o ramo do POST. Não era exploração de nada, mas uma função
// que aceita verbo que não existe é uma função que ninguém consegue
// raciocinar sobre.
export function recusarMetodo(
  req: Request,
  permitidos: string[],
  cors: Record<string, string>
): Response | null {
  if (permitidos.includes(req.method)) return null;
  return json({ erro: "método não suportado" }, 405, {
    ...cors,
    Allow: permitidos.join(", "),
  });
}

// ---------- quem está chamando ----------
// O `sub` do JWT quando há sessão; o IP quando não há. Nunca o corpo da
// requisição, que quem chama escolhe.
export function identificarChamador(req: Request): string {
  const auth = req.headers.get("authorization") || "";
  const token = auth.replace(/^Bearer\s+/i, "");
  const sub = subDoToken(token);
  if (sub) return `u:${sub}`;
  // O primeiro da lista é o cliente; o resto são os proxies pelo
  // caminho, e eles são forjáveis.
  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim();
  return ip ? `ip:${ip}` : "anonimo";
}

/** O `sub` do JWT, sem verificar assinatura — quem verifica é o gateway. */
export function subDoToken(token: string): string | null {
  const partes = String(token || "").split(".");
  if (partes.length !== 3) return null;
  try {
    const base = partes[1].replace(/-/g, "+").replace(/_/g, "/");
    const corpo = JSON.parse(atob(base.padEnd(Math.ceil(base.length / 4) * 4, "=")));
    return typeof corpo?.sub === "string" && corpo.sub ? corpo.sub : null;
  } catch {
    return null;
  }
}

// ---------- limite de chamadas ----------
// Janela fixa, na memória do isolate. É best-effort de propósito, e o
// comentário existe para ninguém achar que é mais do que é: o Supabase
// pode ter vários isolates no ar, então o teto real é por isolate. Serve
// para o caso que importa — um laço acidental ou um script apontado para
// a função — e não para um atacante distribuído.
export function criarLimite({ janelaMs, maximo }: { janelaMs: number; maximo: number }) {
  const visto = new Map<string, { desde: number; n: number }>();
  return function permitir(chave: string, agora = Date.now()): boolean {
    // Faxina preguiçosa: sem ela o mapa cresce para sempre num processo
    // que pode viver horas.
    if (visto.size > 5000) {
      for (const [k, v] of visto) if (agora - v.desde > janelaMs) visto.delete(k);
    }
    const atual = visto.get(chave);
    if (!atual || agora - atual.desde > janelaMs) {
      visto.set(chave, { desde: agora, n: 1 });
      return true;
    }
    atual.n++;
    return atual.n <= maximo;
  };
}

export const recusarExcesso = (cors: Record<string, string>, janelaMs: number) =>
  json({ erro: "muitas buscas seguidas — espere um pouco" }, 429, {
    ...cors,
    "Retry-After": String(Math.ceil(janelaMs / 1000)),
  });

// ---------- tamanho da entrada ----------
// `await req.json()` lia o corpo inteiro, do tamanho que viesse. O termo
// de busca tem dezenas de caracteres; um corpo de megabytes é sempre
// alguém testando a função, não alguém procurando um mangá.
export const CORPO_MAX = 4096; // bytes

export async function lerCorpo(
  req: Request,
  max = CORPO_MAX
): Promise<{ dados: Record<string, unknown> } | { excedeu: true }> {
  const declarado = Number(req.headers.get("content-length") || 0);
  if (declarado > max) return { excedeu: true };
  // Limita os bytes durante a leitura, inclusive sem Content-Length.
  const leitor = req.body?.getReader();
  const decoder = new TextDecoder();
  let tamanho = 0;
  let texto = "";
  if (leitor) {
    try {
      for (;;) {
        const { done, value } = await leitor.read();
        if (done) break;
        tamanho += value.byteLength;
        if (tamanho > max) {
          void leitor.cancel().catch(() => {});
          return { excedeu: true };
        }
        texto += decoder.decode(value, { stream: true });
      }
      texto += decoder.decode();
    } finally {
      leitor.releaseLock();
    }
  }
  try {
    const dados = JSON.parse(texto || "{}");
    return { dados: dados && typeof dados === "object" ? dados : {} };
  } catch {
    return { dados: {} };
  }
}

export const TERMO_MAX = 120;

/** `null` quando o termo não serve. Corta em vez de recusar o que é só longo. */
export function termoDeBusca(valor: unknown, max = TERMO_MAX): string | null {
  if (typeof valor !== "string") return null;
  const limpo = valor.trim().slice(0, max);
  return limpo.length >= 3 ? limpo : null;
}

// ---------- respostas guardadas ----------
// Cada busca ia ao catálogo de novo, inclusive as repetidas — e elas são
// a maioria: a tela consulta enquanto a pessoa digita.
export function criarCache<T>({ ttlMs, maximo = 500 }: { ttlMs: number; maximo?: number }) {
  const guardado = new Map<string, { em: number; valor: T }>();
  return {
    ler(chave: string, agora = Date.now()): T | undefined {
      const achado = guardado.get(chave);
      if (!achado) return undefined;
      if (agora - achado.em > ttlMs) {
        guardado.delete(chave);
        return undefined;
      }
      return achado.valor;
    },
    gravar(chave: string, valor: T, agora = Date.now()) {
      // Mais velho primeiro: `Map` mantém a ordem de inserção.
      if (guardado.size >= maximo) {
        const maisVelha = guardado.keys().next().value;
        if (maisVelha !== undefined) guardado.delete(maisVelha);
      }
      guardado.set(chave, { em: agora, valor });
    },
    get tamanho() {
      return guardado.size;
    },
  };
}

// ---------- o erro que a resposta pode contar ----------
// `json({ erro: String(e) }, 500)` devolvia a mensagem crua da exceção —
// caminho de arquivo, nome de variável de ambiente, pedaço de URL com
// chave. Quem chamou não faz nada com isso; quem está sondando, faz.
export const erroInterno = (cors: Record<string, string>) =>
  json({ erro: "não foi possível consultar agora" }, 500, cors);

/** Falha do serviço de fora: diz que foi lá, sem repetir o que ele disse. */
export const erroDaFonte = (cors: Record<string, string>) =>
  json({ erro: "a fonte não respondeu" }, 502, cors);

export { json as resposta };
