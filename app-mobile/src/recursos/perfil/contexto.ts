import { obterCliente } from "@/dados/supabase";
import type { FonteDoPerfil, Resposta } from "@/recursos/perfil/servico";
import { registrar } from "@/seguranca/logger";

// O cliente de verdade atrás da `FonteDoPerfil`. A RLS de `perfis` deixa o
// dono ver e mudar a própria linha (conferida em produção em 02/10); os
// CHECKs do banco aceitam só os 43 nomes no título e no máximo três ids de
// conquista, sem repetir, nas insígnias.
export function fonteDoPerfil(): FonteDoPerfil {
  const cliente = obterCliente();
  return {
    ler: async (userId, colunas) =>
      (await cliente
        .from("perfis")
        .select(colunas)
        .eq("user_id", userId)
        .maybeSingle()) as Resposta,
    gravar: async (userId, campos, colunas) =>
      (await cliente
        .from("perfis")
        .update(campos)
        .eq("user_id", userId)
        .select(colunas)
        .maybeSingle()) as Resposta,
    totais: async (userId, fuso) =>
      (await cliente.rpc("estatisticas_publicas", { alvo: userId, fuso })) as Resposta,
  };
}

// O fuso só muda a "maior maratona" da mesma função, que esta tela não
// usa; vai assim mesmo, como na web, para a resposta ser a mesma.
export function fusoDoAparelho(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

// O nome da conta mora no metadado do login, como na web.
export async function nomeDaSessao(): Promise<unknown> {
  try {
    const { data } = await obterCliente().auth.getSession();
    return (data.session?.user.user_metadata as Record<string, unknown> | undefined)?.display_name;
  } catch (erro) {
    registrar.aviso("não deu para ler o nome da sessão", erro);
    return null;
  }
}
