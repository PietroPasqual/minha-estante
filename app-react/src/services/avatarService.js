// @ts-check
import { sb } from "../lib/supabase";
import { esquecerAvatarPendente, lerAvatarPendente } from "../lib/avatarPendente";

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
 * `antesDeEnviar` recebe o caminho e a URL que o arquivo VAI ter, antes
 * de o envio começar: é o que deixa quem chama anotar o envio em
 * andamento (lib/avatarPendente.js) e retomá-lo se a página cair.
 *
 * @param {File|{name:string,type:string,size:number}} file
 * @param {string} userId
 * @param {{ antesDeEnviar?: (p: { url: string, caminho: string }) => void }} [opcoes]
 * @returns {Promise<{ url: string, caminho: string }>}
 */
export async function enviarAvatar(file, userId, { antesDeEnviar } = {}) {
  // Lista fechada, e não `startsWith("image/")`: aquele aceitava
  // `image/svg+xml`, que é um documento com script dentro, e formatos
  // que o navegador de outra pessoa pode não desenhar.
  if (!TIPOS.includes(file.type)) throw new Error("Use uma imagem JPG, PNG ou WebP.");
  if (file.size > TAMANHO_MAX) throw new Error("Imagem muito grande (máx. 5 MB).");

  const ext =
    (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
  const nome = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const caminho = `${userId}/${nome}`;
  const url = sb.storage.from("avatars").getPublicUrl(caminho).data.publicUrl;
  antesDeEnviar?.({ url, caminho });

  const { error } = await sb.storage.from("avatars").upload(caminho, file, {
    cacheControl: "3600",
    upsert: false,
    contentType: file.type,
  });
  if (error) throw new Error("Não foi possível enviar a imagem.");

  return { url, caminho };
}

// O arquivo está mesmo no balde? Pela listagem da própria pasta, que é a
// única que a conta enxerga (storage-sem-listagem.sql). Falha de rede
// responde "não sei" (`null`), e não "não existe": quem pergunta decide.
/**
 * @param {string} userId
 * @param {string} caminho
 * @returns {Promise<boolean|null>}
 */
export async function avatarExiste(userId, caminho) {
  const nome = String(caminho || "")
    .split("/")
    .pop();
  if (!nome || !String(caminho).startsWith(`${userId}/`)) return false;
  try {
    const { data, error } = await sb.storage
      .from("avatars")
      .list(userId, { search: nome, limit: 10 });
    if (error || !Array.isArray(data)) return null;
    return data.some((f) => f.name === nome);
  } catch {
    return null;
  }
}

// ---------- a troca que a página não terminou ----------
// Ver lib/avatarPendente.js. Roda na abertura do app, depois de o perfil
// chegar, e termina o que a aba que caiu deixou pela metade: se o
// arquivo anotado está no balde e o perfil ainda não aponta para ele,
// grava a URL, e só então faz a faxina das antigas — a mesma ordem da
// troca normal.
//
// `salvar` vem de fora (é o `perfilService.salvarPerfil`) para este
// arquivo não depender do serviço de perfil, que já depende de tanto.
//
// Devolve o perfil novo quando gravou, e `null` em todo o resto.
/**
 * @param {string} userId
 * @param {{ avatar_url?: string|null }|null|undefined} perfilAtual
 * @param {(id: string, campos: { avatar_url: string }) => Promise<any>} salvar
 * @param {{ agora?: number, armazem?: Storage }} [opcoes]
 */
export async function retomarAvatarPendente(userId, perfilAtual, salvar, opcoes = {}) {
  const pendente = lerAvatarPendente(userId, opcoes);
  if (!pendente) return null;

  // A troca terminou antes da queda: só falta esquecer e limpar.
  if (perfilAtual?.avatar_url === pendente.url) {
    esquecerAvatarPendente(opcoes);
    limparAvatarsAntigos(userId, pendente.caminho);
    return null;
  }

  const existe = await avatarExiste(userId, pendente.caminho);
  // "Não sei" (rede) guarda a anotação para a próxima abertura, dentro do
  // prazo; "não existe" (o envio não chegou) a apaga.
  if (existe === null) return null;
  if (!existe) {
    esquecerAvatarPendente(opcoes);
    return null;
  }

  try {
    const novo = await salvar(userId, { avatar_url: pendente.url });
    esquecerAvatarPendente(opcoes);
    limparAvatarsAntigos(userId, pendente.caminho);
    return novo || null;
  } catch {
    // o perfil recusou agora: a anotação fica para a próxima abertura
    return null;
  }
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

// ---------- o banner do perfil ----------
// O mesmo caminho do avatar — lista fechada de tipos, 5 MB, pasta do
// dono, URL pública presa ao balde (o CHECK `perfis_banner_url_valida`
// recusa qualquer outro endereço) —, em outro balde. Sem corte: o banner
// é uma faixa larga, e cada tela o recorta com `background-size: cover`.
/**
 * @param {File|Blob & {name?: string}} file
 * @param {string} userId
 * @returns {Promise<{ url: string, caminho: string }>}
 */
export async function enviarBanner(file, userId) {
  if (!TIPOS.includes(file.type)) throw new Error("Use uma imagem JPG, PNG ou WebP.");
  if (file.size > TAMANHO_MAX) throw new Error("Imagem muito grande (máx. 5 MB).");
  const ext = file.type.split("/")[1] === "jpeg" ? "jpg" : file.type.split("/")[1];
  const caminho = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const url = sb.storage.from("banners").getPublicUrl(caminho).data.publicUrl;
  const { error } = await sb.storage.from("banners").upload(caminho, file, {
    cacheControl: "3600",
    upsert: false,
    contentType: file.type,
  });
  if (error) throw new Error("Não foi possível enviar o banner.");
  return { url, caminho };
}

/**
 * Apaga os banners da pasta, menos o atual (ou todos, sem atual). Sem
 * throw, como a faxina do avatar: oportunista, nunca derruba a troca.
 * @param {string} userId
 * @param {string|null} caminhoAtual
 */
export async function limparBannersAntigos(userId, caminhoAtual) {
  const manter = String(caminhoAtual || "")
    .split("/")
    .pop();
  try {
    const { data } = await sb.storage.from("banners").list(userId);
    const velhos = (data || []).filter((f) => f.name !== manter).map((f) => `${userId}/${f.name}`);
    if (velhos.length) await sb.storage.from("banners").remove(velhos);
  } catch (e) {
    /* fica para a próxima troca */
  }
}

/** O perfil recusou o banner novo: ele sai do balde. Sem throw. @param {string} caminho */
export async function descartarBanner(caminho) {
  if (!caminho) return;
  try {
    await sb.storage.from("banners").remove([caminho]);
  } catch (e) {
    /* a faxina da próxima troca pega */
  }
}
