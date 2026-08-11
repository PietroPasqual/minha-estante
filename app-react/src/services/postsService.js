import { sb } from "../lib/supabase";

// ---------- Camada de serviço: imagem de post ----------
// Envia a imagem para o bucket "posts" e devolve a URL pública. Veja
// /supabase/posts-storage-setup.sql para criar o bucket e as políticas.
//
// ---------- por que NÃO existe faxina aqui, ao contrário do avatarService ----------
// Uma foto de perfil é uma só por pessoa — a nova sempre substitui a
// velha, e por isso o `enviarAvatar` apaga o que sobrou. Uma foto de
// post é o oposto: cada post tem a SUA, e todas continuam valendo
// enquanto o post existir no feed. Apagar "tudo que não é a mais
// recente" apagaria a imagem de posts antigos ainda visíveis.
//
// O que fica sem solução aqui, de propósito: apagar um post (a policy
// de DELETE já existe em atividades.sql) não apaga a imagem dele do
// Storage — hoje não existe UI para apagar um post, então não há órfão
// nenhum ainda. Quando essa UI nascer, é ela que precisa levar o
// arquivo junto.

const TAMANHO_MAX = 5 * 1024 * 1024; // 5 MB

export async function enviarImagemDoPost(file, userId) {
  if (!file.type.startsWith("image/")) throw new Error("Escolha um arquivo de imagem.");
  if (file.size > TAMANHO_MAX) throw new Error("Imagem muito grande (máx. 5 MB).");

  const ext =
    (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
  const nome = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const caminho = `${userId}/${nome}`;

  const { error } = await sb.storage.from("posts").upload(caminho, file, {
    cacheControl: "3600",
    upsert: false,
    contentType: file.type,
  });
  if (error) throw new Error("Não foi possível enviar a imagem.");

  return sb.storage.from("posts").getPublicUrl(caminho).data.publicUrl;
}
