// @ts-check

/**
 * Uma linha de `atividades` como o feed a lê, mais o `original` que o
 * `paginaDoFeed` PENDURA nela depois — ver o comentário de lá. Não é
 * coluna do banco, e por isso não mora no tipos/tabelas.js: é um
 * enriquecimento desta camada.
 * @typedef {Record<string, any> & { id: string, user_id: string, tipo: string,
 *   repost_de?: string|null, original?: Record<string, any>|null }} EventoDoFeed
 */

/** @typedef {{ n: number, eu: boolean }} Contagem */
import { sb } from "../lib/supabase";
import { TIPOS_DO_FEED } from "../lib/feed";

// ---------- Camada de serviço: Feed ----------
// A tabela `atividades` só existe depois de rodar o
// supabase/atividades.sql. Até lá tudo aqui falha em silêncio, e é o
// certo: não publicar um evento social não pode impedir alguém de
// marcar um capítulo.

// Publica uma leva de eventos. Um insert só, e não um por evento:
// adicionar dez obras em lote seria dez requisições para gerar uma
// linha de feed.
/**
 * @param {Record<string, any>[]|null|undefined} eventos
 * @returns {Promise<void>}
 */
export async function publicarAtividades(eventos) {
  const linhas = (eventos || []).filter((e) => e && e.tipo);
  if (!linhas.length) return;
  const { error } = await sb.from("atividades").insert(
    linhas.map((e) => ({
      // ---------- o id vem da FILA quando vem da fila ----------
      // Mesma razão do `registrarLeituraNoBanco`: sem ele, duas abas
      // enviando o mesmo evento adiado publicam dois "terminou" no feed
      // de quem te segue. Com ele, o segundo bate na chave primária de
      // `atividades` e o 23505 é lido como "já chegou".
      ...(e.id ? { id: e.id } : {}),
      tipo: e.tipo,
      obra_id: e.obra_id || null,
      // O assunto do `listou`. Nulo em todos os outros tipos, e o CHECK
      // do banco exige exatamente isso — ver listas-publicas.sql.
      colecao: e.colecao || null,
      // O assunto do `repostou`: o id do original. Ver repost.sql.
      repost_de: e.repost_de || null,
      dados: e.dados || {},
      // `created_at` vai junto quando o evento veio da fila: sem ele o
      // banco põe `now()`, que é a hora da SINCRONIZAÇÃO. O que
      // aconteceu na sexta apareceria no feed como se fosse de segunda.
      ...(e.quando ? { created_at: e.quando } : {}),
    }))
  );
  if (error) throw error;
}

// ---------- A página do feed ----------
// Cursor em (created_at, id) e nunca offset — ver o índice em
// supabase/atividades.sql para a medição que sustenta isso.
//
// O join de obras é FROUXO (sem `!inner`), e isso mudou por causa do
// `listou`: ele não é sobre uma obra e tem `obra_id` nulo, então o join
// estrito o descartava — a lista publicada nunca chegava ao feed.
//
// O que o `!inner` fazia (sumir com o evento cuja obra a RLS esconde)
// não se perdeu: virou regra no `agruparFeed`. Está lá, e não aqui,
// porque a página precisa voltar CRUA — `temMais` e `cursorDe` decidem a
// paginação pela contagem que o banco devolveu.
// O `original` de um repost NÃO vem como embed (`atividades` se
// consultando por dentro, via `repost_de`) — chegou a ser assim, mas um
// AUTO-join numa tabela com RLS pode voltar vazio SEM ERRO NENHUM,
// mesmo quando a linha existe e é visível (medido em produção: os
// posts gravavam certo no banco e nunca voltavam na consulta, sem
// nenhum erro pra investigar). Por segurança, o original é uma SEGUNDA
// consulta, só pelos ids que apareceram na página — mais uma ida ao
// banco por página com repost, mas sempre correto.
/**
 * @param {string[]|null|undefined} ids
 * @param {{ created_at?: string, id?: string }|null} [cursor]
 * @param {number} [limite]
 * @returns {Promise<EventoDoFeed[]>}
 */
export async function paginaDoFeed(ids, cursor, limite = 20) {
  if (!ids || !ids.length) return [];
  let q = sb
    .from("atividades")
    .select(
      "id,user_id,tipo,obra_id,colecao,dados,created_at,repost_de,obras(id,name,tipo,cover_url)"
    )
    .in("user_id", ids)
    // ---------- só o que a pessoa viu ou está vendo ----------
    // A lista fechada mora no `lib/feed.js`, com o porquê de cada
    // exclusão. Ela é aplicada AQUI, e não só na tela, por causa da
    // paginação: sem o filtro no banco, uma página de 20 podia voltar
    // com 18 `adicionou` de uma importação em lote e render duas linhas
    // — o `temMais` continuaria dizendo "tem mais" e o feed andaria aos
    // trancos. Filtrado no banco, as 20 que voltam são 20 que aparecem.
    //
    // O `somenteLeituras` do agrupamento continua valendo por cima: ele
    // é a guarda para o que não passou por aqui (cache, teste, caminho
    // novo).
    .in("tipo", TIPOS_DO_FEED)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(limite);

  // A forma composta `(created_at, id) < (a, b)` não existe no
  // PostgREST, então ela vira o mesmo em OR: ou a data é menor, ou a
  // data empata e o id é menor. É o que o índice composto atende.
  if (cursor && cursor.created_at && cursor.id) {
    q = q.or(
      `created_at.lt.${cursor.created_at},and(created_at.eq.${cursor.created_at},id.lt.${cursor.id})`
    );
  }

  const { data, error } = await q;
  if (error) throw error;
  // O tipo do `select()` não conhece o `original`, que é pendurado
  // logo abaixo — ver o `EventoDoFeed` no topo. A conversão diz o que
  // esta função DEVOLVE, e não o que a consulta trouxe.
  const pagina = /** @type {EventoDoFeed[]} */ (data || []);

  // ---------- este bloco está DORMENTE, e fica ----------
  // `repostou` não está mais no `TIPOS_DO_FEED`, então nenhuma linha
  // desta página tem `repost_de` e o `if` abaixo nunca entra. Não foi
  // apagado porque o que ele resolve é um problema de BANCO (o auto-join
  // com RLS que voltava vazio sem erro, medido em produção e explicado
  // logo acima) — e essa medição é cara de refazer. Custa uma passada
  // por uma lista que já está na memória.
  const idsDosOriginais = [...new Set(pagina.filter((e) => e.repost_de).map((e) => e.repost_de))];
  if (idsDosOriginais.length) {
    const { data: originais } = await sb
      .from("atividades")
      .select("id,user_id,tipo,obra_id,dados,created_at,obras(id,name,tipo,cover_url)")
      .in("id", idsDosOriginais);
    // Falha aqui não derruba a página inteira: sem os originais, os
    // reposts ficam sem `original` (o `originalVisivel` do
    // agruparFeed já sabe tratar isso como "escondido").
    const porId = new Map((originais || []).map((o) => [o.id, o]));
    pagina.forEach((e) => {
      if (e.repost_de) e.original = porId.get(e.repost_de) || null;
    });
  }

  return pagina;
}

// ---------- Curtir um post ----------
// Mesmo desenho de `curtidasDe`/`alternarCurtida` em socialService.js,
// só que a chave é `atividade_id` em vez de `obra_id` — ver
// supabase/curtidas-atividade.sql para por que são tabelas diferentes.
// ---------- as três contagens, numa consulta ----------
// `curtidasDaPagina`, `comentariosContagemDaPagina` e `repostsDaPagina`
// baixavam LINHA POR LINHA para o navegador contar. Um post com 500
// comentários trazia 500 linhas para produzir um número — ou seja, o
// feed ficava mais lento exatamente quando havia mais o que ver.
//
// Ver supabase/contagens-do-feed.sql. Devolve `null` quando o banco
// ainda não tem a função, e aí quem chama usa as três de sempre.
/**
 * @param {string[]} atividadeIds
 * @returns {Promise<{curtidas: object, comentarios: object, reposts: object}|null>}
 */
export async function contagensDaPagina(atividadeIds) {
  if (!atividadeIds || !atividadeIds.length) {
    return { curtidas: {}, comentarios: {}, reposts: {} };
  }
  const { data, error } = await sb.rpc("contagens_do_feed", { p_ids: atividadeIds });
  if (error) {
    if (error.code === "42883" || error.code === "PGRST202") return null;
    throw error;
  }
  /** @type {Record<string, Contagem>} */
  const curtidas = {};
  /** @type {Record<string, number>} */
  const comentarios = {};
  /** @type {Record<string, Contagem>} */
  const reposts = {};
  for (const l of data || []) {
    // A mesma forma que as três funções antigas devolviam, para as telas
    // não precisarem saber de onde o número veio.
    curtidas[l.atividade_id] = { n: Number(l.curtidas) || 0, eu: !!l.eu_curti };
    comentarios[l.atividade_id] = Number(l.comentarios) || 0;
    reposts[l.atividade_id] = { n: Number(l.reposts) || 0, eu: !!l.eu_repostei };
  }
  return { curtidas, comentarios, reposts };
}

/**
 * @param {string[]|null|undefined} atividadeIds
 * @param {string|null|undefined} meuId
 * @returns {Promise<Record<string, Contagem>>}
 */
export async function curtidasDaPagina(atividadeIds, meuId) {
  if (!atividadeIds || !atividadeIds.length) return {};
  const { data } = await sb
    .from("curtidas_atividade")
    .select("atividade_id,user_id")
    .in("atividade_id", atividadeIds);
  /** @type {Record<string, Contagem>} */
  const mapa = {};
  (data || []).forEach((c) => {
    mapa[c.atividade_id] = mapa[c.atividade_id] || { n: 0, eu: false };
    mapa[c.atividade_id].n++;
    if (c.user_id === meuId) mapa[c.atividade_id].eu = true;
  });
  return mapa;
}

/**
 * @param {string} atividadeId
 * @param {boolean} jaCurtiu
 * @param {string} meuId
 */
export async function alternarCurtidaAtividade(atividadeId, jaCurtiu, meuId) {
  if (jaCurtiu) {
    await sb
      .from("curtidas_atividade")
      .delete()
      .eq("atividade_id", atividadeId)
      .eq("user_id", meuId);
  } else {
    const { error } = await sb.from("curtidas_atividade").insert({ atividade_id: atividadeId });
    if (error) throw error;
  }
}

// ---------- Repostar ----------
// Ao contrário de curtir, o repost É um evento novo em `atividades` —
// ver o cabeçalho de repost.sql. `repostsDaPagina` conta pelo id do
// ORIGINAL, não pelo id da linha de repost: "quantas vezes ESTE post
// foi repostado" e "eu já repostei ESTE post" são as duas perguntas que
// o botão faz, não importa por qual repost específico a resposta veio.
/**
 * @param {string[]|null|undefined} atividadeIds
 * @param {string|null|undefined} meuId
 * @returns {Promise<Record<string, Contagem>>}
 */
export async function repostsDaPagina(atividadeIds, meuId) {
  if (!atividadeIds || !atividadeIds.length) return {};
  const { data } = await sb
    .from("atividades")
    .select("repost_de,user_id")
    .eq("tipo", "repostou")
    .in("repost_de", atividadeIds);
  /** @type {Record<string, Contagem>} */
  const mapa = {};
  (data || []).forEach((r) => {
    mapa[r.repost_de] = mapa[r.repost_de] || { n: 0, eu: false };
    mapa[r.repost_de].n++;
    if (r.user_id === meuId) mapa[r.repost_de].eu = true;
  });
  return mapa;
}

// `legenda` vazia é o repost simples; preenchida é o "citar" — mesma
// distinção de `eventoDeRepost` em lib/feed.js (usado por quem publica
// pelo estanteSlice; este caminho é mais direto, como o `comentar`
// acima). O índice único de repost.sql recusa a segunda vez sozinho; o
// app não precisa conferir antes.
/**
 * @param {string} originalId
 * @param {string} [legenda] vazia é repost simples; preenchida é "citar"
 */
export async function repostar(originalId, legenda) {
  if (!originalId) return;
  const limpo = (legenda || "").trim();
  const { error } = await sb
    .from("atividades")
    .insert({ tipo: "repostou", repost_de: originalId, dados: limpo ? { legenda: limpo } : {} });
  if (error) throw error;
}

/**
 * @param {string} originalId
 * @param {string} meuId
 */
export async function desfazerRepost(originalId, meuId) {
  await sb
    .from("atividades")
    .delete()
    .eq("repost_de", originalId)
    .eq("user_id", meuId)
    .eq("tipo", "repostou");
}

// A CONTAGEM de comentários de toda a página, numa leva só — para o
// botão já nascer com o número certo ("💬 3") sem abrir a conversa. Os
// TEXTOS continuam sob demanda: ver `comentariosDe`.
/**
 * @param {string[]|null|undefined} atividadeIds
 * @returns {Promise<Record<string, number>>}
 */
export async function comentariosContagemDaPagina(atividadeIds) {
  if (!atividadeIds || !atividadeIds.length) return {};
  const { data } = await sb
    .from("comentarios")
    .select("atividade_id")
    .in("atividade_id", atividadeIds);
  /** @type {Record<string, number>} */
  const mapa = {};
  (data || []).forEach((c) => {
    mapa[c.atividade_id] = (mapa[c.atividade_id] || 0) + 1;
  });
  return mapa;
}

// ---------- Comentar um post ----------
// Carregado só do post que se abre, nunca de todos de uma vez — a
// página do feed já vem crua (ver o comentário acima), e pré-buscar
// comentário de posts que ninguém vai abrir seria trabalho jogado fora.
/**
 * @param {string} atividadeId
 * @returns {Promise<Record<string, any>[]>}
 */
export async function comentariosDe(atividadeId) {
  const { data, error } = await sb
    .from("comentarios")
    .select("id,atividade_id,user_id,texto,imagem_url,created_at")
    .eq("atividade_id", atividadeId)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return data || [];
}

/**
 * @param {string} atividadeId
 * @param {string} texto
 */
export async function comentar(atividadeId, texto) {
  const { data, error } = await sb
    .from("comentarios")
    .insert({ atividade_id: atividadeId, texto })
    .select("id,atividade_id,user_id,texto,imagem_url,created_at")
    .single();
  if (error) throw error;
  return data;
}

// ---------- Em alta esta semana ----------
// Lê a tabela PRONTA (`em_alta`), não `atividades`. Duas razões, e as
// duas estão no cabeçalho do supabase/em-alta.sql: o `feed-desligado.sql`
// fechou a leitura pública de `atividades`, e agregar sete dias a cada
// abertura da tela seria a única consulta do app cujo custo cresce com o
// app inteiro em vez de com os amigos de cada pessoa.
//
// O piso de três pessoas distintas mora no banco — na constraint da
// tabela, na função que grava e na que lê. Aqui não há regra nenhuma, e
// isso é o certo: a chave anon está no bundle.
//
// ---------- a função pode não existir ainda ----------
// Mesmo desenho do `notasDaComunidade`. Antes de o SQL ser rodado, a
// aba mostra o estado vazio em vez de um erro.
//
// ---------- e AUSÊNCIA não é FALHA ----------
// As duas funções aqui embaixo engoliam todo erro e devolviam `[]`. Na
// tela isso virava uma frase só — "ainda sem nada em alta" — para duas
// situações opostas: ninguém mexeu em nada nesta semana (verdade, e não
// há o que fazer) e a consulta não completou (mentira, e há: tentar de
// novo).
//
// Agora só o caso conhecido vira lista vazia: a função não existir, que é
// o SQL ainda não rodado e é, de fato, ausência de conteúdo. Qualquer
// outro erro SOBE, e quem desenha decide o que dizer.
let temEmAlta = true;

/** @param {{ code?: string, message?: string }|null|undefined} erro */
const semEmAlta = (erro) =>
  !!erro &&
  (erro.code === "42883" ||
    erro.code === "PGRST202" ||
    /could not find|schema cache/i.test(erro.message || ""));

/**
 * @returns {Promise<{ midia_id: string, titulo: string, capa_url: string|null,
 *                     tipo: string, n_pessoas: number, janela_fim: string }[]>}
 */
export async function emAltaAgora() {
  if (!temEmAlta) return [];
  const { data, error } = await sb.rpc("em_alta_agora", {});
  if (error) {
    // SQL não rodado: ausência de conteúdo, e uma tentativa perdida por
    // sessão. Insistir a cada abertura da aba seria pedir de novo o que
    // já se sabe que não existe.
    if (semEmAlta(error)) {
      temEmAlta = false;
      return [];
    }
    throw error;
  }
  return data || [];
}

// ---------- as mais populares de sempre ----------
// A irmã sem janela da `em_alta_agora`. Mesmo desenho de tolerância, e
// pela mesma razão: antes de o supabase/populares-de-sempre.sql ser
// rodado a função não existe, e a tira some em vez de virar erro.
//
// Bandeira SEPARADA da `temEmAlta`: são dois arquivos SQL independentes,
// e quem rodou um e não o outro tem de continuar com a metade que
// funciona. Uma bandeira só desligaria as duas ao primeiro 404.
let temPopulares = true;

/**
 * `total` é a mediana de `obras.last_chapter` entre quem tem a obra, e
 * vem nulo quando ninguém preencheu — a tela não escreve a linha. O
 * cabeçalho do SQL explica por que mediana e não máximo.
 *
 * @returns {Promise<{ midia_id: string, titulo: string, capa_url: string|null,
 *                     tipo: string, n_pessoas: number, total: number|null }[]>}
 */
export async function popularesDeSempre() {
  if (!temPopulares) return [];
  // Sem argumento: o teto de dez é do ARQUIVO, e repetir o número aqui
  // criaria um segundo lugar para mudá-lo — e um dia os dois discordam.
  const { data, error } = await sb.rpc("populares_de_sempre", {});
  if (error) {
    if (semEmAlta(error)) {
      temPopulares = false;
      return [];
    }
    throw error;
  }
  return data || [];
}
