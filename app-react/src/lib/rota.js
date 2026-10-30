// ---------- A URL como estado, e nada além disso ----------
// Este arquivo é a gramática do endereço: traduz uma query string para
// `{ secao, abaSocial, modal, config }` e de volta. Nada de React, nada de loja,
// nada de `history` — quem liga as duas pontas é o `hooks/useRota.js`.
//
// ---------- por que não um roteador ----------
// O app tem três seções e uma dúzia de camadas por cima. Um roteador
// traria rotas aninhadas, `<Outlet>`, `loader` e um `<Link>` para
// substituir botões que hoje chamam uma ação da loja — abstração maior
// que o problema. O que faltava era `pushState`/`popstate`, e isso cabe
// em duas funções puras e um hook.
//
// ---------- saneamento, pelo mesmo motivo do `saneiaView` ----------
// A query string vem de fora: de um link velho colado no WhatsApp, de
// alguém digitando à mão, de uma seção que existiu e foi removida (o
// Kanban já foi, e o Feed já esteve fora e voltou). Lida crua,
// `secao=kanban` viraria uma classe `secao-kanban` no `#app-view` e uma
// tela que não tem ramo nenhum na `HomePage` — a pessoa veria a estante
// com o CSS errado e nada explicando. Saneada, ela vira `lib`, que é o
// que a pessoa esperava.

// "alta" entrou como SEÇÃO, e não como aba do social: "For you" é sobre
// o app inteiro, e as outras abas de lá são sobre os SEUS amigos. Ver o
// comentário no BottomNav.jsx.
//
// O id continua "alta" depois de a seção passar a se chamar "For you". O
// nome na tela é redação; o id é endereço — trocá-lo quebraria todo
// `?secao=alta` já colado em algum lugar, e não devolveria nada em
// troca. Mesma disciplina do "lib", que nunca se chamou "lib" na tela.
//
// "feed" voltou. Ele esteve nesta lista, saiu quando a tela foi
// desligada por segurança, e volta agora que a política do banco que
// abria a atividade pública foi derrubada (supabase/feed-desligado.sql).
// Endereços `?secao=feed` guardados no meio do caminho voltam a
// funcionar sozinhos — no intervalo eles caíam em `lib`, que é degradar
// e não falhar.
export const SECOES = ["lib", "feed", "social", "alta", "perfil"];
export const SECAO_PADRAO = "lib";

// "alta" esteve aqui por um dia, como terceira aba, e saiu junto com a
// aba: virou seção (ver `SECOES` acima).
//
// O endereço antigo `?secao=social&aba=alta` não quebra — o `saneia`
// troca o `aba` por "amigos" e a pessoa cai no Social, que é degradar,
// não falhar. Não há alias para ele de propósito: o endereço viveu um
// dia, e uma tabela de nomes velhos que ninguém tem é peso morto que a
// próxima leitura vai tentar entender.
//
// "ranking" entrou em 30/09, quando deixou de ser modal e virou aba ao
// lado da Trilha. O endereço é `?secao=social&aba=ranking`.
export const ABAS_SOCIAIS = ["amigos", "trilha", "ranking"];
export const ABA_SOCIAL_PADRAO = "amigos";

// ---------- os nomes das camadas que aparecem no endereço ----------
// Esta lista é só a GRAMÁTICA: diz quais nomes de modal a URL aceita.
// Quem sabe abrir cada um — e quais não conseguem voltar de uma URL fria,
// porque dependem de uma obra ou de um post que a URL não carrega — é a
// tabela do `useRota.js`. A separação é de propósito: aqui não se importa
// a loja, então aqui não se pode saber o que a loja consegue reabrir.
// ---------- "post" e "repostar" saíram daqui ----------
// Os dois nomes abriam o compositor de texto livre e o de citar. O feed
// deixou de carregar `postou` e `repostou` (ver `TIPOS_DO_FEED` no
// lib/feed.js), e um endereço que ainda abrisse essas telas seria a pior
// versão do problema: a pessoa escreveria, publicaria, e nada apareceria
// em lugar nenhum.
//
// Os arquivos continuam no repositório (`NovoPostModal.jsx`,
// `RepostarModal.jsx`) e as ações continuam na loja — o que saiu foi a
// PORTA, exatamente como o Feed inteiro saiu um dia. Um `?modal=post`
// guardado cai no `saneia` e abre a tela sem camada nenhuma.
export const MODAIS = [
  // A ficha de uma obra da descoberta. Como o `form` e o `historico`,
  // ela não volta de uma URL fria — depende de uma mídia que o endereço
  // não carrega —, e é a tabela do `useRota.js` que sabe disso.
  "ficha",
  "stats",
  "roleta",
  "guia",
  // "ranking" saiu daqui em 30/09: virou aba social (ver `ABAS_SOCIAIS`).
  // O `?modal=ranking` antigo não quebra — `lerRota` o traduz.
  "form",
  "historico",
  "conclusao",
  "recomendar",
  "legenda",
  "comentarios",
  "amigo",
  "amigo-perfil",
  "retrospectiva",
];

// ---------- as portas públicas não pertencem a esta camada ----------
// `?share=` abre a estante de alguém e `?lista=` abre uma coleção
// publicada. As duas entram ANTES da sessão, para quem quase sempre nem
// tem conta, e o `App.jsx` devolve a tela pública antes de qualquer
// outra coisa. Reescrever esse endereço seria trocar o link que a pessoa
// recebeu por um que não leva a lugar nenhum.
export const PORTAS_PUBLICAS = ["share", "lista"];

// ---------- as subtelas de Configurações ----------
// A aba Configurações deixou de ser uma coluna só e virou um índice com
// seis painéis. Cada painel é um degrau: abrir empilha uma entrada e o
// Voltar do aparelho tem de fechar o painel — e não sair do Perfil —,
// que é a mesma promessa que os modais fazem. Por isso ele entra no
// endereço, como `?config=privacidade`.
//
// Só aqui, e não também no `useRota.js`: o `uiSlice.js` importa esta
// lista para sanear o `setPainelConfig`, pelo mesmo motivo do
// `saneiaView` — o valor pode vir de um link velho, e um painel que não
// existe mais tem de cair no índice, não numa tela vazia.
export const PAINEIS_CONFIG = [
  "conta",
  "seguranca",
  "privacidade",
  "notificacoes",
  "aparencia",
  "dados",
];

// As chaves que ESTA camada escreve. Tudo que não está aqui é de outra
// pessoa e passa intocado — ver `escreverRota`.
const CHAVES = ["secao", "aba", "modal", "config"];

const parametros = (search) => new URLSearchParams(search || "");

// ---------- uma porta pública desliga a camada inteira ----------
// Não basta preservar o parâmetro: enquanto ele estiver na URL, esta
// camada não tem opinião nenhuma sobre a tela — o app nem monta a
// `HomePage`. É o hook que consulta isto para não fazer nada.
export function ehPublica(search) {
  const p = parametros(search);
  return PORTAS_PUBLICAS.some((chave) => Boolean(p.get(chave)));
}

const saneia = (valor, aceitos, padrao) => (aceitos.includes(valor) ? valor : padrao);

// ---------- a aba social só descreve alguma coisa DENTRO do social ----------
// Fora dela a aba não muda nada na tela, então guardá-la no endereço
// criaria dois endereços para a mesma tela — e, pior, voltar pelo
// histórico mandaria um `setAbaSocial` que não estava à vista, fechando a
// conversa aberta de brinde (é o que essa ação faz, ver `uiSlice.js`).
//
// Exportada porque o `useRota.js` precisa da MESMA regra para comparar o
// que a loja tem com o que a URL diz. Duas normalizações em dois arquivos
// discordariam no primeiro dia em que uma delas mudasse.
export function normalizar({ secao, abaSocial, modal, config } = {}) {
  const secaoLimpa = saneia(secao, SECOES, SECAO_PADRAO);
  return {
    secao: secaoLimpa,
    abaSocial:
      secaoLimpa === "social"
        ? saneia(abaSocial, ABAS_SOCIAIS, ABA_SOCIAL_PADRAO)
        : ABA_SOCIAL_PADRAO,
    // Modal desconhecido vira "nenhum", e não uma tela de erro: um link
    // de uma versão futura do app aberto numa versão velha tem de cair na
    // seção que ele pede, sem a camada que ela não conhece.
    modal: MODAIS.includes(modal) ? modal : null,
    // A subtela de Configurações segue a regra da aba social: só descreve
    // alguma coisa DENTRO do Perfil. Fora dele é `null`, senão
    // `?secao=lib&config=conta` seria um segundo endereço para a estante
    // — e voltar por ele reabriria um painel que ninguém está vendo.
    // Valor desconhecido cai no índice, pelo motivo do `modal` acima.
    config: secaoLimpa === "perfil" && PAINEIS_CONFIG.includes(config) ? config : null,
  };
}

export function lerRota(search) {
  const p = parametros(search);
  // ---------- o ranking mudou de endereço, e o velho continua valendo ----------
  // Ele foi modal por muito tempo, e `?modal=ranking` está colado em
  // algum lugar. Ao contrário do `aba=alta` (que viveu um dia), este
  // endereço viveu meses — então ele é traduzido para a aba nova em vez
  // de cair no saneamento. Só na LEITURA: `escreverRota` nunca o produz,
  // e a primeira troca de tela já reescreve o endereço no formato novo.
  if (p.get("modal") === "ranking") {
    return normalizar({ secao: "social", abaSocial: "ranking", modal: null, config: null });
  }
  return normalizar({
    secao: p.get("secao"),
    abaSocial: p.get("aba"),
    modal: p.get("modal"),
    config: p.get("config"),
  });
}

// ---------- o que não é nosso passa inteiro ----------
// A segunda metade da assinatura (`search`) existe para isso: além de
// `?share=` e `?lista=`, a divulgação do site trouxe `?utm_source=` e
// afins, e apagá-los na primeira troca de seção estragaria a medição de
// quem chegou por onde. Só as três chaves de `CHAVES` são reescritas.
//
// O padrão sai do endereço em vez de virar `?secao=lib&aba=amigos`: a
// estante é a tela de entrada, e o endereço dela é a raiz.
export function escreverRota(rota, search = "") {
  const { secao, abaSocial, modal, config } = normalizar(rota);
  const p = parametros(search);
  for (const chave of CHAVES) p.delete(chave);

  if (secao !== SECAO_PADRAO) p.set("secao", secao);
  if (abaSocial !== ABA_SOCIAL_PADRAO) p.set("aba", abaSocial);
  if (modal) p.set("modal", modal);
  // `config` já vem `null` fora do perfil (ver `normalizar`), então esta
  // linha sozinha garante que ele só é escrito com `secao=perfil`.
  if (config) p.set("config", config);

  const texto = p.toString();
  return texto ? `?${texto}` : "";
}
