import { obterCliente } from "@/dados/supabase";
import type { FonteDoLink, Resposta } from "@/recursos/compartilhar/estantePublica";

// O cliente de verdade atrás da `FonteDoLink`. A sessão é a do cliente, e
// a RLS de `perfis_share` só deixa a pessoa ver e mudar a própria linha.
export function fonteDoLink(): FonteDoLink {
  const cliente = obterCliente();
  return {
    ler: async (userId, colunas) =>
      (await cliente
        .from("perfis_share")
        .select(colunas)
        .eq("user_id", userId)
        .maybeSingle()) as Resposta,
    gravar: async (linha, colunas) =>
      (await cliente
        .from("perfis_share")
        .upsert(linha, { onConflict: "user_id" })
        .select(colunas)
        .maybeSingle()) as Resposta,
  };
}
