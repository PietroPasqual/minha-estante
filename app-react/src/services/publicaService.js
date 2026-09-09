// @ts-check
import { sb } from "../lib/supabase";

// ---------- Camada de serviço: estante pública ----------
// Aberta por link (?share=...), sem precisar de login.
/**
 * @param {string} shareId
 * @returns {Promise<any[]>}
 */
export async function estantePublica(shareId) {
  const { data, error } = await sb.rpc("estante_publica", { share: shareId });
  if (error) throw error;
  return data || [];
}
