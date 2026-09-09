// @ts-check
import { sb } from "../lib/supabase";
import { limparCache, limparDadosDaConta } from "../lib/cache";

// ---------- Camada de serviço: Autenticação ----------
// Isola login, cadastro, logout e recuperação de senha.

/**
 * @param {string} email
 * @param {string} senha
 */
export async function login(email, senha) {
  const { data, error } = await sb.auth.signInWithPassword({ email, password: senha });
  if (error) throw error;
  return data;
}

// ---------- o @nick viaja nos metadados, e não em `perfis` ----------
// Escolher o @nick no cadastro esbarra numa ordem que não dá para
// inverter: a linha de `perfis` só pode nascer com uma sessão (a RLS
// pede `auth.uid()`), e no cadastro com confirmação por email a sessão
// só existe depois que a pessoa clica no link. Gravar ali na hora
// simplesmente não é possível.
//
// O `options.data` vira `user_metadata` do usuário do Auth: sobrevive à
// confirmação por email, chega inteiro na primeira sessão, e é de lá que
// o `useAuth` reivindica o @nick. Ver o comentário dele.
/**
 * @param {string} email
 * @param {string} senha
 * @param {string} displayName
 * @param {string} [username]
 */
export async function cadastrar(email, senha, displayName, username) {
  const { data, error } = await sb.auth.signUp({
    email,
    password: senha,
    options: { data: { display_name: displayName, ...(username ? { username } : {}) } },
  });
  if (error) throw error;
  return data;
}

export async function logout() {
  // não deixa dados de uma conta visíveis na próxima: o cache da estante
  // e também o progresso guardado solto no aparelho (meta da semana,
  // capítulos já conhecidos, conquistas). As preferências do aparelho
  // — tema, modo de visualização, ordenação — continuam.
  limparCache();
  limparDadosDaConta();
  const { error } = await sb.auth.signOut();
  if (error) throw error;
}

/** @param {string} email */
export async function recuperarSenha(email) {
  const { error } = await sb.auth.resetPasswordForEmail(email, {
    redirectTo: window.location.origin + window.location.pathname,
  });
  if (error) throw error;
}

export async function pegarSessao() {
  const { data } = await sb.auth.getSession();
  return data.session?.user ?? null;
}
