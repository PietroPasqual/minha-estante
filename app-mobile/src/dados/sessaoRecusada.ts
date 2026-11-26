// ---------- o token que o aparelho acha válido e o servidor recusa ----------
// Porte de `app-react/src/lib/sessaoRecusada.js`, conferido cenário por
// cenário contra a implementação da web (vetores/sessao.json, gerado por
// vetores/gerar-sessao.mjs; ADR 0007).
//
// O supabase-js decide sozinho quando renovar a sessão, pelo RELÓGIO DO
// APARELHO. Com o relógio atrasado, o token já venceu no servidor e continua
// "valendo" no aparelho: todo pedido volta 401 e nada se renova. Foi o que
// aconteceu na web em 24/09, com um relógio 22 h atrasado. No celular é menos
// comum — a hora costuma vir da rede —, mas a fila do app tem uma razão a
// mais para não deixar passar: sem renovar, cada operação gastaria as sete
// tentativas e iria para a quarentena por causa de um relógio.
//
// A regra: um 401 num pedido com token DE USUÁRIO renova a sessão uma vez
// (`refreshSession` pergunta ao servidor, sem olhar o relógio) e repete o
// pedido com o token novo. Vários 401 juntos esperam a MESMA renovação; o
// token recém-renovado que volta 401 não renova de novo; e o token novo só
// vale para quem levava o recusado — nunca para um pedido de outra conta.

export const JANELA_MS = 60 * 1000;

type Carga = Record<string, unknown>;

export function lerCarga(token: string | null | undefined): Carga | null {
  try {
    const meio = String(token || "").split(".")[1];
    if (!meio) return null;
    const b64 = meio.replace(/-/g, "+").replace(/_/g, "/");
    const texto = decodeURIComponent(
      Array.from(atob(b64.padEnd(b64.length + ((4 - (b64.length % 4)) % 4), "=")))
        .map((c) => "%" + c.charCodeAt(0).toString(16).padStart(2, "0"))
        .join("")
    );
    const carga: unknown = JSON.parse(texto);
    return carga && typeof carga === "object" ? (carga as Carga) : null;
  } catch {
    return null;
  }
}

function tokenDoPedido(init: RequestInit | undefined): string | null {
  try {
    const valor = new Headers(init && init.headers).get("Authorization") || "";
    return valor.startsWith("Bearer ") ? valor.slice(7) : null;
  } catch {
    return null;
  }
}

// A chave pública antiga também é um JWT, com `role: "anon"`; a nova
// (`sb_publishable_…`) nem JWT é. Só o token de uma sessão tem `sub`.
const deUsuario = (token: string | null): boolean => {
  const carga = lerCarga(token);
  return !!(carga && carga.sub && carga.role !== "anon");
};

// No Hermes não há `ReadableStream`: lá todo corpo pode ir de novo.
const podeRepetir = (init: RequestInit | undefined): boolean => {
  const corpo = init && init.body;
  return !(typeof ReadableStream !== "undefined" && corpo instanceof ReadableStream);
};

const enderecoDe = (input: RequestInfo | URL): string | null => {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.href;
  return null; // um Request já montado não é repetido
};

type Fetch = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

export function criarFetchQueRenova({
  renovar,
  base = (input, init) => globalThis.fetch(input, init),
  agora = () => Date.now(),
}: {
  renovar: () => Promise<string | null>;
  base?: Fetch;
  agora?: () => number;
}): Fetch {
  let emVoo: Promise<string | null> | null = null;
  // A última troca: QUAL token foi recusado e o que entrou no lugar dele.
  // O novo só serve a quem levava o recusado.
  let ultima: { recusado: string; novo: string; em: number } | null = null;

  const renovarUmaVez = (recusado: string): Promise<string | null> => {
    if (!emVoo) {
      emVoo = Promise.resolve()
        .then(renovar)
        .catch(() => null)
        .then((novo) => {
          if (novo) ultima = { recusado, novo, em: agora() };
          return novo;
        })
        .finally(() => {
          emVoo = null;
        });
    }
    return emVoo;
  };

  return async function fetchQueRenova(input, init) {
    const res = await base(input, init);
    if (res.status !== 401) return res;

    const endereco = enderecoDe(input);
    if (!endereco || endereco.includes("/auth/v1/")) return res;
    const token = tokenDoPedido(init);
    if (!token || !deUsuario(token) || !podeRepetir(init)) return res;

    const recente = ultima && agora() - ultima.em < JANELA_MS ? ultima : null;
    // Já foi com o token de uma renovação de agora há pouco, e mesmo assim
    // voltou 401: não é validade, e renovar de novo seria laço.
    if (recente && token === recente.novo) return res;
    // Saiu com o MESMO token que outro pedido já trocou: usa a troca.
    const novo = recente && token === recente.recusado ? recente.novo : await renovarUmaVez(token);
    if (!novo || novo === token) return res;
    // A renovação é da sessão ATUAL do aparelho. Um pedido que saiu antes de
    // uma troca de conta volta 401 com o token da conta anterior: repeti-lo
    // com a sessão nova faria a ação de uma conta com a identidade da outra.
    if (lerCarga(novo)?.sub !== lerCarga(token)?.sub) return res;

    const headers = new Headers(init && init.headers);
    headers.set("Authorization", `Bearer ${novo}`);
    return base(input, { ...init, headers });
  };
}
