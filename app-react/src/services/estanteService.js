import { sb } from "../lib/supabase";

// ---------- Camada de serviço: Estante ----------
// Isola TODA a comunicação com o Supabase sobre "obras".
// Os componentes/store nunca chamam o sb diretamente — chamam essas
// funções. Vantagem: se um dia trocar de banco, muda só aqui.

// busca todas as obras de um usuário
export async function listarObras(userId) {
  const { data, error } = await sb
    .from("obras")
    .select("*")
    .eq("user_id", userId)
    .order("updated_at", { ascending: false });
  if (error) throw error;
  return data || [];
}

// cria uma nova obra
export async function criarObra(obra) {
  const { data, error } = await sb
    .from("obras")
    .insert(obra)
    .select()
    .single();
  if (error) throw error;
  return data;
}

// Lê UMA obra do banco. Serve para recolocar na tela a verdade do
// servidor quando uma gravação é recusada — sem baixar a estante toda.
export async function lerObra(id) {
  const { data, error } = await sb.from("obras").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  return data || null;
}

// atualiza campos de uma obra
export async function atualizarObra(id, campos) {
  const { data, error } = await sb
    .from("obras")
    .update({ ...campos, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select()
    .single();
  if (error) throw error;
  return data;
}

// remove uma obra
export async function removerObra(id) {
  const { error } = await sb.from("obras").delete().eq("id", id);
  if (error) throw error;
}
