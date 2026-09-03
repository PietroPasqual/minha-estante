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

// Meia hora. Catálogo de filme e série muda de mês em mês, e a mesma
// obra é procurada muitas vezes pela mesma pessoa.
const cache = criarCache<unknown>({ ttlMs: 30 * 60_000 });

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

const json = (corpo: unknown, status = 200) => resposta(corpo, status, CORS);

// pt-BR traz título e sinopse em português quando existem, e cai no
// original quando não — o TMDB resolve isso sozinho.
const IDIOMA = "pt-BR";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });

  const metodoRuim = recusarMetodo(req, ["GET", "POST", "OPTIONS"], CORS);
  if (metodoRuim) return metodoRuim;

  if (!permitir(identificarChamador(req))) return recusarExcesso(CORS, JANELA_MS);

  const chave = Deno.env.get("TMDB_KEY");
  // Resposta explícita, e não erro: o app precisa distinguir "não achei"
  // de "esta fonte não está configurada" para não mostrar mensagem
  // errada a quem nunca cadastrou a chave.
  if (!chave) return json({ semChave: true });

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
    if (req.method === "GET") {
      const q = new URL(req.url).searchParams;
      bruto = q.get("nome");
      tipo = q.get("tipo");
    } else {
      const corpo = await lerCorpo(req);
      if ("excedeu" in corpo) return json({ erro: "pedido grande demais" }, 413);
      bruto = corpo.dados.nome;
      tipo = corpo.dados.tipo;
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
