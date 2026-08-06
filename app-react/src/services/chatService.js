import { sb } from "../lib/supabase";

// ---------- Camada de serviço: Chat ----------
// Cobre os dois modos: conversa com um amigo e chat de grupo.

export async function listarMensagens(meuId, amigoId) {
  const { data, error } = await sb
    .from("mensagens")
    .select("*")
    .or(`and(de.eq.${meuId},para.eq.${amigoId}),and(de.eq.${amigoId},para.eq.${meuId})`)
    .order("created_at", { ascending: true })
    .limit(100);
  if (error) throw error;
  return data || [];
}

export async function enviarMensagem(paraId, texto) {
  const { error } = await sb.from("mensagens").insert({ para: paraId, texto });
  if (error) throw new Error("A mensagem não foi enviada — vocês precisam ser amigos.");
}

export async function listarMensagensGrupo(grupoId) {
  const { data, error } = await sb
    .from("grupo_mensagens")
    .select("*")
    .eq("grupo_id", grupoId)
    .order("created_at", { ascending: true })
    .limit(100);
  if (error) throw error;
  return data || [];
}

export async function enviarMensagemGrupo(grupoId, texto) {
  const { error } = await sb.from("grupo_mensagens").insert({ grupo_id: grupoId, texto });
  if (error) throw new Error("A mensagem não foi enviada.");
}

// Assina mensagens novas em tempo real.
// Devolve a função de cancelamento — o componente chama isso ao fechar,
// o que evita o vazamento de canais que o app antigo precisava controlar na mão.
export function assinarChat({ tipo, meuId, alvoId }, aoChegar) {
  const canal =
    tipo === "grupo"
      ? sb.channel(`gchat-${alvoId}`).on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "grupo_mensagens",
            filter: `grupo_id=eq.${alvoId}`,
          },
          (payload) => aoChegar(payload.new)
        )
      : sb
          .channel(`chat-${meuId}-${alvoId}`)
          .on(
            "postgres_changes",
            { event: "INSERT", schema: "public", table: "mensagens", filter: `para=eq.${meuId}` },
            (payload) => {
              if (payload.new.de === alvoId) aoChegar(payload.new);
            }
          );

  canal.subscribe();
  return () => sb.removeChannel(canal);
}
