import { selecao } from "@/dados/esquema";
import { mensagemDeAuth } from "@/nucleo/auth/mensagens";
import { recusaDeIdentidade } from "@/nucleo/auth/identidade";
import { problemaNaSenha } from "@/nucleo/auth/senha";
import { problemaNoNick } from "@/nucleo/auth/nick";

// ---------- a conta: nome, @nick, bio, senha e os outros aparelhos (Passo 16n, ADR 0068) ----------
// As regras são as do `useSalvarConta` do site, na mesma ordem:
//
//   1. o nome não fica vazio (e passa pela moderação de identidade);
//   2. o @nick é limpo como no site e conferido ANTES de mexer na conta;
//   3. o Auth primeiro (o nome mora no `display_name` do login) e a linha
//      de `perfis` depois — e, se a segunda falhar, a frase diz o que JÁ
//      mudou, nunca "nada foi salvo";
//   4. trocar a senha exige a senha ATUAL, conferida antes.
//
// O e-mail não muda pelo app: a troca manda um link de confirmação, e o
// caminho de volta dele é o site.

export type RespostaDoBanco = {
  data: unknown;
  error: { code?: string; message?: string } | null;
};

export type ClienteDaConta = {
  lerConta(userId: string, colunas: string): Promise<RespostaDoBanco>;
  gravarConta(userId: string, campos: CamposDaConta, colunas: string): Promise<RespostaDoBanco>;
  nickDisponivel(nick: string): Promise<boolean>;
  atualizarLogin(dados: {
    data?: { display_name: string };
    password?: string;
  }): PromiseLike<{ error: unknown }>;
  conferirSenha(email: string, senha: string): Promise<boolean>;
  sairDosOutros(): PromiseLike<{ error: unknown }>;
};

export type CamposDaConta = { display_name?: string; username?: string; bio?: string };

export type DadosDaConta = { nome: string; nick: string; bio: string };

export const LIMITE_NOME = 60;
export const LIMITE_BIO = 300;
export const LIMITE_NICK = 20;

const COLUNAS = selecao("perfis", "conta");

// O `limparNick` do site (lib/helpers.js): minúsculas, sem acento, só
// letra, número e sublinhado, até 20.
export function limparNick(v: string | null | undefined): string {
  return String(v ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9_]/g, "")
    .slice(0, LIMITE_NICK);
}

const texto = (v: unknown) => (typeof v === "string" ? v : "");

// A linha da conta; `null` quando ela não existe (a conta sem perfil).
export async function lerDadosDaConta(
  cliente: ClienteDaConta,
  userId: string,
  nomeDoLogin: string | null
): Promise<DadosDaConta | null> {
  const { data, error } = await cliente.lerConta(userId, COLUNAS);
  if (error) throw new Error(String(error.message ?? "a leitura da conta falhou"));
  if (!data || typeof data !== "object") return null;
  const l = data as Record<string, unknown>;
  return {
    nome: nomeDoLogin?.trim() || texto(l.display_name),
    nick: texto(l.username),
    bio: texto(l.bio),
  };
}

// ---------- todo usuário sai do cadastro com perfil ----------
// A web cria a linha de `perfis` na primeira sessão (`reivindicarNick` +
// `salvarPerfil`). O app faz o mesmo, para quem entra só pelo celular:
//   - o @nick e o nome escolhidos no cadastro estão em `user_metadata`;
//   - o @nick é conferido de novo (pode ter sido tomado entre o cadastro e a
//     confirmação do e-mail); se não servir, o perfil nasce SEM @nick, e a
//     pessoa o escolhe em "Sua conta" — perfil sem @nick é melhor que sem perfil.
// Nunca lança: é um extra no caminho do login.
export type MetadadosDoLogin = { username?: unknown; display_name?: unknown };

export async function garantirPerfil(
  cliente: ClienteDaConta,
  userId: string,
  meta: MetadadosDoLogin | null | undefined
): Promise<"existia" | "criado" | "nao-deu"> {
  try {
    const lida = await cliente.lerConta(userId, "user_id");
    if (lida.error) return "nao-deu";
    if (lida.data) return "existia";

    const nome = texto(meta?.display_name).trim().slice(0, LIMITE_NOME) || "Leitor";
    const campos: CamposDaConta = { display_name: nome };
    const nick = limparNick(texto(meta?.username));
    if (nick && !problemaNoNick(nick)) {
      try {
        if (await cliente.nickDisponivel(nick)) campos.username = nick;
      } catch {
        // sem resposta: nasce sem @nick e a pessoa escolhe depois
      }
    }

    let r = await cliente.gravarConta(userId, campos, "user_id");
    if (r.error?.code === "23505" && campos.username) {
      // alguém pegou o @nick entre a conferência e a gravação
      r = await cliente.gravarConta(userId, { display_name: nome }, "user_id");
    }
    return r.error || !r.data ? "nao-deu" : "criado";
  } catch {
    return "nao-deu";
  }
}

export type ResultadoDaConta =
  | { estado: "salvo"; dados: DadosDaConta }
  | { estado: "recusado"; mensagem: string }
  | { estado: "parcial"; mensagem: string };

export const AVISO_PARCIAL =
  "Atenção: o nome da conta já foi alterado, mas o perfil (@nick e bio) não foi salvo. " +
  "Tente salvar de novo.";

export async function salvarDadosDaConta(
  cliente: ClienteDaConta,
  userId: string,
  antes: DadosDaConta,
  pedido: DadosDaConta
): Promise<ResultadoDaConta> {
  const recusar = (mensagem: string): ResultadoDaConta => ({ estado: "recusado", mensagem });
  const nome = pedido.nome.trim();
  if (!nome) return recusar("O nome não pode ficar vazio.");
  if (nome.length > LIMITE_NOME) return recusar(`O nome pode ter até ${LIMITE_NOME} letras.`);
  const doNome = recusaDeIdentidade("O nome", nome);
  if (doNome) return recusar(doNome);

  const bio = pedido.bio.trim().slice(0, LIMITE_BIO);
  const campos: CamposDaConta = { display_name: nome, bio };

  // ---------- o @nick, antes de tudo ----------
  const nick = limparNick(pedido.nick);
  if (nick && nick !== antes.nick) {
    if (nick.length < 3) return recusar("O @nick precisa ter ao menos 3 caracteres.");
    const doNick = recusaDeIdentidade("O @nick", nick);
    if (doNick) return recusar(doNick);
    let livre: boolean;
    try {
      livre = await cliente.nickDisponivel(nick);
    } catch {
      return recusar("Não deu para conferir o @nick. Nada mudou: confira a internet.");
    }
    if (!livre) return recusar(`O @${nick} já está em uso — escolha outro.`);
    campos.username = nick;
  }

  // ---------- o login: só quando o nome mudou ----------
  let loginMudou = false;
  if (nome !== antes.nome) {
    const { error } = await cliente.atualizarLogin({ data: { display_name: nome } });
    if (error) return recusar(mensagemDeAuth(error, "Não foi possível salvar. Nada mudou."));
    loginMudou = true;
  }

  // ---------- daqui para baixo o nome do login JÁ mudou ----------
  const falhou = (mensagem: string): ResultadoDaConta =>
    loginMudou ? { estado: "parcial", mensagem: AVISO_PARCIAL } : recusar(mensagem);
  let resposta: RespostaDoBanco;
  try {
    resposta = await cliente.gravarConta(userId, campos, COLUNAS);
  } catch {
    return falhou("Não foi possível salvar. Nada mudou: confira a internet e tente de novo.");
  }
  const { data, error } = resposta;
  if (error) {
    // 23505: o índice único do @nick — alguém o pegou entre a conferência
    // e a gravação.
    if (error.code === "23505") return falhou(`O @${nick} já está em uso — escolha outro.`);
    if (error.code === "23514") return falhou("O servidor recusou o perfil. Nada mudou.");
    return falhou("Não foi possível salvar. Nada mudou: confira a internet e tente de novo.");
  }
  if (!data) {
    return falhou("Não foi possível salvar o perfil. Nada mudou: tente de novo.");
  }
  const l = data as Record<string, unknown>;
  return {
    estado: "salvo",
    dados: { nome, nick: texto(l.username), bio: texto(l.bio) },
  };
}

// ---------- a senha ----------
export async function trocarSenha(
  cliente: ClienteDaConta,
  email: string | null,
  atual: string,
  nova: string,
  confirmacao: string
): Promise<{ erro: string | null }> {
  const problema = problemaNaSenha(nova);
  if (problema) return { erro: problema };
  if (nova !== confirmacao) return { erro: "As senhas não conferem." };
  if (!atual) return { erro: "Digite a senha atual para confirmar a troca." };
  if (nova === atual) return { erro: "A senha nova é igual à atual." };
  if (!email) return { erro: "Não deu para saber o e-mail desta conta. Entre de novo." };
  let confere: boolean;
  try {
    confere = await cliente.conferirSenha(email.trim().toLowerCase(), atual);
  } catch {
    return { erro: "Não deu para conferir a senha. Nada mudou: confira a internet." };
  }
  if (!confere) return { erro: "Senha atual incorreta." };
  const { error } = await cliente.atualizarLogin({ password: nova });
  return { erro: error ? mensagemDeAuth(error, "Não foi possível trocar a senha.") : null };
}

// ---------- sair dos OUTROS aparelhos ----------
// `scope: "others"`, como no site: o "global" derrubaria este aparelho
// também. Os outros caem na próxima renovação da sessão (em até uma hora).
export async function sairDosOutrosAparelhos(cliente: ClienteDaConta): Promise<string | null> {
  try {
    const { error } = await cliente.sairDosOutros();
    return error ? mensagemDeAuth(error, "Não foi possível sair dos outros aparelhos.") : null;
  } catch (e) {
    return mensagemDeAuth(e, "Não foi possível sair dos outros aparelhos.");
  }
}
