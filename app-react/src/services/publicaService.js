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

// ---------- a aparência de quem é dono do link ----------
// Uma linha só: título, id da cor e os uuid da vitrine. Nada de nome de
// obra nem de capa — as capas saem destes uuid resolvidos contra a lista
// que a `estantePublica` acima já baixou, e um uuid é MENOS dado que uma
// URL, não mais. Ver a seção 5 do supabase/aparencia-perfil.sql.
//
// Falha em silêncio, virando `null`: num banco sem a migração a função
// não existe (PGRST202), e a estante pública tem de abrir do mesmo jeito
// — só sem cor e sem vitrine, que é como ela sempre foi.
/**
 * @param {string} shareId
 * @returns {Promise<{ titulo: string|null, cor: string|null, destaques: string[] }|null>}
 */
export async function aparenciaPublica(shareId) {
  const { data, error } = await sb.rpc("aparencia_publica", { share: shareId });
  if (error) return null;
  const linha = Array.isArray(data) ? data[0] : data;
  if (!linha) return null;
  return {
    titulo: linha.titulo || null,
    cor: linha.cor_destaque || null,
    destaques: Array.isArray(linha.destaques) ? linha.destaques : [],
  };
}
