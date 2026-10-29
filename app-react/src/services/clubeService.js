// @ts-check
import { sb } from "../lib/supabase";

// Fora do socialService.js de propósito: ele é do pacote de entrada, e
// estas duas só servem à conversa de um grupo, que é adiada.
// ---------- o grupo como clube de leitura ----------
// A obra do clube mora em `grupos.obra_nome`/`obra_tipo` (ver
// supabase/grupo-clube.sql). Quem grava é o dono, pela política "dono
// edita o grupo" que já existia.
/**
 * @param {string} grupoId
 * @param {{ name: string, tipo?: string }|null} obra  `null` desfixa
 */
export async function definirObraDoClube(grupoId, obra) {
  const { error } = await sb
    .from("grupos")
    .update({
      obra_nome: obra ? String(obra.name).slice(0, 300) : null,
      obra_tipo: obra ? obra.tipo || "manga" : null,
    })
    .eq("id", grupoId);
  if (error) throw error;
}

// As obras do TIPO do clube na estante de cada membro. A política de
// `obras` já deixa membros de um mesmo grupo se verem (e respeita
// estante 'privado' e bloqueio): quem fechou a estante simplesmente não
// vem, e a tela diz "estante fechada" em vez de "não começou".
/**
 * @param {string[]} ids
 * @param {string} tipo
 * @returns {Promise<Record<string, any[]>>}
 */
export async function obrasDoClube(ids, tipo) {
  if (!ids || !ids.length) return {};
  const { data, error } = await sb
    .from("obras")
    .select("id,user_id,name,tipo,chapter,last_chapter,status,midia_id")
    .in("user_id", ids)
    .eq("tipo", tipo || "manga");
  if (error) throw error;
  /** @type {Record<string, any[]>} */
  const porPessoa = {};
  for (const o of data || []) (porPessoa[o.user_id] = porPessoa[o.user_id] || []).push(o);
  return porPessoa;
}
