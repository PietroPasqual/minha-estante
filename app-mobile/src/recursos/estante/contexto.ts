import * as Crypto from "expo-crypto";

import { banco } from "@/dados/banco";
import { obterCliente } from "@/dados/supabase";
import { marcarTodasAsNotas } from "@/recursos/estante/notasEmLote";
import { criarRepositorio, type Repositorio } from "@/recursos/estante/repositorio";
import { obterFila } from "@/sync/contexto";

let instancia: Repositorio | null = null;
let preparado: Promise<Repositorio> | null = null;

// ---------- a fila vem antes ----------
// O repositório grava na estante e enfileira na mesma transação, então a
// tabela da fila já tem de existir quando a primeira gravação acontecer.
// Pedir a fila aqui garante a ordem sem espalhar `preparar()` pelas telas.
async function montar(): Promise<Repositorio> {
  const fila = await obterFila();
  // UUID porque é o que o banco aceita como id (ver nucleo/ids.ts). O
  // `expo-crypto` já é dependência: é ele que dá o id de cada processo de
  // sincronização.
  const repo = criarRepositorio(banco, fila, Date.now, () => Crypto.randomUUID());
  await repo.preparar();
  instancia = repo;
  return repo;
}

// Uma falha ao montar não pode virar uma promessa rejeitada eterna: sem
// limpar, a segunda chamada devolveria o mesmo erro sem nem tentar de novo.
export async function obterRepositorio(): Promise<Repositorio> {
  if (instancia) return instancia;
  if (!preparado) {
    preparado = montar().catch((erro: unknown) => {
      preparado = null;
      throw erro;
    });
  }
  return preparado;
}

export function esquecerRepositorio(): void {
  instancia = null;
  preparado = null;
}

// ---------- as anotações em lote, com as peças de verdade (Passo 12e) ----------
// O `update` volta só `obra_id` — o texto nunca vem junto (regra 7). O dono
// da trava é um id novo por lote: diferente do da sincronização, para os
// dois nunca se confundirem.
export async function marcarTodasAsNotasDaConta(userId: string, publica: boolean) {
  const [fila, repo] = await Promise.all([obterFila(), obterRepositorio()]);
  const cliente = obterCliente();
  return marcarTodasAsNotas(
    {
      fonte: {
        marcar: async (u, p) =>
          (await cliente
            .from("obras_notas")
            .update({ publica: p })
            .eq("user_id", u)
            .eq("publica", !p)
            .select("obra_id")) as {
            data: unknown;
            error: { code?: string; message?: string } | null;
          },
      },
      fila,
      marcarNoAparelho: (u, p) => repo.marcarNotas(u, p),
      processo: `notas-em-lote:${Crypto.randomUUID()}`,
    },
    userId,
    publica
  );
}
