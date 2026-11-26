import { selecao } from "@/dados/esquema";
import { estanteDaLinha, type EstantePublica } from "@/nucleo/compartilhar";
import { ehUuid } from "@/nucleo/ids";

// ---------- o link da estante pública fala com o servidor por aqui (Passo 9j, ADR 0036) ----------
// `perfis_share` é a tabela do token: "só o dono" para ler, criar e mudar
// (RLS conferida em produção em 01/10), e nenhuma política de apagar. O
// app lê e grava SÓ ela — a web grava `perfis` inteiro junto, porque o
// `salvarPerfil` dela serve para tudo; aqui não há perfil para regravar.
//
// Sem fila e sem otimismo, como na web: o que a tela mostra é a resposta
// do servidor. Ligar offline e dizer "ativada" seria mostrar um link que
// não abre; desligar offline e dizer "desativada" seria pior.
export type Resposta = { data: unknown; error: { code?: string; message?: string } | null };

export type LinhaDoLink = { user_id: string; share_enabled?: boolean; share_id?: string };

export type FonteDoLink = {
  ler(userId: string, colunas: string): Promise<Resposta>;
  // upsert pela chave `user_id`: a linha nasce na primeira vez (com o
  // `share_id` que o banco sorteia) e, dali em diante, só a coluna mandada
  // muda.
  gravar(linha: LinhaDoLink, colunas: string): Promise<Resposta>;
};

// ---------- o erro sai sem o `details` ----------
// O erro do PostgREST traz `details`, e numa colisão de chave única ele diz
// o VALOR: "Key (share_id)=(…) already exists". O token é credencial (quem
// o tem abre a estante sem login), e não pode chegar ao log (regra 7). Daqui
// para cima só sobem o código e a mensagem.
export class FalhaDoLink extends Error {
  constructor(
    readonly codigo: string,
    mensagem: string
  ) {
    super(mensagem);
    this.name = "FalhaDoLink";
  }
}

const falha = (erro: NonNullable<Resposta["error"]>) =>
  new FalhaDoLink(String(erro.code ?? ""), String(erro.message ?? ""));

const COLUNAS = selecao("perfis_share", "proprias");

export async function lerEstantePublica(
  fonte: FonteDoLink,
  userId: string
): Promise<EstantePublica> {
  const { data, error } = await fonte.ler(userId, COLUNAS);
  if (error) throw falha(error);
  return estanteDaLinha(data);
}

// Recebe o estado QUERIDO, e não "o contrário do atual": a web lê o banco e
// inverte, e com isso um toque numa tela velha faz o oposto do que estava
// escrito no botão. Mandar o valor torna o toque repetido inofensivo.
export async function definirEstantePublica(
  fonte: FonteDoLink,
  userId: string,
  ligada: boolean
): Promise<EstantePublica> {
  const { data, error } = await fonte.gravar({ user_id: userId, share_enabled: ligada }, COLUNAS);
  if (error) throw falha(error);
  const estado = estanteDaLinha(data);
  // Resposta que não confirma o pedido não é sucesso: a tela diria
  // "ativada" para um link que o servidor não abriu.
  if (data === null || data === undefined || estado.ligada !== ligada) {
    throw new FalhaDoLink("", "o servidor não confirmou a mudança");
  }
  return estado;
}

// ---------- girar o token ----------
// O `girarLinkPublico` da web: um `share_id` novo mata o endereço antigo na
// hora (`estante_publica` e `resumo_publico` procuram por ele). O id nasce
// no aparelho, como na web, e a resposta tem de trazê-lo de volta.
export async function girarLink(
  fonte: FonteDoLink,
  userId: string,
  novoId: string
): Promise<EstantePublica> {
  if (!ehUuid(novoId)) throw new FalhaDoLink("", "o id novo não é um uuid");
  const { data, error } = await fonte.gravar({ user_id: userId, share_id: novoId }, COLUNAS);
  if (error) throw falha(error);
  const estado = estanteDaLinha(data);
  if (estado.shareId !== novoId) throw new FalhaDoLink("", "o servidor não confirmou o link novo");
  return estado;
}
