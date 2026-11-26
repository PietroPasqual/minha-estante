import { erroDeRede, type ErroBruto } from "@/nucleo/fila-regras";
import { ehUuid } from "@/nucleo/ids";

// ---------- a estante pública pela folha do sistema (Passo 9j, ADR 0036) ----------
// O `EstantePublicaCard` da web, no app: ligar e desligar o link só de
// leitura, mandá-lo pela folha de compartilhar do sistema e gerar um novo.
// Aqui moram as regras que não falam com nada: o endereço, o que vai na
// folha, o estado que a linha de `perfis_share` vira e as frases. Ler e
// gravar é de `recursos/compartilhar`.

// O site é a web de produção. O link da recuperação de senha
// (`DESTINO_DA_RECUPERACAO`) sai desta mesma constante.
export const SITE = "https://estanty.com.br";

// O endereço que a web monta: `${location.origin}${location.pathname}?share=`
// — no site, a raiz. É o que o `_middleware.js` da web lê para montar a
// prévia do cartão no WhatsApp, e o que o `App.jsx` abre antes do login.
//
// Só um uuid vira link: `share_id` é `uuid not null` no banco, e qualquer
// outra coisa seria um endereço que abre a página de "link errado".
export const linkDaEstante = (shareId: unknown): string | null =>
  ehUuid(shareId) ? `${SITE}/?share=${shareId}` : null;

// ---------- o estado da tela é o que o servidor disse ----------
// Sem linha é desligada e sem link: em 01/10, 53 das 71 contas ainda não
// tinham linha em `perfis_share` (ela nasce na primeira vez que a pessoa
// liga). Qualquer valor que não seja `true` é desligada — a mesma falha
// fechada do `visibilidadeDeColecao` da web.
export type EstantePublica = { shareId: string | null; ligada: boolean };

export function estanteDaLinha(linha: unknown): EstantePublica {
  const l = (linha ?? {}) as Record<string, unknown>;
  return { shareId: ehUuid(l.share_id) ? l.share_id : null, ligada: l.share_enabled === true };
}

// ---------- o que vai na folha ----------
// A web manda `{ title: "Estanty", text: "Minha estante no Estanty", url }`
// para o `navigator.share`. No app, o `Share` do React Native separa as
// plataformas: o iOS tem campo próprio para o endereço (e mostra a prévia
// do link no topo da folha); o Android só leva `message`, e o endereço vai
// dentro do texto — sem isso, quem recebe ganharia uma frase sem link.
export const TITULO_DA_FOLHA = "Estanty";
export const TEXTO_DA_ESTANTE = "Minha estante no Estanty";

export type ConteudoDaFolha = {
  conteudo: { message: string; url?: string; title?: string };
  opcoes: { dialogTitle?: string; subject?: string };
};

export function conteudoDaFolha(plataforma: string, link: string): ConteudoDaFolha {
  if (plataforma === "ios") {
    return {
      conteudo: { message: TEXTO_DA_ESTANTE, url: link },
      opcoes: { subject: TITULO_DA_FOLHA },
    };
  }
  return {
    conteudo: { title: TITULO_DA_FOLHA, message: `${TEXTO_DA_ESTANTE}\n${link}` },
    opcoes: { dialogTitle: TITULO_DA_FOLHA },
  };
}

// Os três retornos da web viram dois aqui. "Compartilhado" e "cancelado"
// não pedem aviso nenhum (quem cancelou desistiu de propósito, e um aviso
// ali seria discordar dela); o "copiado" da web não existe, porque a folha
// do sistema já tem o Copiar dela, nas duas plataformas. Só a falha fala.
// O Android nunca devolve `dismissedAction`: lá, fechar a folha é
// "compartilhado", e está certo não dizer nada.
export type ResultadoDaFolha = "compartilhado" | "cancelado" | "falhou";

export const resultadoDaFolha = (acao: unknown): ResultadoDaFolha =>
  acao === "dismissedAction" ? "cancelado" : "compartilhado";

// ---------- as frases ----------
// As de sucesso são as da web. As de falha separam "sem conexão" do resto:
// esta tela não tem fila — ligar e desligar um link público é configuração
// da conta, e dizer "desativada" offline, com o link ainda aberto no
// servidor, seria a pior mentira possível aqui. Nenhuma frase de falha diz
// "nada mudou": uma gravação cuja resposta se perdeu pode ter chegado, e
// quem conta o estado é a releitura que a tela faz depois.
export const FRASES = {
  ligada: "Estante pública ativada!",
  desligada: "Estante pública desativada.",
  girado: "Link novo gerado. O anterior parou de funcionar.",
  folhaFalhou:
    "Não foi possível abrir o compartilhamento. Toque e segure o link acima para copiar.",
} as const;

export type AcaoDoLink = "ler" | "alterar" | "girar";

const SEM_REDE: Record<AcaoDoLink, string> = {
  ler: "Sem conexão. A estante pública só pode ser vista e mudada com internet.",
  alterar: "Sem conexão. Não deu para alterar a estante pública.",
  girar: "Sem conexão. Não deu para gerar um link novo.",
};

const OUTRA: Record<AcaoDoLink, string> = {
  ler: "Não foi possível ler a sua estante pública.",
  alterar: "Não foi possível alterar a estante pública.",
  girar: "Não foi possível gerar um link novo.",
};

export const fraseDaFalha = (acao: AcaoDoLink, erro: ErroBruto): string =>
  (erroDeRede(erro) ? SEM_REDE : OUTRA)[acao];

// ---------- o aviso do link antigo ----------
// O texto e a chave são os da web (`EstantePublicaCard`): até agosto de
// 2026 o token podia ser lido por qualquer pessoa logada, e não há data na
// linha para saber quem é dessa época — então o aviso vai para todo mundo
// que tem link, uma vez por conta neste aparelho.
export const chaveDoAvisoDoLinkAntigo = (userId: string): string => `aviso-link-antigo:${userId}`;

export const AVISO_DO_LINK_ANTIGO =
  "Até agosto de 2026, o endereço da estante pública podia ser visto por outras pessoas com conta no Estanty, mesmo sem você ter mandado o link para ninguém. Se a sua conta é dessa época, gerar um link novo resolve — o antigo para de funcionar na hora, e vale gerar mesmo se você não lembrar quando criou a conta.";
