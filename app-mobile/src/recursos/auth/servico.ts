import { mensagemDeAuth } from "@/nucleo/auth/mensagens";
import { problemaNaSenha } from "@/nucleo/auth/senha";
import { lerResultado } from "@/nucleo/auth/exclusao";
import { recusaDeIdentidade } from "@/nucleo/auth/identidade";
import { SITE } from "@/nucleo/compartilhar";
import { problemaNoNick } from "@/nucleo/auth/nick";
import { limparNick } from "@/recursos/perfil/conta";

export type Resposta = { erro: string | null };

// O cadastro diz também se a conta espera o link do e-mail: com a
// confirmação ligada no projeto, o `signUp` volta SEM sessão, e o próximo
// passo da pessoa é a caixa de entrada. Com ela desligada, a sessão chega
// e o layout troca a tela sozinho.
export type RespostaDoCadastro = Resposta & { confirmar?: boolean };

// O login recusado por e-mail não confirmado é o único erro em que a tela
// tem algo melhor que uma frase a oferecer: reenviar o link.
export type RespostaDaEntrada = Resposta & { naoConfirmado?: boolean };

export type ClienteDeAuth = {
  signInWithPassword(dados: { email: string; password: string }): PromiseLike<{ error: unknown }>;
  signUp(dados: {
    email: string;
    password: string;
    options?: { data?: Record<string, unknown> };
  }): PromiseLike<{ data?: { session?: unknown } | null; error: unknown }>;
  resend(dados: { type: "signup"; email: string }): PromiseLike<{ error: unknown }>;
  resetPasswordForEmail(
    email: string,
    opcoes?: { redirectTo?: string }
  ): PromiseLike<{ error: unknown }>;
  signOut(): PromiseLike<{ error: unknown }>;
};

// O e-mail é aparado e passa a minúscula antes de sair: o Auth trata
// "Ana@x.com" e "ana@x.com" como a mesma conta, e deixar o que a pessoa
// digitou faria a mesma pessoa ver dois comportamentos diferentes conforme o
// teclado tivesse posto maiúscula na primeira letra.
const limparEmail = (email: string): string => email.trim().toLowerCase();

// ---------- a conferida acontece ANTES da rede, e só no cadastro ----------
// No login a senha já existe: recusar aqui trancaria quem criou a conta
// quando a regra do servidor era outra.
export async function entrar(
  cliente: ClienteDeAuth,
  email: string,
  senha: string
): Promise<RespostaDaEntrada> {
  if (!email.trim() || !senha) return { erro: "Preencha e-mail e senha." };
  const { error } = await cliente.signInWithPassword({
    email: limparEmail(email),
    password: senha,
  });
  if (!error) return { erro: null };
  const bruta = (error as { message?: unknown }).message;
  const naoConfirmado = typeof bruta === "string" && /email not confirmed/i.test(bruta);
  return naoConfirmado
    ? { erro: mensagemDeAuth(error), naoConfirmado }
    : { erro: mensagemDeAuth(error) };
}

// ---------- o @nick viaja nos metadados, como na web ----------
// A linha de `perfis` só nasce com sessão, e no cadastro com confirmação por
// e-mail a sessão só existe depois do link. O @nick vai em `user_metadata` e
// é reivindicado na primeira sessão (`garantirPerfil`, recursos/perfil/conta).
//
// `nickLivre` é a conferência de disponibilidade (`nick_disponivel`, aberta ao
// visitante por supabase/nick-no-cadastro.sql). Se ela não responder, o
// cadastro segue: a reivindicação refaz a conferência com sessão, e quem
// perder a corrida escolhe outro nas configurações.
export async function cadastrar(
  cliente: ClienteDeAuth,
  email: string,
  senha: string,
  nome: string,
  nick: string,
  nickLivre?: (nick: string) => Promise<boolean>
): Promise<RespostaDoCadastro> {
  if (!email.trim()) return { erro: "Preencha o e-mail." };

  const daSenha = problemaNaSenha(senha);
  if (daSenha) return { erro: daSenha };

  // O nome aparece para estranhos antes de qualquer conversa.
  const recusa = recusaDeIdentidade("O nome", nome.trim());
  if (recusa) return { erro: recusa };

  const username = limparNick(nick);
  const doNick = problemaNoNick(username);
  if (doNick) return { erro: doNick };
  if (nickLivre) {
    let livre = true;
    try {
      livre = await nickLivre(username);
    } catch {
      livre = true;
    }
    if (!livre) return { erro: `O @${username} já está em uso — escolha outro.` };
  }

  const { data, error } = await cliente.signUp({
    email: limparEmail(email),
    password: senha,
    // "Leitor" é o padrão da web para quem não quis dar nome.
    options: { data: { display_name: nome.trim() || "Leitor", username } },
  });
  if (error) return { erro: mensagemDeAuth(error) };
  return { erro: null, confirmar: !data?.session };
}

// ---------- reenviar o link da confirmação ----------
// O e-mail do cadastro some no spam, ou demora: sem um "reenviar", a única
// saída era criar a conta de novo — e o e-mail já estaria em uso. O tempo
// entre um pedido e outro é do servidor; a tela só espera o mesmo tanto
// antes de oferecer de novo (`ESPERA_DO_REENVIO_S`).
export const ESPERA_DO_REENVIO_S = 60;

export async function reenviarConfirmacao(
  cliente: ClienteDeAuth,
  email: string
): Promise<Resposta> {
  if (!email.trim()) return { erro: "Digite o e-mail da conta." };
  const { error } = await cliente.resend({ type: "signup", email: limparEmail(email) });
  return { erro: error ? mensagemDeAuth(error) : null };
}

// ---------- o link da recuperação vai para a WEB, de propósito ----------
// Um link que voltasse para o app precisaria de link universal configurado,
// que depende do Team ID da Apple e da impressão da chave de assinatura do
// Android — decisões que estão com o dono. Mandar para o site funciona hoje:
// a pessoa troca a senha lá e volta ao app para entrar.
//
// Quando o link universal existir, é só esta constante que muda.
export const DESTINO_DA_RECUPERACAO = SITE;

export async function recuperarSenha(
  cliente: ClienteDeAuth,
  email: string,
  destino = DESTINO_DA_RECUPERACAO
): Promise<Resposta> {
  if (!email.trim()) return { erro: "Digite o e-mail da conta." };
  const { error } = await cliente.resetPasswordForEmail(limparEmail(email), {
    redirectTo: destino,
  });
  return { erro: error ? mensagemDeAuth(error) : null };
}

export type Faxina = {
  // O que sai do aparelho ao SAIR da conta. Cada um é medido no teste.
  cofre(): Promise<void>;
  cacheDeBusca(): Promise<void>;
};

// ---------- apagar é diferente de sair ----------
// Ao sair, a estante e a fila FICAM: a conta volta, e a fila é a única cópia
// do que não subiu. Ao apagar, a conta não existe mais — a fila dela nunca
// vai subir para lugar nenhum, e guardar no aparelho dados de uma conta que
// a pessoa pediu para apagar é exatamente o que esta tela existe para
// evitar.
export type FaxinaDaConta = { tudoDaConta(userId: string): Promise<void> };

export type Pendencias = { pendentes: number; quarentena: number };

// ---------- o que NÃO sai ao sair da conta ----------
// A estante local, a história de leitura e a FILA ficam. Na web o cache é
// descartado porque o servidor é a verdade; aqui a fila é a única cópia do
// que ainda não subiu, e apagá-la perderia o capítulo que a pessoa marcou no
// metrô. Tudo isso é guardado POR CONTA (ver ADR 0010 e o `limparConta`),
// então a conta seguinte não vê nada da anterior mesmo com as linhas lá.
//
// O que sai é o que dá acesso ou não é de ninguém: a sessão no cofre, e o
// cache de busca do catálogo.
//
// A sessão sai ANTES do `signOut`: se a rede falhar no meio, o pior estado
// possível é "sem sessão no aparelho e sessão viva no servidor" (a pessoa
// entra de novo), e não "sessão no aparelho depois de ter pedido para sair".
export async function sair(cliente: ClienteDeAuth, faxina: Faxina): Promise<Resposta> {
  await faxina.cofre();
  await faxina.cacheDeBusca();
  const { error } = await cliente.signOut();
  return { erro: error ? mensagemDeAuth(error) : null };
}

// A frase que a tela mostra antes de deixar sair, quando há coisa na fila.
// Sair não perde nada — a fila fica —, e dizer isso é o que evita a pessoa
// achar que perdeu.
// Roda SÓ no caminho de sucesso da exclusão. Cada parte engole a própria
// falha: o Auth já foi apagado quando isto acontece, e uma faxina que
// estourasse deixaria a pessoa numa tela de erro depois de a conta já ter
// sumido — o pior lugar possível para dar um erro.
export async function limparAConta(faxina: FaxinaDaConta, userId: string): Promise<void> {
  await faxina.tudoDaConta(userId);
}

export function avisoDePendencias(p: Pendencias): string | null {
  const total = p.pendentes + p.quarentena;
  if (total <= 0) return null;
  const quantas = total === 1 ? "1 alteração" : `${total} alterações`;
  return `${quantas} ainda não subiram. Elas ficam salvas no aparelho e sobem quando você entrar de novo nesta conta.`;
}

// ---------- a função pode não estar publicada ----------
// E hoje ela pode não estar: publicá-la exige a service-role key num secret,
// que não é decisão de código. Isto é estado esperado, e não erro genérico:
// um projeto que ainda não recebeu a última publicação tem de dizer o que
// falta, e não "algo deu errado".
export const EXCLUSAO_NAO_PUBLICADA = "exclusao-nao-publicada";

type ErroDeFuncao = { status?: number; name?: string; context?: { status?: number } };

const naoPublicada = (erro: unknown): boolean => {
  const e = (erro ?? {}) as ErroDeFuncao;
  // 404 é a função que não existe. O `FunctionsFetchError` cobre o caso em
  // que o gateway devolve algo que o cliente nem consegue ler.
  return (e.status ?? e.context?.status) === 404 || e.name === "FunctionsFetchError";
};

export type ClienteDeExclusao = {
  invocar(nome: string, corpo: Record<string, unknown>): Promise<{ data: unknown; error: unknown }>;
};

export type RespostaDaExclusao =
  | { estado: "apagou"; apagado: string[] }
  | { estado: "faltou"; apagado: string[]; faltou: string[] }
  | { estado: "nao-publicada" }
  | { estado: "erro"; mensagem: string };

// A senha é conferida ANTES de qualquer coisa ser apagada. Reautenticar é o
// portão que importa: um aparelho destravado na mão de outra pessoa tem a
// sessão viva, e só a senha separa "é você" de "é quem pegou o celular".
export async function reautenticar(
  cliente: ClienteDeAuth,
  email: string,
  senha: string
): Promise<Resposta> {
  if (!senha) return { erro: "Digite a sua senha." };
  const { error } = await cliente.signInWithPassword({
    email: limparEmail(email),
    password: senha,
  });
  return { erro: error ? mensagemDeAuth(error) : null };
}

export async function apagarConta(cliente: ClienteDeExclusao): Promise<RespostaDaExclusao> {
  let resposta: { data: unknown; error: unknown };
  try {
    resposta = await cliente.invocar("apagar-conta", {});
  } catch (erro) {
    if (naoPublicada(erro)) return { estado: "nao-publicada" };
    return { estado: "erro", mensagem: mensagemDeAuth(erro) };
  }

  if (resposta.error) {
    if (naoPublicada(resposta.error)) return { estado: "nao-publicada" };
    return { estado: "erro", mensagem: mensagemDeAuth(resposta.error) };
  }

  const { apagado, faltou } = lerResultado(resposta.data);
  return faltou.length === 0
    ? { estado: "apagou", apagado }
    : { estado: "faltou", apagado, faltou };
}
