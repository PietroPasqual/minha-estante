// ---------- O vocabulário das denúncias ----------
// Motivos, tipos de alvo e a tradução dos erros do banco. Fica em `lib`
// e não dentro do modal porque três lados precisam da MESMA lista: o
// modal desenha, o serviço valida antes de gastar uma ida ao banco, e o
// `supabase/denuncias.sql` tem os mesmos valores num `check`.
//
// A terceira cópia é a que preocupa, e por isso existe um teste que lê o
// arquivo .sql e compara — divergir aqui significa a tela oferecer um
// motivo que o banco recusa, e o erro só aparece no envio.

/** Os oito motivos, na ordem em que aparecem. `valor` é o que vai ao banco. */
export const MOTIVOS = [
  { valor: "spam", rotulo: "Spam" },
  { valor: "assedio", rotulo: "Assédio" },
  { valor: "ofensivo", rotulo: "Conteúdo ofensivo" },
  { valor: "sexual", rotulo: "Conteúdo sexual inadequado" },
  { valor: "ilegal", rotulo: "Conteúdo ilegal" },
  { valor: "enganosa", rotulo: "Informação enganosa" },
  { valor: "direitos", rotulo: "Violação de direitos autorais" },
  { valor: "outro", rotulo: "Outro" },
];

// ---------- os tipos que TÊM tela ----------
// `publicacao` e `comentario` existem no banco e não estão aqui: o Feed
// está desligado (ver o uiSlice), então não há onde tocar em "Denunciar"
// para eles. Quando o Feed voltar, é esta lista que cresce — o banco já
// aceita, e a função `denunciar` recusa tipo sem tela de propósito.
//
// `depoimento` entrou com a Etapa 10: o texto de um amigo no perfil de
// alguém é a primeira coisa deste app em que o conteúdo mora no perfil
// de quem não o escreveu, e o botão de denunciar está ao lado de cada
// um. O banco ganhou o tipo no `supabase/depoimentos.sql`.
export const TIPOS = ["perfil", "obra", "mensagem", "mensagem_grupo", "depoimento"];

/** O que a tela diz que está sendo denunciado. */
export const NOME_DO_TIPO = {
  perfil: "perfil",
  obra: "obra",
  mensagem: "mensagem",
  mensagem_grupo: "mensagem",
  depoimento: "depoimento",
};

export const LIMITE_DETALHES = 1000;

// ---------- traduzir o erro, e não engolir ----------
// A função do banco levanta mensagens curtas e estáveis (`duplicada`,
// `limite`…). Cada uma vira uma frase que diz o que aconteceu e o que
// fazer. O que NÃO se faz aqui é cair num "algo deu errado" genérico
// para tudo: erro que não distingue causa é erro que ninguém relata.
const MENSAGENS = {
  sem_sessao: "Entre na sua conta para denunciar.",
  duplicada: "Você já denunciou isto. A denúncia anterior ainda está em análise.",
  limite: "Você enviou muitas denúncias na última hora. Tente de novo mais tarde.",
  proprio_conteudo: "Não dá para denunciar o próprio conteúdo.",
  alvo_inexistente: "Este conteúdo não está mais disponível.",
  tipo_invalido: "Este tipo de conteúdo ainda não pode ser denunciado.",
};

/**
 * @param {unknown} erro
 * @returns {string} frase para mostrar a quem denunciou
 */
export function mensagemDoErro(erro) {
  const texto = String((erro && /** @type {any} */ (erro).message) || erro || "");
  for (const chave of Object.keys(MENSAGENS)) {
    if (texto.includes(chave)) return MENSAGENS[chave];
  }
  // Os `check` da tabela chegam com o nome da constraint. Só acontece se
  // o cliente mandar algo fora da lista — ou seja, chamada montada à
  // mão —, e ainda assim a pessoa merece uma frase e não um código.
  if (texto.includes("denuncias_motivo_check")) return "Escolha um motivo da lista.";
  if (texto.includes("denuncias_tamanho_check")) return "Os detalhes ficaram longos demais.";
  return "Não foi possível enviar a denúncia. Tente de novo.";
}

/**
 * Vale a pena perguntar ao banco? Barra o que a função recusaria, sem
 * gastar uma ida — e sem substituir a checagem de lá, que é a que vale.
 * @param {{ tipo?: string, alvoId?: string, motivo?: string, detalhes?: string }} pedido
 * @returns {string} vazio quando está tudo certo
 */
export function problemaNoPedido({ tipo, alvoId, motivo, detalhes } = {}) {
  if (!TIPOS.includes(String(tipo))) return "Este tipo de conteúdo ainda não pode ser denunciado.";
  if (!alvoId) return "Este conteúdo não está mais disponível.";
  if (!MOTIVOS.some((m) => m.valor === motivo)) return "Escolha um motivo da lista.";
  if ((detalhes || "").length > LIMITE_DETALHES) return "Os detalhes ficaram longos demais.";
  return "";
}
