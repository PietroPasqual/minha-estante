// ---------- O que entra em "exportar todos os meus dados" ----------
// Sem rede: aqui mora o MANIFESTO (o que sai, de onde, e como se filtra
// pela pessoa) e a montagem do arquivo. Quem vai ao banco é o
// `backupService`.
//
// ---------- por que duas exportações, e não uma ----------
// "Exportar estante" é o backup de sempre: as obras, num formato que a
// própria importação lê de volta. É o que quase todo mundo quer.
//
// "Exportar todos os meus dados" é outra coisa: é tudo o que existe
// desta conta no banco — perfil, mensagens, amizades, denúncias, o que
// foi enviado ao Storage. Serve para levar embora, para conferir o que o
// app guarda, e para o dia em que a conta for apagada. Ele NÃO volta
// pela importação, e o arquivo diz isso.
//
// Misturar os dois numa exportação só faria a estante virar um arquivo
// com o histórico de conversa dentro — e ninguém manda a conversa junto
// quando quer levar a estante para outra conta.

/** Como cada tabela é filtrada para a pessoa que exporta. */
export const FONTES = [
  // --- quem é ---
  { chave: "perfil", tabela: "perfis", por: "user_id" },
  { chave: "estante_publica", tabela: "perfis_share", por: "user_id" },
  { chave: "configuracoes_de_meta", tabela: "metas", por: "user_id" },

  // --- o que lê ---
  { chave: "obras", tabela: "obras", por: "user_id" },
  { chave: "anotacoes", tabela: "obras_notas", por: "user_id" },
  { chave: "colecoes", tabela: "colecoes", por: "user_id" },

  // Cada marcação de capítulo, com data: é o histórico que desenha a
  // sequência e o mapa de calor.
  { chave: "sessoes_de_leitura", tabela: "leituras", por: "user_id" },

  // --- com quem ---
  // Amizade e seguir têm DOIS lados, e os dois são dado desta pessoa:
  // quem ela adicionou e quem a adicionou.
  { chave: "amizades", tabela: "amizades", ou: ["de", "para"] },
  { chave: "seguidores", tabela: "seguidores", ou: ["seguidor", "seguido"] },
  { chave: "mensagens", tabela: "mensagens", ou: ["de", "para"] },

  // Grupo é do grupo, não da pessoa: a RLS já entrega só os de que ela
  // participa, e filtrar por `user_id` aqui devolveria vazio.
  { chave: "grupos", tabela: "grupos" },
  { chave: "grupos_membros", tabela: "grupo_membros" },
  { chave: "grupos_mensagens", tabela: "grupo_mensagens" },

  // --- o que publicou ---
  { chave: "publicacoes", tabela: "atividades", por: "user_id" },
  { chave: "comentarios", tabela: "comentarios", por: "user_id" },
  { chave: "curtidas_em_obras", tabela: "curtidas", por: "user_id" },
  { chave: "curtidas_em_publicacoes", tabela: "curtidas_atividade", por: "user_id" },

  // --- o resto ---
  // A política é "cada um vê as próprias": não precisa de filtro, e
  // filtrar por um nome de coluna errado devolveria vazio em silêncio.
  { chave: "denuncias_feitas", tabela: "denuncias" },
  { chave: "aparelhos_com_aviso", tabela: "push_inscricoes", por: "user_id" },
  { chave: "visitas_ao_perfil", tabela: "visitas", por: "dono" },
];

export const VERSAO_COMPLETA = 1;

/**
 * Os arquivos que esta pessoa enviou, deduzidos do que as linhas
 * apontam. O Storage não é listado direto: os baldes são públicos para
 * leitura, e uma listagem daria os arquivos de todo mundo.
 *
 * São REFERÊNCIAS, e não os arquivos: um JSON com as imagens dentro
 * passaria de centenas de MB. As URLs continuam valendo enquanto a conta
 * existir — e o arquivo diz isso.
 */
export function arquivosEnviados({ perfil = [], obras = [], comentarios = [] } = {}) {
  const urls = [
    ...(perfil || []).map((p) => p && p.avatar_url),
    ...(obras || []).map((o) => o && o.cover_url),
    ...(comentarios || []).map((c) => c && c.imagem_url),
  ].filter((u) => typeof u === "string" && u.includes("/storage/v1/object/"));
  return [...new Set(urls)];
}

/**
 * Monta o arquivo final.
 *
 * `incompleto` não é enfeite: uma tabela que o servidor recusou tem de
 * aparecer, senão a pessoa guarda um arquivo achando que ele tem tudo. É
 * o mesmo princípio do resumo da importação — a ausência silenciosa é
 * que era o problema.
 */
/**
 * @param {{ dados?: Record<string, any[]>,
 *           erros?: { o_que: string, motivo: string }[],
 *           quando?: Date }} [entrada]
 */
export function montarCompleto({ dados = {}, erros = [], quando = new Date() } = {}) {
  const contagem = {};
  for (const chave of Object.keys(dados)) {
    contagem[chave] = Array.isArray(dados[chave]) ? dados[chave].length : 0;
  }

  return {
    app: "Estanty",
    tipo: "dados-completos",
    versao: VERSAO_COMPLETA,
    exportado_em: quando.toISOString(),
    // Dito no arquivo, e não só na tela: quem abrir isto daqui a um ano
    // precisa saber que não é um backup restaurável.
    aviso:
      "Este arquivo é uma cópia dos seus dados, para leitura. Ele NÃO é " +
      "restaurável pela importação do app — para isso, use 'Exportar estante'.",
    completo: erros.length === 0,
    ...(erros.length ? { incompleto: erros } : {}),
    contagem,
    arquivos_enviados: arquivosEnviados(dados),
    dados,
  };
}

/** O nome do arquivo, com a data. */
export const nomeDoArquivo = (quando = new Date()) =>
  `estanty-meus-dados-${quando.toISOString().slice(0, 10)}.json`;
