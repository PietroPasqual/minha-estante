// @ts-check
import { sb } from "../lib/supabase";

// Fora do socialService.js de propósito: ele é do pacote de entrada, e
// isto só serve à aba Ranking, que é adiada.
/** @param {{ code?: string } | null | undefined} e */
const funcaoAusente = (e) => !!e && (e.code === "42883" || e.code === "PGRST202");

// ---------- o ranking da semana ----------
// Quanto cada um (você e os amigos cuja estante você já vê) leu desde
// segunda à 1h, somado por tipo. A `leituras` é só do dono, e continua
// sendo: a função do supabase/ranking-semanal.sql entrega a SOMA, não o
// histórico. `null` quando a função ainda não existe no banco — a tela
// diz o que falta em vez de mostrar um placar zerado que parece real.
/**
 * @returns {Promise<Record<string, Record<string, number>>|null>}
 */
export async function rankingSemanalDosAmigos() {
  let fuso = "UTC";
  try {
    fuso = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch (e) {
    /* navegador sem Intl completo: o banco usa UTC */
  }
  const { data, error } = await sb.rpc("ranking_semanal_dos_amigos", { p_fuso: fuso });
  if (error) {
    if (funcaoAusente(error)) return null;
    throw error;
  }
  /** @type {Record<string, Record<string, number>>} */
  const mapa = {};
  for (const l of data || []) mapa[l.user_id] = l.por_tipo || {};
  return mapa;
}
