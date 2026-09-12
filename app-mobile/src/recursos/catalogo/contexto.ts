import { obterCliente } from "@/dados/supabase";
import type { Ambiente } from "@/recursos/catalogo/buscar";

// A chave do TMDB mora na Edge Function, e não aqui. O app só sabe o nome
// da função e o que mandar no corpo.
export const ambienteDoCatalogo = (): Ambiente => ({
  async invocar(nome, corpo) {
    return obterCliente().functions.invoke(nome, { body: corpo });
  },
});
