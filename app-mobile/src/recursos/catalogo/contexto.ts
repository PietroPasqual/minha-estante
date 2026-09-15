import { banco } from "@/dados/banco";
import { obterCliente } from "@/dados/supabase";
import type { Ambiente } from "@/recursos/catalogo/buscar";
import { criarCacheDeBusca, type CacheDeBusca } from "@/recursos/catalogo/cache";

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
