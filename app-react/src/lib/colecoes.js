// ---------- Publicar uma coleção ----------
// Coleção, aqui, é a pasta que a estante já mostra: duas ou mais obras
// com o mesmo `obras.serie` (a regra mora em lib/pastas.js). Este
// arquivo NÃO cria um segundo jeito de agrupar — ele só responde
// "esta coleção está publicada?" e "dá para publicar esta?".
//
// ---------- por que existe uma tabela `colecoes` ----------
// Coleção não é linha em lugar nenhum: é o resultado de agrupar obras
// pelo texto de `serie`. Então a visibilidade não tinha onde morar. As
// duas saídas eram:
//
//   coluna em `obras`   N linhas guardando UMA configuração. Bastava um
//                       update pegar metade das obras para a coleção
//                       ficar meio publicada — o mesmo defeito que
//                       lib/obras.js e o `carimbarFim` existem para
//                       evitar.
//
//   tabela `colecoes`   uma linha por (dono, nome), guardando só a
//                       visibilidade e o token do link.
//
// A segunda venceu, e ela continua sendo UM conceito de agrupamento
// porque não guarda membro nenhum: quem é da coleção continua sendo
// quem tem aquele `serie`. No dia em que existir `obras.colecao_id`,
// aí sim serão dois conceitos — e não é para existir.
//
// ---------- o nome é a chave, e isso tem consequência ----------
// A linha é achada pelo nome EXATO, sem `trim`, sem baixar caixa. Não é
// desleixo: `agruparEmPastas` agrupa por igualdade exata de string, e
// se aqui a comparação fosse mais frouxa as duas discordariam. "Berserk"
// e "berserk" são DUAS pastas na estante; se virassem uma linha só de
// `colecoes`, publicar uma publicaria a outra sem ninguém pedir.
// Enquanto a chave for a mesma dos dois lados, elas não podem divergir.
//
// O efeito de renomear a pasta cai daí: mudar `serie` obra a obra deixa
// a linha antiga para trás e a coleção nova nasce PRIVADA. Falha
// fechada, que é o único jeito aceitável de uma regra de privacidade
// falhar. A linha órfã que sobra é achável por `colecoesOrfas`.

import { agruparEmPastas } from "./pastas";
import { soAtivas } from "./arquivo";

// ---------- dois estados, não três ----------
// `perfis.visibilidade` tem privado/amigos/publico, e nada disso serve
// aqui. "amigos" não quer dizer nada para uma coleção: amigo aceito já
// vê a estante inteira (ver `podeVerEstante` em lib/relacao.js), então
// publicar para amigos não publicaria nada.
//
// E a palavra "publico" já está tomada: em `perfis` ela quer dizer
// "qualquer pessoa LOGADA". Aqui seria qualquer pessoa com o link, sem
// conta. Mesmo rótulo para alcances diferentes é como se erra na tela de
// privacidade — por isso o estado se chama `link`, que diz o que é.
export const VISIBILIDADES_COLECAO = ["privada", "link"];
export const VISIBILIDADE_COLECAO_PADRAO = "privada";

// ---------- as coleções que existem hoje ----------
// Passa pelo `agruparEmPastas` em vez de repetir o "duas ou mais": o
// limiar é a regra que decide o que a pessoa vê na estante, e tê-lo
// escrito em dois arquivos é garantir que um dia mudem só um.
//
// `soAtivas` primeiro porque a lista publicada não leva arquivada — e
// sem isto o app ofereceria publicar uma coleção de duas arquivadas,
// que abriria um link para uma página vazia.
//
// Recebe a estante INTEIRA, não a lista já filtrada pela tela: a busca
// e as abas mudam o que aparece, e o que está publicado não pode
// depender do que está digitado no campo de busca.
export function colecoesDe(obras) {
  return agruparEmPastas(soAtivas(obras))
    .filter((e) => e.tipo === "pasta")
    .map((e) => ({ nome: e.serie, membros: e.membros }));
}

// ---------- o que o banco diz sobre uma coleção ----------
// `linhas` é o que veio da tabela `colecoes`. Ausente, nulo ou com
// valor que não está na lista cai em privada: quem não rodou o SQL, ou
// está offline, ou recebeu lixo, não publica nada por acidente.
export function visibilidadeDeColecao(linhas, nome) {
  const linha = (linhas || []).find((l) => l && l.nome === nome);
  const v = linha && linha.visibilidade;
  return VISIBILIDADES_COLECAO.includes(v) ? v : VISIBILIDADE_COLECAO_PADRAO;
}

export const colecaoPublicada = (linhas, nome) => visibilidadeDeColecao(linhas, nome) === "link";

// O token do link só existe para coleção publicada. Devolver o token de
// uma coleção privada seria entregar, para a tela, um endereço que o
// servidor vai recusar — e alguém acabaria copiando e mandando.
export function tokenDaColecao(linhas, nome) {
  if (!colecaoPublicada(linhas, nome)) return null;
  const linha = (linhas || []).find((l) => l && l.nome === nome);
  return (linha && linha.share_id) || null;
}

// ---------- dá para publicar esta? ----------
// Só coleção que EXISTE como pasta, isto é, com duas ou mais obras
// ativas. Uma obra sozinha não forma pasta na estante (lib/pastas.js), e
// publicar o que a estante não mostra como coleção seria inventar um
// agrupamento que só a tela de compartilhar conhece.
export function podePublicarColecao(obras, nome) {
  return colecoesDe(obras).some((c) => c.nome === nome);
}

// ---------- coleções publicadas que não existem mais ----------
// Duas maneiras de chegar aqui: renomear a pasta (o `serie` muda nas
// obras e a linha fica apontando para o nome velho) ou tirar obras até
// sobrar menos de duas.
//
// Nos dois casos o link já não entrega nada — a consulta não acha obra
// com aquele nome —, então não há vazamento. O problema é outro: a
// pessoa continua com uma coleção marcada como publicada e SEM tela
// onde despublicar, porque a tela do controle é a da pasta, e a pasta
// não existe mais. Esta função é o que permite listá-las em outro
// lugar e deixar apagar.
export function colecoesOrfas(obras, linhas) {
  const vivas = new Set(colecoesDe(obras).map((c) => c.nome));
  return (linhas || [])
    .filter((l) => l && l.visibilidade === "link" && !vivas.has(l.nome))
    .map((l) => l.nome);
}

// ---------- o que o controle deve dizer ----------
// Uma função só, pelo mesmo motivo do `acaoDeSeguir` em lib/relacao.js:
// se cada tela decidir o rótulo por conta, duas telas acabam dizendo
// coisas diferentes sobre o mesmo estado.
//
// Devolve `null` quando não há o que oferecer — coleção que não dá para
// publicar E não está publicada. A coleção publicada que encolheu
// continua devolvendo ação, senão ela ficaria publicada para sempre.
export function acaoDaColecao(obras, linhas, nome) {
  const publicada = colecaoPublicada(linhas, nome);
  if (!publicada && !podePublicarColecao(obras, nome)) return null;
  return publicada
    ? { acao: "despublicar", rotulo: "Publicada", titulo: "Desativar o link desta lista" }
    : { acao: "publicar", rotulo: "Publicar", titulo: "Criar um link só de leitura desta lista" };
}
