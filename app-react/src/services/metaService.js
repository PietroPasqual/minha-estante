// @ts-check
import { sb } from "../lib/supabase";

// ---------- Camada de serviço: meta semanal ----------
// A meta vivia só no `localStorage` e sumia de três jeitos: trocando de
// aparelho, com o depósito indisponível, e a cada logout (o `meta:` está
// na lista de chaves da conta, em lib/cache.js).
//
// Aqui ela vira linha na tabela `metas` — uma por pessoa, só o dono lê e
// escreve. Ver supabase/meta-semanal.sql.

/** @typedef {import("../tipos/tabelas").Meta} Meta */

/**
 * @param {string} userId
 * @returns {Promise<Pick<Meta, "alvo"|"semana"|"lidos">|null>}
 */
export async function buscarMeta(userId) {
  const { data, error } = await sb
    .from("metas")
    .select("alvo, semana, lidos")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

// ---------- por que `upsert`, e não insert-ou-update ----------
// A linha nasce na primeira gravação e nunca é apagada. Decidir no
// cliente se é uma coisa ou outra exigiria ler antes — e duas idas à
// rede para cada capítulo marcado, que é o gesto mais repetido do app.
/**
 * @param {string} userId
 * @param {Pick<Meta, "alvo"|"semana"|"lidos">} meta
 */
export async function salvarMeta(userId, { alvo, semana, lidos }) {
  const { data, error } = await sb
    .from("metas")
    .upsert(
      { user_id: userId, alvo, semana, lidos, updated_at: new Date().toISOString() },
      { onConflict: "user_id" }
    )
    .select("alvo, semana, lidos")
    .maybeSingle();
  if (error) throw error;
  return data;
}
