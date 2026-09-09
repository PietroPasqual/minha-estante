// @ts-check
import { sb } from "../lib/supabase";

// ---------- Camada de serviço: upload de foto de perfil ----------
// Envia a imagem para o bucket "avatars" e devolve a URL pública.
// Veja /supabase/perfil-avatar-setup.sql para criar o bucket e as políticas.
//
// ---------- por que são três funções, e não uma ----------
// A troca de foto são dois sistemas: o arquivo, no Storage, e a URL, na
// tabela `perfis`. Eles não são uma transação, e a ordem antiga apagava
// as fotos anteriores ANTES de o perfil aceitar a nova:
//
//   1. envia a nova
//   2. apaga TODAS as anteriores      <-- destrutivo, e cedo demais
//   3. (quem chamou) grava a URL no perfil
//
// Se o passo 3 falhasse — rede, RLS, aba fechada —, o perfil continuava
// apontando para um arquivo que acabara de ser apagado. A foto sumia da
// tela de todo mundo e não havia como voltar: o arquivo não existe mais.
//
// A ordem certa é a inversa, e ela só existe se quem chama puder decidir
// entre confirmar e desfazer:
//
//   const { url, caminho } = await enviarAvatar(file, userId);
//   try { await salvarPerfil(userId, { avatar_url: url }); }
//   catch (e) { await descartarAvatar(caminho); throw e; }  // a antiga continua
//   limparAvatarsAntigos(userId, caminho);                  // só agora

const TAMANHO_MAX = 5 * 1024 * 1024; // 5 MB
const TIPOS = ["image/jpeg", "image/png", "image/webp"];

/**
 * Envia o arquivo e NÃO mexe em mais nada. Devolve o caminho junto da
 * URL porque, sem ele, quem chamou não teria como desfazer o envio.
 *
 * @param {File|{name:string,type:string,size:number}} file
 * @param {string} userId
 * @returns {Promise<{ url: string, caminho: string }>}
 */
export async function enviarAvatar(file, userId) {
  // Lista fechada, e não `startsWith("image/")`: aquele aceitava
  // `image/svg+xml`, que é um documento com script dentro, e formatos
  // que o navegador de outra pessoa pode não desenhar.
  if (!TIPOS.includes(file.type)) throw new Error("Use uma imagem JPG, PNG ou WebP.");
  if (file.size > TAMANHO_MAX) throw new Error("Imagem muito grande (máx. 5 MB).");

  const ext =
    (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
  const nome = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const caminho = `${userId}/${nome}`;

  const { error } = await sb.storage.from("avatars").upload(caminho, file, {
    cacheControl: "3600",
    upsert: false,
    contentType: file.type,
  });
  if (error) throw new Error("Não foi possível enviar a imagem.");

  return { url: sb.storage.from("avatars").getPublicUrl(caminho).data.publicUrl, caminho };
}

// Cada troca de foto criava um arquivo novo e deixava o anterior lá para
// sempre. Só existe UMA foto de perfil por pessoa, então tudo o que não
// é a que o perfil está usando é lixo — inclusive o acumulado de antes.
//
// A pasta é sempre <user_id>/, e a política de exclusão do bucket só
// deixa mexer na própria pasta: não há como apagar a foto de outra
// pessoa nem por engano.
//
// De propósito sem throw: a limpeza é oportunista, e só roda DEPOIS de o
// perfil já apontar para a foto nova. Se ela falhar (rede, política
// ausente), a foto nova está no ar e é isso que importa — derrubar a
// troca por causa da faxina seria pior que o lixo.
/**
 * @param {string} userId
 * @param {string} caminhoAtual o caminho devolvido por `enviarAvatar`
 * @returns {Promise<void>}
 */
export async function limparAvatarsAntigos(userId, caminhoAtual) {
  const manter = String(caminhoAtual || "")
    .split("/")
    .pop();
  try {
    const { data } = await sb.storage.from("avatars").list(userId);
    const velhos = (data || []).filter((f) => f.name !== manter).map((f) => `${userId}/${f.name}`);
    if (velhos.length) await sb.storage.from("avatars").remove(velhos);
  } catch (e) {
    /* fica para a próxima troca de foto */
  }
}

// O perfil recusou a foto nova. Ela não está sendo usada por ninguém —
// nem pela pessoa, cujo perfil ainda aponta para a anterior — então sai.
//
// Também sem throw: quem chama está no meio de tratar um erro e vai
// mostrar aquele, não este. Deixar o arquivo órfão é o pior caso, e a
// faxina da próxima troca o pega.
/**
 * @param {string} caminho
 * @returns {Promise<void>}
 */
export async function descartarAvatar(caminho) {
  if (!caminho) return;
  try {
    await sb.storage.from("avatars").remove([caminho]);
  } catch (e) {
    /* a faxina da próxima troca pega */
  }
}
