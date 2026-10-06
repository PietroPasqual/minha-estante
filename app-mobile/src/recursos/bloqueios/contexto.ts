import { selecao } from "@/dados/esquema";
import { obterCliente } from "@/dados/supabase";
import type { FonteDosBloqueios, Resposta } from "@/recursos/bloqueios/servico";

// O cliente de verdade atrás da `FonteDosBloqueios`. A RLS de `bloqueios`
// deixa ler e apagar só as linhas em que a pessoa é quem bloqueou
// (conferida em produção em 03/10); o filtro diz o mesmo por extenso.
// Bloquear NÃO passa por aqui: é a função `bloquear()` do banco, que
// desfaz amizade e seguir numa transação (Passo 11).
export function fonteDosBloqueios(): FonteDosBloqueios {
  const cliente = obterCliente();
  return {
    listar: async (userId) =>
      (await cliente
        .from("bloqueios")
        .select(selecao("bloqueios", "proprias"))
        .eq("bloqueador", userId)
        .order("created_at", { ascending: false })
        .order("bloqueado", { ascending: true })) as Resposta,
    desbloquear: async (userId, quem) =>
      (await cliente
        .from("bloqueios")
        .delete()
        .eq("bloqueador", userId)
        .eq("bloqueado", quem)
        .select("bloqueado")) as Resposta,
  };
}
