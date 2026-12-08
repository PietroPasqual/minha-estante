// ============================================================
//  Edge Function: consulta o TMDB (themoviedb.org)
//
//  POR QUE ELA EXISTE
//  Série, dorama e filme caíam no AniList, que é catálogo de animação
//  japonesa — o app tinha uma mensagem de desculpa no formulário no
//  lugar de uma busca que funciona. O TMDB cobre exatamente esses três.
//
//  E por que não chamar direto do navegador: o TMDB até manda
//  Access-Control-Allow-Origin, então tecnicamente daria. Mas a chave
//  iria junto, embutida no JavaScript, à vista de qualquer visitante.
//  Aqui ela fica do lado do servidor e nunca sai.
//
//  A CHAVE
//  Vem de uma variável de ambiente, NUNCA do código:
//      npx supabase secrets set TMDB_KEY=<a chave v3>
//
//  Sem ela publicada, esta função devolve { semChave: true } e o app
//  segue com o AniList, como antes — mesma regra da buscar-mangaupdates.
//
//  QUATRO MODOS
//  1. BUSCA por nome (`nome`, `tipo`) — o formulário da estante.
//  2. DESCOBERTA por gênero (`genero` = id numérico do TMDB, `tipo`,
//     `pagina`) — a recomendação do "Para você", que não sabe o nome do
//     que vai sugerir: é isso que ela está tentando descobrir.
//  3. TEMPORADA (`tmdbId`, `temporada`) — os episódios de uma temporada,
//     em pt-BR e en-US, para o "Assistindo" achar o episódio pelo título.
//     De quebra, grava a temporada no índice global `midias_episodios`
//     (service_role; ver supabase/midias-episodios.sql) e devolve
//     `serie: { nomePt, nomeEn, tipo }`, lido do TMDB e nunca do app.
//  4. REVERSA (`modo: "reversa"`, `titulo`, e opcionais `temporada`,
//     `episodio`, `duracaoMin`) — lê esse índice pelo título do episódio,
//     para a Netflix e o Crunchyroll, que não publicam a série. Não usa
//     a chave do TMDB: funciona mesmo sem ela.
//
//  A descoberta é NOVA. Enquanto esta função não for republicada, a
//  versão antiga simplesmente ignora `genero` e cai na busca por nome,
//  que responde 400 ("nome muito curto") — e o app trata isso como
//  "esta fonte não está configurada", sem recomendação de série e filme
//  e sem erro na cara de ninguém. Ou seja: publicar habilita; não
//  publicar não quebra nada.
//
//  Publicar:
//      npx supabase functions deploy buscar-tmdb
//
//  SEM --no-verify-jwt, e isso mudou. "Não toca em dado de ninguém" era
//  verdade e não era o ponto: a chave do TMDB é do projeto, tem cota, e
//  quem só tivesse o endereço podia gastá-la à vontade. Quem chama é o
//  formulário da estante, que só existe depois do login.
//
//  Com isso o GET de conferência precisa do token — no navegador
//  simples ele passa a responder 401. Para conferir:
//      curl -H "Authorization: Bearer SUA-CHAVE-ANON" \
//           ".../functions/v1/buscar-tmdb?nome=Breaking%20Bad&tipo=serie"
//
//  O porteiro (método, tamanho, limite, cache) mora em
//  _compartilhado/porteiro.ts, que é onde ele tem teste.
// ============================================================

import {
  consultarIndice,
  gravarNoIndice,
  linhasDoIndice,
  pedidoReverso,
  serieDoDetalhe,
  tokenDaRequisicao,
  type Ambiente,
  type EpisodioDaTemporada,
  type SerieDoIndice,
} from "../_compartilhado/episodios.ts";
import {
  criarCache,
  criarLimite,
  erroDaFonte,
  erroInterno,
  identificarChamador,
  lerCorpo,
  recusarExcesso,
  recusarMetodo,
  resposta,
  termoDeBusca,
} from "../_compartilhado/porteiro.ts";

const API = "https://api.themoviedb.org/3";

// A tela consulta enquanto a pessoa digita: 30 por minuto cobre digitar
// e corrigir, e não cobre um laço acidental.
const JANELA_MS = 60_000;
const permitir = criarLimite({ janelaMs: JANELA_MS, maximo: 30 });
// Sincronizar temporadas em "lendo" não consome a cota de busca do formulário.
const permitirTemporada = criarLimite({ janelaMs: JANELA_MS, maximo: 60 });
// A busca reversa sai de um episódio terminado, não de digitação: 30 por
// minuto cobre uma maratona com folga e não cobre um laço.
const permitirReversa = criarLimite({ janelaMs: JANELA_MS, maximo: 30 });

// Meia hora. Catálogo de filme e série muda de mês em mês, e a mesma
// obra é procurada muitas vezes pela mesma pessoa.
const cache = criarCache<unknown>({ ttlMs: 30 * 60_000 });

// Episódios de uma temporada mudam raramente: 6 horas em memória da função.
const cacheTemporada = criarCache<unknown>({ ttlMs: 6 * 60 * 60_000 });

// Nome e tipo da série, para o índice global: um detalhe por série por
// instância da função, e não um por temporada.
const cacheSerie = criarCache<SerieDoIndice | null>({ ttlMs: 24 * 60 * 60_000 });

const ambiente: Ambiente = { get: (nome) => Deno.env.get(nome) };

// Gravar no índice não pode atrasar a resposta ao app. No Supabase o
// `EdgeRuntime.waitUntil` mantém a instância viva até a promessa acabar;
// fora dele (teste local), a promessa corre solta.
function emSegundoPlano(promessa: Promise<unknown>) {
  const runtime = (globalThis as { EdgeRuntime?: { waitUntil(p: Promise<unknown>): void } })
    .EdgeRuntime;
  if (runtime?.waitUntil) runtime.waitUntil(promessa);
  else promessa.catch(() => undefined);
}

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

const json = (corpo: unknown, status = 200) => resposta(corpo, status, CORS);

type EpisodioTemporada = EpisodioDaTemporada;

async function buscarSerie(chave: string, tmdbId: string): Promise<SerieDoIndice | null> {
  const naMemoria = cacheSerie.ler(tmdbId);
  if (naMemoria !== undefined) return naMemoria;
  try {
    const res = await fetch(
      `${API}/tv/${encodeURIComponent(tmdbId)}?api_key=${chave}&language=pt-BR` +
        "&append_to_response=translations"
    );
    if (!res.ok) return null;
    const serie = serieDoDetalhe(await res.json());
    cacheSerie.gravar(tmdbId, serie);
    return serie;
  } catch {
    return null;
  }
}

async function buscarTemporada(chave: string, tmdbId: string, temporada: number) {
  const chaveDoCache = `temporada:${tmdbId}:${temporada}`;
  const naMemoria = cacheTemporada.ler(chaveDoCache);
  if (naMemoria !== undefined) return json(naMemoria);

  const base = `${API}/tv/${encodeURIComponent(tmdbId)}/season/${temporada}?api_key=${chave}`;
  const [resPt, resEn, serie] = await Promise.all([
    fetch(`${base}&language=pt-BR`),
    fetch(`${base}&language=en-US`).catch(() => null),
    buscarSerie(chave, tmdbId),
  ]);

  if (resPt.status === 429) return json({ limite: true }, 429);
  if (resPt.status === 404) return json({ tmdbId, temporada, episodios: [] });
  if (!resPt.ok) return erroDaFonte(CORS);

  const dadosPt = await resPt.json();
  const listaPt = Array.isArray(dadosPt?.episodes) ? dadosPt.episodes : [];

  const nomesEn = new Map<number, string>();
  if (resEn && resEn.ok) {
    try {
      const dadosEn = await resEn.json();
      const listaEn = Array.isArray(dadosEn?.episodes) ? dadosEn.episodes : [];
      for (const ep of listaEn as Record<string, unknown>[]) {
        const numero = Number(ep?.episode_number);
        const nome = typeof ep?.name === "string" ? ep.name.trim() : "";
        if (Number.isInteger(numero) && numero >= 1 && nome) {
          nomesEn.set(numero, nome);
        }
      }
    } catch {
      // Degrada graciosamente para pt-BR se a leitura de en-US falhar.
    }
  }

  const episodios: EpisodioTemporada[] = [];
  for (const ep of listaPt as Record<string, unknown>[]) {
    const numero = Number(ep?.episode_number);
    const nomePt = typeof ep?.name === "string" ? ep.name.trim() : "";
    const duracao = Number(ep?.runtime);
    if (!Number.isInteger(numero) || numero < 1 || !nomePt) continue;
    const nomeEn = nomesEn.get(numero);
    const item: EpisodioTemporada = {
      numero,
      nomePt,
      duracaoMin: Number.isFinite(duracao) && duracao > 0 ? Math.round(duracao) : null,
    };
    if (nomeEn && nomeEn !== nomePt) {
      item.nomeEn = nomeEn;
    }
    episodios.push(item);
  }

  // O app lê `episodios` como sempre; `serie` é campo novo, e quem não o
  // conhece simplesmente o ignora.
  const saida = serie ? { tmdbId, temporada, episodios, serie } : { tmdbId, temporada, episodios };
  cacheTemporada.gravar(chaveDoCache, saida);
  if (serie && episodios.length > 0) {
    emSegundoPlano(
      gravarNoIndice(
        ambiente,
        fetch,
        linhasDoIndice(tmdbId, temporada, serie, episodios, new Date())
      )
    );
  }
  return json(saida);
}

// ---------- a busca reversa: título do episódio -> série ----------
// Só lê o índice global, com a sessão de quem chamou. Devolve os
// candidatos crus; aceitar ou recusar é do app (casarPorCatalogo.ts).
async function buscarReversa(req: Request, dados: Record<string, unknown>) {
  const pedido = pedidoReverso(dados);
  if ("invalido" in pedido) return json({ erro: "pedido inválido" }, 400);
  if (pedido.tituloNorm.length < 2) return json({ origem: "indice-global", candidatos: [] });
  const candidatos = await consultarIndice(ambiente, fetch, tokenDaRequisicao(req), pedido);
  return json({ origem: "indice-global", candidatos: candidatos ?? [] });
}

// ---------- a descoberta por gênero ----------
// A busca responde "quem se chama assim?"; esta responde "o que é bom
// neste gênero?". São perguntas diferentes e rotas diferentes do TMDB, e
// só a segunda serve para recomendar.
//
// `vote_count.gte` é o que separa recomendação de entulho: sem ele, o
// /discover devolve obra com três votos e nota 10 no topo, porque a
// média de três pessoas ganha de qualquer coisa. 200 é o piso que deixa
// passar o que tem público de verdade sem exigir que seja um sucesso
// mundial.
//
// Dorama é série com país de origem — o TMDB não tem um tipo próprio
// para isso, e sem o filtro a lista de "dorama" viria com série
// americana no meio.
const PAISES_DE_DORAMA = "KR|JP|CN|TW|TH";

// ---------- e dorama é ao VIVO ----------
// O país sozinho não basta, e isso apareceu em uso: série de TV japonesa
// ou chinesa inclui a ANIMAÇÃO delas, então "dorama de Ação" voltava com
// anime no meio — e o app tem um tipo próprio para anime, com fonte
// própria. 16 é "Animation" no TMDB, e tirá-la é a definição da palavra:
// dorama é obra em live-action.
//
// Vale só para dorama. Série ocidental animada (Arcane, Rick and Morty)
// é série de verdade neste app, e cortar animação de `serie` a expulsaria
// sem separar nada.
const ANIMACAO_NO_TMDB = 16;

async function descobrir(chave: string, tipo: unknown, genero: number, pagina: number) {
  const midia = tipo === "filme" ? "movie" : "tv";
  const paginaLimpa = Math.min(Math.max(1, Math.trunc(pagina)), 20);
  const chaveDoCache = `descobrir:${midia}:${tipo}:${genero}:${paginaLimpa}`;

  const naMemoria = cache.ler(chaveDoCache);
  if (naMemoria !== undefined) return json(naMemoria);

  const doPais =
    tipo === "dorama"
      ? `&with_origin_country=${PAISES_DE_DORAMA}&without_genres=${ANIMACAO_NO_TMDB}`
      : "";
  const res = await fetch(
    `${API}/discover/${midia}?api_key=${chave}&language=${IDIOMA}&include_adult=false` +
      `&with_genres=${genero}&sort_by=popularity.desc&vote_count.gte=200` +
      `&page=${paginaLimpa}${doPais}`
  );
  if (res.status === 429) return json({ limite: true }, 429);
  if (!res.ok) return erroDaFonte(CORS);

  const achados = await res.json();
  const lista = Array.isArray(achados?.results) ? achados.results : [];

  // Os mesmos campos crus da busca, e pelo mesmo motivo: quem interpreta
  // é o `lib/tmdb.js`, que tem teste em cima da resposta real. O que a
  // descoberta NÃO tem é a contagem de episódios — ela só existe no
  // detalhe, e buscar 20 detalhes por lista seriam 20 requisições.
  const resultados = lista.slice(0, 20).map((r: any) => ({
    id: r?.id ?? null,
    name: r?.name ?? null,
    original_name: r?.original_name ?? null,
    title: r?.title ?? null,
    original_title: r?.original_title ?? null,
    overview: r?.overview ?? "",
    poster_path: r?.poster_path ?? null,
    first_air_date: r?.first_air_date ?? null,
    release_date: r?.release_date ?? null,
    vote_average: r?.vote_average ?? null,
    adult: r?.adult ?? false,
  }));

  const saida = { midia, descoberta: true, resultados };
  cache.gravar(chaveDoCache, saida);
  return json(saida);
}

// pt-BR traz título e sinopse em português quando existem, e cai no
// original quando não — o TMDB resolve isso sozinho.
const IDIOMA = "pt-BR";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });

  const metodoRuim = recusarMetodo(req, ["GET", "POST", "OPTIONS"], CORS);
  if (metodoRuim) return metodoRuim;

  const chamador = identificarChamador(req);

  try {
    // O app chama por POST. O GET existe para conferir a função com um
    // `curl` — ver o cabeçalho. Ele passa pelo mesmo porteiro: mesmo
    // método permitido, mesmo limite por chamador, mesmo cache. A chave
    // continua do lado do servidor nos dois caminhos.
    //
    // O GET não lê corpo, então não passa pelo `lerCorpo`: o tamanho
    // dele já está limitado pela URL, e o `termoDeBusca` corta o resto.
    let bruto: unknown;
    let tipo: unknown;
    let genero: unknown;
    let pagina: unknown;
    let tmdbIdBruto: unknown;
    let temporadaBruta: unknown;
    let dados: Record<string, unknown>;
    if (req.method === "GET") {
      const q = new URL(req.url).searchParams;
      dados = {
        modo: q.get("modo"),
        titulo: q.get("titulo"),
        temporada: q.get("temporada"),
        episodio: q.get("episodio"),
        duracaoMin: q.get("duracaoMin"),
      };
      bruto = q.get("nome");
      tipo = q.get("tipo");
      genero = q.get("genero");
      pagina = q.get("pagina");
      tmdbIdBruto = q.get("tmdbId");
      temporadaBruta = q.get("temporada");
    } else {
      const corpo = await lerCorpo(req);
      if ("excedeu" in corpo) return json({ erro: "pedido grande demais" }, 413);
      dados = corpo.dados;
      bruto = corpo.dados.nome;
      tipo = corpo.dados.tipo;
      genero = corpo.dados.genero;
      pagina = corpo.dados.pagina;
      tmdbIdBruto = corpo.dados.tmdbId;
      temporadaBruta = corpo.dados.temporada;
    }

    // ---------- modo reversa: não precisa da chave do TMDB ----------
    if (dados.modo === "reversa") {
      if (!permitirReversa(chamador)) return recusarExcesso(CORS, JANELA_MS);
      return await buscarReversa(req, dados);
    }

    const chave = Deno.env.get("TMDB_KEY");
    // Resposta explícita, e não erro: o app precisa distinguir "não achei"
    // de "esta fonte não está configurada" para não mostrar mensagem
    // errada a quem nunca cadastrou a chave.
    if (!chave) return json({ semChave: true });

    // ---------- modo temporada: lista de episódios de uma série ----------
    const tmdbIdLimpo =
      typeof tmdbIdBruto === "string" || typeof tmdbIdBruto === "number"
        ? String(tmdbIdBruto).trim()
        : "";
    if (/^\d{1,10}$/.test(tmdbIdLimpo) && temporadaBruta !== null && temporadaBruta !== undefined) {
      if (!permitirTemporada(chamador)) return recusarExcesso(CORS, JANELA_MS);
      const numTemporada = Number(temporadaBruta);
      if (Number.isInteger(numTemporada) && numTemporada >= 1 && numTemporada <= 99) {
        return await buscarTemporada(chave, tmdbIdLimpo, numTemporada);
      }
      return json({ erro: "temporada inválida" }, 400);
    }

    if (!permitir(chamador)) return recusarExcesso(CORS, JANELA_MS);

    // ---------- descobrir por GÊNERO, e não por nome ----------
    // A recomendação não sabe o nome do que vai sugerir — é justamente
    // isso que ela está tentando descobrir. O /discover responde a
    // pergunta certa ("o que é popular neste gênero?"), e é a única
    // rota do TMDB que aceita gênero como filtro numa lista.
    //
    // Ela sai ANTES do `termoDeBusca` de propósito: aqui não há termo
    // nenhum para validar, e exigir um faria a descoberta pedir o que
    // ela não tem.
    const idDoGenero = Number(genero);
    if (Number.isFinite(idDoGenero) && idDoGenero > 0) {
      return await descobrir(chave, tipo, idDoGenero, Number(pagina) || 1);
    }

    const nome = termoDeBusca(bruto);
    if (!nome) return json({ erro: "nome muito curto" }, 400);

    // "filme" bate no catálogo de filmes; série e dorama, no de séries.
    // Quem decide é o tipo escolhido no formulário — o /search/multi
    // devolveria pessoa e coleção junto, e escolher entre eles seria
    // adivinhação.
    const midia = tipo === "filme" ? "movie" : "tv";
    const termo = nome;

    const naMemoria = cache.ler(`${midia}:${termo.toLowerCase()}`);
    if (naMemoria !== undefined) return json(naMemoria);

    const busca = await fetch(
      `${API}/search/${midia}?api_key=${chave}&language=${IDIOMA}&include_adult=false&query=${encodeURIComponent(termo)}`
    );
    if (busca.status === 429) return json({ limite: true }, 429);
    // Sem o número do status: quem chamou não faz nada com ele, e quem
    // está sondando, faz.
    if (!busca.ok) return erroDaFonte(CORS);

    const achados = await busca.json();
    const lista = Array.isArray(achados?.results) ? achados.results : [];
    if (!lista.length) return json({ vazio: true });

    // ---------- A lista, de graça ----------
    // A busca JÁ devolveu cinco resultados com título, ano, sinopse e
    // capa — a função estava jogando fora e ficando só com o primeiro.
    // A lista de sugestões do formulário precisa exatamente disso, e não
    // custa uma requisição a mais.
    //
    // O que ela NÃO tem é a contagem de episódios (ou a duração): isso
    // só vem no detalhe, um por obra. O app resolve como já resolve com
    // o MangaDex — a sugestão aparece sem contagem, e escolher uma
    // completa o número com UMA busca.
    const resultados = lista.slice(0, 5).map((r: any) => ({
      id: r?.id ?? null,
      name: r?.name ?? null,
      original_name: r?.original_name ?? null,
      title: r?.title ?? null,
      original_title: r?.original_title ?? null,
      overview: r?.overview ?? "",
      poster_path: r?.poster_path ?? null,
      first_air_date: r?.first_air_date ?? null,
      release_date: r?.release_date ?? null,
      adult: r?.adult ?? false,
    }));

    // O primeiro da relevância. Diferente da MangaUpdates, aqui não há
    // "novela x quadrinho" para desempatar: o catálogo já é do tipo
    // certo, porque a rota é.
    const id = lista[0]?.id;
    if (!id) return json({ vazio: true });

    // `append_to_response` traz o external_ids na MESMA requisição — em
    // série o imdb_id só existe lá. Em filme ele já vem solto.
    const extra = midia === "tv" ? "&append_to_response=external_ids" : "";
    const det = await fetch(`${API}/${midia}/${id}?api_key=${chave}&language=${IDIOMA}${extra}`);
    if (det.status === 429) return json({ limite: true }, 429);
    if (!det.ok) return erroDaFonte(CORS);

    const d = await det.json();

    // Devolve os campos crus, sem interpretar. Quem lê é o
    // app-react/src/lib/tmdb.js, que tem teste em cima da resposta real.
    // Interpretar aqui obrigaria a republicar a função para corrigir a
    // leitura de um campo — foi a lição da buscar-mangaupdates.
    const saida = {
      midia,
      id: d?.id ?? null,
      // série usa name/first_air_date; filme usa title/release_date
      name: d?.name ?? null,
      original_name: d?.original_name ?? null,
      title: d?.title ?? null,
      original_title: d?.original_title ?? null,
      overview: d?.overview ?? "",
      poster_path: d?.poster_path ?? null,
      first_air_date: d?.first_air_date ?? null,
      release_date: d?.release_date ?? null,
      status: d?.status ?? "",
      adult: d?.adult ?? false,
      // vêm em português no detalhe, com nome e tudo — diferente do
      // `genre_ids` numérico que a busca devolve
      genres: Array.isArray(d?.genres) ? d.genres.map((g: any) => g?.name).filter(Boolean) : [],
      // série
      number_of_episodes: d?.number_of_episodes ?? null,
      number_of_seasons: d?.number_of_seasons ?? null,
      seasons: Array.isArray(d?.seasons)
        ? d.seasons.map((s: any) => ({
            season_number: s?.season_number ?? null,
            episode_count: s?.episode_count ?? 0,
            name: s?.name ?? null,
          }))
        : [],
      external_ids: { imdb_id: d?.external_ids?.imdb_id ?? null },
      // filme
      runtime: d?.runtime ?? null,
      imdb_id: d?.imdb_id ?? null,
      // as outras opções da busca, para a lista de sugestões
      resultados,
    };
    cache.gravar(`${midia}:${termo.toLowerCase()}`, saida);
    return json(saida);
  } catch {
    // A mensagem crua da exceção trazia caminho de arquivo e pedaço de
    // URL — inclusive a que leva a chave. Quem chamou não faz nada com
    // isso; quem está sondando, faz.
    return erroInterno(CORS);
  }
});
