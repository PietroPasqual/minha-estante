// @ts-check
import { sb } from "../lib/supabase";
import { limparCache, limparDadosDaConta } from "../lib/cache";
import { problemaNoPerfil } from "../lib/perfilCadastro";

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
 * @param {string} username
 */
export async function cadastrar(email, senha, displayName, username) {
  const problema = problemaNoPerfil(displayName, username);
  if (problema) throw new Error(problema.texto);
  const { data, error } = await sb.auth.signUp({
    email,
    password: senha,
    options: {
      data: { display_name: displayName.trim(), username },
      emailRedirectTo: voltaParaOApp(),
    },
  });
  if (error) throw error;
  return data;
}

// ---------- o link do e-mail volta para ONDE a pessoa estava ----------
// O mesmo endereço que a recuperação de senha já usava. Sem ele, o link
// de confirmação cai no "Site URL" do painel — que é o domínio de
// produção, mesmo para quem se cadastrou numa prévia. O endereço tem de
// estar na lista "Redirect URLs" do painel; se não estiver, o Supabase
// volta para o "Site URL", que é o comportamento de antes.
const voltaParaOApp = () => window.location.origin + window.location.pathname;

// ---------- "não recebi o e-mail de confirmação" ----------
// Com "Confirm email" ligado no painel, quem tenta entrar antes de clicar
// no link recebe `email_not_confirmed` — e, sem isto, não tinha como
// pedir outro: o link expira, cai no spam, a pessoa apaga sem querer.
//
// O Supabase limita o reenvio por endereço e responde com o tempo de
// espera ("you can only request this after 47 seconds"), que o
// `mensagemDeAuth` já traduz. Para endereço sem conta ele responde
// igual, de propósito: dizer "esse e-mail não existe" seria entregar a
// lista de quem tem conta.
/** @param {string} email */
export async function reenviarConfirmacao(email) {
  const { error } = await sb.auth.resend({
    type: "signup",
    email,
    options: { emailRedirectTo: voltaParaOApp() },
  });
  if (error) throw error;
}

export async function logout() {
  // não deixa dados de uma conta visíveis na próxima: o cache da estante
  // e também o progresso guardado solto no aparelho (meta da semana,
  // capítulos já conhecidos, conquistas). As preferências do aparelho
  // — tema, modo de visualização, ordenação — continuam.
  limparCache();
  limparDadosDaConta();
  // ---------- `local`, escrito: o padrão do Supabase é `global` ----------
  // `signOut()` sem escopo encerra TODAS as sessões da conta. O app
  // sempre quis sair só deste aparelho (derrubar os outros é o botão
  // próprio, `sairDosOutrosAparelhos`), mas sem o escopo escrito cada
  // "Sair" derrubava os outros. Em 24/09 o dono saiu da conta no
  // computador às 16:50 e, à tarde, o celular teve de entrar de novo e
  // abriu sem a estante guardada. `local` ainda revoga no servidor a
  // sessão deste aparelho.
  const { error } = await sb.auth.signOut({ scope: "local" });
  if (error) throw error;
}

/** @param {string} email */
export async function recuperarSenha(email) {
  const { error } = await sb.auth.resetPasswordForEmail(email, {
    redirectTo: voltaParaOApp(),
  });
  if (error) throw error;
}

export async function pegarSessao() {
  const { data } = await sb.auth.getSession();
  return data.session?.user ?? null;
}
