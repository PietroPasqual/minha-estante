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

// ---------- três estados, e nenhum deles se chama "publica" ----------
// `perfis.visibilidade` tem privado/amigos/publico, e nada disso serve
// aqui.
//
//   privada  (padrão) só você
//   link     quem tiver o endereço vê, sem precisar de conta
//   perfil   aparece no seu perfil, para quem já pode ver sua estante
//
// "amigos" continua não querendo dizer nada como ALCANCE: amigo aceito
// já vê a estante inteira (ver `podeVerEstante` em lib/relacao.js).
// `perfil` não é alcance, é LUGAR — ter acesso à estante nunca foi o
// mesmo que saber que a pessoa juntou 40 obras numa lista chamada "para
// reler quando estiver mal". A estante mostra as obras; o perfil mostra
// o recorte.
//
// E a palavra "publico" continua tomada: em `perfis` ela quer dizer
// "qualquer pessoa LOGADA", e aqui o alcance de uma lista no perfil não
// é fixo — é o que `perfis.estante_visivel` disser, porque uma lista é
// um recorte da estante e não pode ser mais aberta que ela. Rótulo de
// alcance seria mentira metade do tempo; `perfil` diz o que é.
//
// Os três são EXCLUSIVOS: uma coluna, um valor. Publicar no perfil
// desliga o link, e vice-versa. Ver o cabeçalho do
// supabase/listas-no-perfil.sql para o porquê de não serem dois
// interruptores.
export const VISIBILIDADES_COLECAO = ["privada", "link", "perfil"];
export const VISIBILIDADE_COLECAO_PADRAO = "privada";

// Os rótulos, num lugar só, porque três estados sem nome inequívoco é
// onde alguém publica no perfil achando que criou um link.
// prettier-ignore
export const ROTULOS_COLECAO = [
  ["privada", "Privada",          "Só você vê esta lista."],
  ["link",    "Só quem tem o link", "Quem tiver o endereço vê, sem precisar de conta."],
  ["perfil",  "No meu perfil",    "Aparece no seu perfil, para quem já pode ver sua estante."],
];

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

// "Está publicada de algum jeito?" — é a pergunta que a lista de órfãs
// faz, e a que decide se há o que despublicar.
export const colecaoPublicada = (linhas, nome) =>
  visibilidadeDeColecao(linhas, nome) !== "privada";

// E as duas perguntas específicas. Elas existem separadas porque as
// consequências são separadas: só uma delas tem token, e só uma delas
// aparece para quem não tem conta.
export const colecaoNoLink = (linhas, nome) => visibilidadeDeColecao(linhas, nome) === "link";
export const colecaoNoPerfil = (linhas, nome) => visibilidadeDeColecao(linhas, nome) === "perfil";

// O token só existe para a coleção que está NO LINK. Devolvê-lo para
// uma lista que está no perfil seria entregar, para a tela, um endereço
// que o servidor vai recusar (a `colecao_publica` exige
// `visibilidade = 'link'`) — e alguém acabaria copiando e mandando.
export function tokenDaColecao(linhas, nome) {
  if (!colecaoNoLink(linhas, nome)) return null;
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
    .filter((l) => l && colecaoPublicada([l], l.nome) && !vivas.has(l.nome))
    .map((l) => l.nome);
}

// ---------- o que o controle deve oferecer ----------
// Uma função só, pelo mesmo motivo do `acaoDeSeguir` em lib/relacao.js:
// se cada tela decidir por conta, duas telas acabam dizendo coisas
// diferentes sobre o mesmo estado.
//
// Deixou de devolver UMA ação porque deixou de ser um interruptor: com
// três estados exclusivos, "o contrário do atual" não existe mais. O
// que ela devolve é a lista inteira e qual está valendo.
//
// `null` quando não há o que oferecer — coleção que não dá para
// publicar E não está publicada. A coleção publicada que encolheu
// continua devolvendo opções, senão ela ficaria publicada para sempre.
export function opcoesDaColecao(obras, linhas, nome) {
  const atual = visibilidadeDeColecao(linhas, nome);
  if (atual === VISIBILIDADE_COLECAO_PADRAO && !podePublicarColecao(obras, nome)) return null;
  return { atual, opcoes: ROTULOS_COLECAO };
}
