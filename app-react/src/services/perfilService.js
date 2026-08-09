import { sb } from "../lib/supabase";

// ---------- Camada de serviço: Perfil ----------

export async function buscarPerfil(userId) {
  const { data } = await sb.from("perfis").select("*").eq("user_id", userId).maybeSingle();
  return data;
}

// Grava MESCLANDO com o perfil existente.
// (ler antes de gravar evita apagar share_id/username — bug real do app antigo)
export async function salvarPerfil(userId, campos) {
  const atual = (await buscarPerfil(userId)) || {};
  const { data, error } = await sb
    .from("perfis")
    .upsert({ ...atual, user_id: userId, ...campos }, { onConflict: "user_id" })
    .select()
    .maybeSingle();
  if (error) throw error;
  return data;
}

// O @nick ainda está livre?
export async function nickDisponivel(nick) {
  const { data, error } = await sb.rpc("nick_disponivel", { nick });
  if (error) throw error;
  return data !== false;
}

// Liga/desliga a estante pública preservando o resto do perfil.
export async function alternarEstantePublica(userId) {
  const atual = (await buscarPerfil(userId)) || {};
  return salvarPerfil(userId, { share_enabled: !atual.share_enabled });
}

// Nome exibido, e-mail e/ou nova senha (dados da conta, não do perfil).
// Trocar o e-mail dispara uma confirmação por link para o endereço novo;
// a conta só passa a usá-lo depois que a pessoa clicar no link.
export async function atualizarConta({ displayName, novoEmail, novaSenha }) {
  const payload = {};
  if (displayName) payload.data = { display_name: displayName };
  if (novoEmail) payload.email = novoEmail;
  if (novaSenha) payload.password = novaSenha;
  const { data, error } = await sb.auth.updateUser(payload);
  if (error) throw error;
  return data.user;
}

// Confere a senha atual antes de permitir a troca.
export async function conferirSenha(email, senha) {
  const { error } = await sb.auth.signInWithPassword({ email, password: senha });
  return !error;
}

// Guarda a inscrição de push desta pessoa (uma por aparelho).
export async function salvarInscricaoPush(userId, inscricao) {
  const { error } = await sb
    .from("push_inscricoes")
    .upsert({ user_id: userId, ...inscricao }, { onConflict: "endpoint" });
  if (error) throw error;
}

// ---------- o título da conta ----------
// Grava só esta coluna, e não pelo `salvarPerfil`: aquele lê o perfil
// inteiro e regrava tudo, o que aqui significaria três idas ao servidor
// para trocar uma palavra — e uma janela em que outra aba poderia
// sobrescrever o que acabou de mudar.
//
// `null` é o padrão ("Leitor"): guardar a palavra faria o valor depender
// de ela continuar escrita igual no código.
//
// O erro NÃO é engolido de propósito. Quem chama precisa distinguir
// "falhou" de "a coluna ainda não existe neste banco" (42703, de quem
// não rodou supabase/titulo-perfil.sql) para dizer a coisa certa.
export async function salvarTitulo(userId, titulo) {
  const { data, error } = await sb
    .from("perfis")
    .update({ titulo })
    .eq("user_id", userId)
    .select()
    .maybeSingle();
  if (error) throw error;
  return data;
}
