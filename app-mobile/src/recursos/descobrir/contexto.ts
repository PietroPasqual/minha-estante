import { obterCliente } from "@/dados/supabase";
import type { FonteDaDescoberta, Resposta } from "@/recursos/descobrir/servico";

// O cliente de verdade atrás da `FonteDaDescoberta`. A sessão é a do
// cliente: as duas listas e a nota da comunidade exigem conta, e a RLS de
// `midias` é "leitura para quem tem conta".
export function fonteDaDescoberta(): FonteDaDescoberta {
  const cliente = obterCliente();
  return {
    rpc: async (nome, args) => (await cliente.rpc(nome, args)) as Resposta,
    midia: async (id, colunas) =>
      (await cliente.from("midias").select(colunas).eq("id", id).maybeSingle()) as Resposta,
    invocar: async (nome, corpo) =>
      (await cliente.functions.invoke(nome, { body: corpo })) as Resposta,
  };
}
