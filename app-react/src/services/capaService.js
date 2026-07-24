import { sb } from "../lib/supabase";

// ---------- Camada de serviço: upload de capa ----------
// Envia a imagem para o bucket "capas" e devolve a URL pública.

const TAMANHO_MAX = 5 * 1024 * 1024;   // 5 MB

export async function enviarCapa(file, userId) {
  if (!file.type.startsWith("image/")) throw new Error("Escolha um arquivo de imagem.");
  if (file.size > TAMANHO_MAX) throw new Error("Imagem muito grande (máx. 5 MB).");

  const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
  const caminho = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

  const { error } = await sb.storage.from("capas").upload(caminho, file, {
    cacheControl: "3600",
    upsert: false,
    contentType: file.type,
  });
  if (error) throw new Error("Não foi possível enviar a imagem.");

  return sb.storage.from("capas").getPublicUrl(caminho).data.publicUrl;
}
