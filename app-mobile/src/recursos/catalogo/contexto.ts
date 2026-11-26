import { banco } from "@/dados/banco";
import { obterCliente } from "@/dados/supabase";
import type { Ambiente } from "@/recursos/catalogo/buscar";
import { criarCacheDeBusca, type CacheDeBusca } from "@/recursos/catalogo/cache";
import type { AmbienteDaContagem } from "@/recursos/catalogo/contagem";

let cache: CacheDeBusca | null = null;
let preparado: Promise<CacheDeBusca> | null = null;

async function montar(): Promise<CacheDeBusca> {
  const novo = criarCacheDeBusca(banco);
  await novo.preparar();
  cache = novo;
  return novo;
}

// Uma falha ao montar não pode virar promessa rejeitada eterna, e também não
// pode tirar a busca do ar: quem chama trata cache ausente como "não achei".
export async function obterCacheDeBusca(): Promise<CacheDeBusca> {
  if (cache) return cache;
  if (!preparado) {
    preparado = montar().catch((erro: unknown) => {
      preparado = null;
      throw erro;
    });
  }
  return preparado;
}

export function esquecerCacheDeBusca(): void {
  cache = null;
  preparado = null;
}

// A chave do TMDB mora na Edge Function, e não aqui. O app só sabe o nome da
// função e o que mandar no corpo.
export async function ambienteDoCatalogo(): Promise<Ambiente> {
  const cliente = obterCliente();
  const base: Ambiente = {
    async invocar(nome, corpo) {
      return cliente.functions.invoke(nome, { body: corpo });
    },
  };

  try {
    return { ...base, cache: await obterCacheDeBusca() };
  } catch {
    // Sem cache a busca funciona igual, só mais caro. Não é motivo para
    // deixar a pessoa sem sugestão nenhuma.
    return base;
  }
}

// ---------- o ambiente da conferida (Passo 9f, ADR 0032) ----------
// O mesmo invocador, e a leitura do catálogo compartilhado
// (`busca_em_cache`, só leitura). Quatro segundos: o catálogo é atalho, e
// atalho lento é pior que ir direto às fontes.
const ESPERA_DO_CATALOGO_MS = 4_000;

export function ambienteDaContagem(): AmbienteDaContagem {
  const cliente = obterCliente();
  return {
    invocar: (nome, corpo) => cliente.functions.invoke(nome, { body: corpo }),
    async lerCatalogo(termo, tipo) {
      let relogio: ReturnType<typeof setTimeout> | undefined;
      try {
        const demorou = new Promise<null>((r) => {
          relogio = setTimeout(() => r(null), ESPERA_DO_CATALOGO_MS);
        });
        const r = await Promise.race([
          cliente.rpc("busca_em_cache", { p_termo: termo, p_tipo: tipo }),
          demorou,
        ]);
        if (!r || r.error) return [];
        return Array.isArray(r.data) ? (r.data as unknown[]) : [];
      } finally {
        clearTimeout(relogio);
      }
    },
  };
}
