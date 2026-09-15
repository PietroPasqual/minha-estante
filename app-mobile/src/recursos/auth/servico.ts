import { mensagemDeAuth } from "@/nucleo/auth/mensagens";
import { problemaNaSenha } from "@/nucleo/auth/senha";
import { recusaDeIdentidade } from "@/nucleo/auth/identidade";

export type Resposta = { erro: string | null };

export type ClienteDeAuth = {
  signInWithPassword(dados: { email: string; password: string }): PromiseLike<{ error: unknown }>;
  signUp(dados: {
    email: string;
    password: string;
    options?: { data?: Record<string, unknown> };
  }): PromiseLike<{ error: unknown }>;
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
): Promise<Resposta> {
  if (!email.trim() || !senha) return { erro: "Preencha e-mail e senha." };
  const { error } = await cliente.signInWithPassword({
    email: limparEmail(email),
    password: senha,
  });
  return { erro: error ? mensagemDeAuth(error) : null };
}

export async function cadastrar(
  cliente: ClienteDeAuth,
  email: string,
  senha: string,
  nome: string
): Promise<Resposta> {
  if (!email.trim()) return { erro: "Preencha o e-mail." };

  const daSenha = problemaNaSenha(senha);
  if (daSenha) return { erro: daSenha };

  // O nome aparece para estranhos antes de qualquer conversa.
  const recusa = recusaDeIdentidade("O nome", nome.trim());
  if (recusa) return { erro: recusa };

  const { error } = await cliente.signUp({
    email: limparEmail(email),
    password: senha,
    // "Leitor" é o padrão da web para quem não quis dar nome. O @nick fica
    // para depois: ele é opcional, precisa de consulta de disponibilidade, e
    // a tela que o edita ainda não existe aqui.
    options: { data: { display_name: nome.trim() || "Leitor" } },
  });
  return { erro: error ? mensagemDeAuth(error) : null };
}

// ---------- o link da recuperação vai para a WEB, de propósito ----------
// Um link que voltasse para o app precisaria de link universal configurado,
// que depende do Team ID da Apple e da impressão da chave de assinatura do
// Android — decisões que estão com o dono. Mandar para o site funciona hoje:
// a pessoa troca a senha lá e volta ao app para entrar.
//
// Quando o link universal existir, é só esta constante que muda.
export const DESTINO_DA_RECUPERACAO = "https://estanty.com.br";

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
  // O que sai do aparelho ao sair da conta. Cada um é medido no teste.
  cofre(): Promise<void>;
  cacheDeBusca(): Promise<void>;
};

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
export function avisoDePendencias(p: Pendencias): string | null {
  const total = p.pendentes + p.quarentena;
  if (total <= 0) return null;
  const quantas = total === 1 ? "1 alteração" : `${total} alterações`;
  return `${quantas} ainda não subiram. Elas ficam salvas no aparelho e sobem quando você entrar de novo nesta conta.`;
}
