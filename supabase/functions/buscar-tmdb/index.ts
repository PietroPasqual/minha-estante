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
//  CONFERIR PELO NAVEGADOR
//  Além do POST que o app usa, ela aceita GET com os parâmetros na
//  URL — dá para abrir no celular e ver o JSON:
//      .../functions/v1/buscar-tmdb?nome=Breaking%20Bad&tipo=serie
//
//  Publicar:
//      npx supabase functions deploy buscar-tmdb --no-verify-jwt
//
//  O --no-verify-jwt é porque isto não toca em dado de ninguém: recebe
//  um nome, devolve o que um catálogo público diz.
// ============================================================

const API = "https://api.themoviedb.org/3";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });

// pt-BR traz título e sinopse em português quando existem, e cai no
// original quando não — o TMDB resolve isso sozinho.
const IDIOMA = "pt-BR";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });

  const chave = Deno.env.get("TMDB_KEY");
  // Resposta explícita, e não erro: o app precisa distinguir "não achei"
  // de "esta fonte não está configurada" para não mostrar mensagem
  // errada a quem nunca cadastrou a chave.
  if (!chave) return json({ semChave: true });

  try {
    // O app chama por POST. O GET existe para dar para conferir a função
    // abrindo um endereço no navegador — inclusive do celular, que é
    // onde este app mais é usado e onde não há terminal:
    //
    //   .../functions/v1/buscar-tmdb?nome=Breaking%20Bad&tipo=serie
    //
    // Não muda em nada quem pode chamar: a função já é pública (roda com
    // --no-verify-jwt) e só lê catálogo público. A chave continua do
    // lado do servidor nos dois caminhos.
    let nome: unknown;
    let tipo: unknown;
    if (req.method === "GET") {
      const q = new URL(req.url).searchParams;
      nome = q.get("nome");
      tipo = q.get("tipo");
    } else {
      ({ nome, tipo } = await req.json());
    }

    if (!nome || typeof nome !== "string" || nome.trim().length < 3) {
      return json({ erro: "nome muito curto" }, 400);
    }

    // "filme" bate no catálogo de filmes; série e dorama, no de séries.
    // Quem decide é o tipo escolhido no formulário — o /search/multi
    // devolveria pessoa e coleção junto, e escolher entre eles seria
    // adivinhação.
    const midia = tipo === "filme" ? "movie" : "tv";
    const termo = nome.trim();

    const busca = await fetch(
      `${API}/search/${midia}?api_key=${chave}&language=${IDIOMA}&include_adult=false&query=${encodeURIComponent(termo)}`
    );
    if (busca.status === 429) return json({ limite: true }, 429);
    if (!busca.ok) return json({ erro: `busca falhou (${busca.status})` }, 502);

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
    if (!det.ok) return json({ erro: `detalhe falhou (${det.status})` }, 502);

    const d = await det.json();

    // Devolve os campos crus, sem interpretar. Quem lê é o
    // app-react/src/lib/tmdb.js, que tem teste em cima da resposta real.
    // Interpretar aqui obrigaria a republicar a função para corrigir a
    // leitura de um campo — foi a lição da buscar-mangaupdates.
    return json({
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
    });
  } catch (e) {
    return json({ erro: String(e) }, 500);
  }
});
