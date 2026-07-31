import { sb } from "../lib/supabase";
import { limparCache, limparDadosDaConta } from "../lib/cache";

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
  // não deixa dados de uma conta visíveis na próxima: o cache da estante
  // e também o progresso guardado solto no aparelho (meta da semana,
  // capítulos já conhecidos, conquistas). As preferências do aparelho
  // — tema, modo de visualização, ordenação — continuam.
  limparCache();
  limparDadosDaConta();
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
