import { obterCliente } from "@/dados/supabase";
import type { FonteDosDados, RespostaDaPagina } from "@/recursos/backup/meusDados";

// O cliente de verdade atrás da `FonteDosDados` (Passo 12h, ADR 0044). As
// colunas vêm sempre por extenso (`colunasDaExportacao`), nunca o curinga;
// o filtro pela pessoa é o do manifesto, e a RLS confere de novo.
export function fonteDosDados(): FonteDosDados {
  const cliente = obterCliente();
  return {
    pagina: async ({ tabela, colunas, por, ou, ordem, userId, de, ate }) => {
      let consulta = cliente.from(tabela).select(colunas);
      if (por) consulta = consulta.eq(por, userId);
      if (ou) consulta = consulta.or(ou.map((c) => `${c}.eq.${userId}`).join(","));
      for (const coluna of ordem) consulta = consulta.order(coluna, { ascending: true });
      return (await consulta.range(de, ate)) as RespostaDaPagina;
    },
  };
}
