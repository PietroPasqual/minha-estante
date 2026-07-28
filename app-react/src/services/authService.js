import { sb } from "../lib/supabase";
import { limparCache } from "../lib/cache";

// ---------- Camada de serviço: Autenticação ----------
// Isola login, cadastro, logout e recuperação de senha.

export async function login(email, senha) {
  const { data, error } = await sb.auth.signInWithPassword({ email, password: senha });
  if (error) throw error;
  return data;
}

export async function cadastrar(email, senha, displayName) {
  const { data, error } = await sb.auth.signUp({
    email,
    password: senha,
    options: { data: { display_name: displayName } },
  });
  if (error) throw error;
  return data;
}

export async function logout() {
  limparCache();   // não deixa dados de uma conta visíveis na próxima
  const { error } = await sb.auth.signOut();
  if (error) throw error;
}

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
