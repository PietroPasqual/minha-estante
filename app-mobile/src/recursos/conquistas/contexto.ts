import { tabelasDoSupabase } from "@/dados/obras";
import { obterCliente } from "@/dados/supabase";
import { TAG_ARQUIVO } from "@/nucleo/filtros";
import type { Contagem, FonteDasContagens } from "@/recursos/conquistas/contagens";
import { baixarAlvo } from "@/recursos/leituras/baixar";

// O cliente de verdade atrás da `FonteDasContagens`. Contagem só de
// cabeçalho (`head: true`): nenhuma linha atravessa a rede, só o número. A
// RLS já limita cada tabela à própria conta; os filtros dizem o mesmo por
// extenso.
export function fonteDasContagens(): FonteDasContagens {
  const cliente = obterCliente();
  const contar = { count: "exact", head: true } as const;
  return {
    amigos: async (userId) =>
      (await cliente
        .from("amizades")
        .select("id", contar)
        .eq("status", "aceita")
        .or(`de.eq.${userId},para.eq.${userId}`)) as Contagem,
    grupos: async (userId) =>
      (await cliente
        .from("grupo_membros")
        .select("grupo_id", contar)
        .eq("user_id", userId)) as Contagem,
    // As arquivadas não contam, como no `useObrasAtivas` da web.
    importadas: async (userId) =>
      (await cliente
        .from("obras")
        .select("id", contar)
        .eq("user_id", userId)
        .not("compartilhada_de", "is", null)
        // `tags` nula é "sem tag", e não arquivada: sem o `is.null`, o
        // `not cs` do Postgres daria nulo e a obra sumiria da conta.
        .or(`tags.is.null,tags.not.cs.{${TAG_ARQUIVO}}`)) as Contagem,
    alvo: (userId) => baixarAlvo(tabelasDoSupabase(cliente), userId),
  };
}
