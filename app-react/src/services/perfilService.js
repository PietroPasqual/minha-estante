import { sb } from "../lib/supabase";

// ---------- Camada de serviço: Perfil ----------
// Isola as operações de perfil e a busca de amigos por @nick.

// busca o perfil de um usuário
export async function buscarPerfil(userId) {
  const { data } = await sb
    .from("perfis")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();
  return data;
}

// salva o perfil MESCLANDO com o existente.
// (importante: ler antes de gravar evita apagar campos — bug conhecido do app antigo)
export async function salvarPerfil(userId, campos) {
  const atual = (await buscarPerfil(userId)) || {};
  const { data, error } = await sb
    .from("perfis")
    .upsert({ ...atual, user_id: userId, ...campos })
    .select()
    .single();
  if (error) throw error;
  return data;
}

// procura um usuário pelo @nick (para adicionar amigo)
export async function buscarPorNick(nick) {
  const { data, error } = await sb.rpc("buscar_por_nick", { p_nick: nick });
  if (error) throw error;
  return data;
}
