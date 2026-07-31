import { sb } from "../lib/supabase";

// ---------- Camada de serviço: upload de foto de perfil ----------
// Envia a imagem para o bucket "avatars" e devolve a URL pública.
// Veja /supabase/perfil-avatar-setup.sql para criar o bucket e as políticas.

const TAMANHO_MAX = 5 * 1024 * 1024;   // 5 MB

export async function enviarAvatar(file, userId) {
  if (!file.type.startsWith("image/")) throw new Error("Escolha um arquivo de imagem.");
  if (file.size > TAMANHO_MAX) throw new Error("Imagem muito grande (máx. 5 MB).");

  const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
  const nome = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const caminho = `${userId}/${nome}`;

  const { error } = await sb.storage.from("avatars").upload(caminho, file, {
    cacheControl: "3600",
    upsert: false,
    contentType: file.type,
  });
  if (error) throw new Error("Não foi possível enviar a imagem.");

  await limparAntigos(userId, nome);
  return sb.storage.from("avatars").getPublicUrl(caminho).data.publicUrl;
}

// Cada troca de foto criava um arquivo novo e deixava o anterior lá para
// sempre. Só existe UMA foto de perfil por pessoa, então tudo o que não
// é a recém-enviada é lixo — inclusive o acumulado de antes.
//
// A pasta é sempre <user_id>/, e a política de exclusão do bucket só
// deixa mexer na própria pasta: não há como apagar a foto de outra
// pessoa nem por engano.
//
// De propósito sem throw: a limpeza é oportunista. Se ela falhar (rede,
// política ausente), a foto nova já está no ar e é isso que importa —
// derrubar o envio por causa da faxina seria pior que o lixo.
async function limparAntigos(userId, manter) {
  try {
    const { data } = await sb.storage.from("avatars").list(userId);
    const velhos = (data || [])
      .filter((f) => f.name !== manter)
      .map((f) => `${userId}/${f.name}`);
    if (velhos.length) await sb.storage.from("avatars").remove(velhos);
  } catch (e) { /* fica para a próxima troca de foto */ }
}
