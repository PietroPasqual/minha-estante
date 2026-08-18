import { sb } from "../lib/supabase";

export const estruturaPastasAusente = (erro) =>
  ["42P01", "42703", "PGRST204", "PGRST205"].includes(erro?.code);

export async function listarPastas() {
  const { data, error } = await sb
    .from("pastas")
    .select("id, nome, parent_id, origem_serie, created_at, updated_at")
    .order("nome", { ascending: true });
  if (error) throw error;
  return data || [];
}

export async function criarPasta(nome, parentId = null) {
  const { data, error } = await sb
    .from("pastas")
    .insert({ nome: nome.trim(), parent_id: parentId || null })
    .select("id, nome, parent_id, origem_serie, created_at, updated_at")
    .single();
  if (error) throw error;
  return data;
}

export async function atualizarPasta(id, campos) {
  const { data, error } = await sb
    .from("pastas")
    .update(campos)
    .eq("id", id)
    .select("id, nome, parent_id, origem_serie, created_at, updated_at")
    .single();
  if (error) throw error;
  return data;
}

export async function moverObrasParaPasta(ids, pastaId = null) {
  const { data, error } = await sb
    .from("obras")
    .update({ pasta_id: pastaId || null })
    .in("id", ids)
    .select("id");
  if (error) throw error;
  return data || [];
}

export async function excluirPasta(id, destino) {
  const { error } = await sb.rpc("excluir_pasta", { pasta_alvo: id, destino });
  if (error) throw error;
}
