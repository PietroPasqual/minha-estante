import { sb } from "../lib/supabase";

// ---------- Camada de serviço: upload de foto de perfil ----------
// Envia a imagem para o bucket "avatars" e devolve a URL pública.
// Veja /supabase/perfil-avatar-setup.sql para criar o bucket e as políticas.

const TAMANHO_MAX = 5 * 1024 * 1024;   // 5 MB

export async function enviarAvatar(file, userId) {
  if (!file.type.startsWith("image/")) throw new Error("Escolha um arquivo de imagem.");
  if (file.size > TAMANHO_MAX) throw new Error("Imagem muito grande (máx. 5 MB).");

  const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
  const caminho = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

  const { error } = await sb.storage.from("avatars").upload(caminho, file, {
    cacheControl: "3600",
    upsert: false,
    contentType: file.type,
  });
  if (error) throw new Error("Não foi possível enviar a imagem.");

  return sb.storage.from("avatars").getPublicUrl(caminho).data.publicUrl;
}
