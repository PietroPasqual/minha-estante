// @ts-check
import { sb } from "../lib/supabase";

// ---------- Camada de serviço: upload de capa ----------
// Envia a imagem para o bucket "capas" e devolve a URL pública.

const TAMANHO_MAX = 5 * 1024 * 1024; // 5 MB

/**
 * @param {File} file
 * @param {string} userId
 */
export async function enviarCapa(file, userId) {
  if (!file.type.startsWith("image/")) throw new Error("Escolha um arquivo de imagem.");
  if (file.size > TAMANHO_MAX) throw new Error("Imagem muito grande (máx. 5 MB).");

  const ext =
    (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
  const caminho = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

  const { error } = await sb.storage.from("capas").upload(caminho, file, {
    cacheControl: "3600",
    upsert: false,
    contentType: file.type,
  });
  if (error) throw new Error("Não foi possível enviar a imagem.");

  return sb.storage.from("capas").getPublicUrl(caminho).data.publicUrl;
}

// ---------- Apagar a capa de uma obra excluída ----------
// Diferente da foto de perfil, capa NÃO é apagada ao ser trocada: quando
// um amigo usa "Adicionar" na estante dele, a obra copiada aponta para
// este mesmo arquivo. Apagar na troca deixaria a estante dele com imagem
// quebrada. Ao excluir a obra o risco continua existindo, mas aí o
// arquivo perdeu o dono — e quem chama confere antes se nenhuma outra
// obra sua ainda usa a mesma URL.

// O caminho dentro do bucket, e só se o arquivo for mesmo nosso: link
// colado de fora, capa vinda de API ou arquivo de outra pessoa não são
// nossos para apagar.
/**
 * @param {unknown} url
 * @param {string|null|undefined} userId
 * @returns {string|null}
 */
export function caminhoDaCapa(url, userId) {
  if (typeof url !== "string" || !userId) return null;
  const partes = url.split("/capas/");
  if (partes.length !== 2) return null;
  const caminho = decodeURIComponent(partes[1].split("?")[0]);
  return caminho.startsWith(`${userId}/`) ? caminho : null;
}

// Oportunista de propósito: a obra já saiu da estante, e falhar a faxina
// não pode virar erro na cara de quem excluiu.
/**
 * @param {unknown} url
 * @param {string|null|undefined} userId
 * @returns {Promise<boolean>}
 */
export async function apagarCapa(url, userId) {
  const caminho = caminhoDaCapa(url, userId);
  if (!caminho) return false;
  try {
    const { error } = await sb.storage.from("capas").remove([caminho]);
    return !error;
  } catch (e) {
    return false;
  }
}
