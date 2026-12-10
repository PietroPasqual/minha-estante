// ============================================================
//  Edge Function: lê a lista pública de alguém no Trakt
//
//  POR QUE ELA EXISTE
//  O Trakt é onde mora a lista de quem acompanha série, dorama e filme
//  — exatamente os três tipos que o AniList não tem e que o app só
//  resolveu do lado do CATÁLOGO, com a buscar-tmdb. Do lado da
//  IMPORTAÇÃO essas pessoas não tinham por onde entrar: o AniList lê
//  animação japonesa e o MyAnimeList, a mesma coisa por arquivo.
//
//  E por que não chamar direto do navegador: o Trakt exige o
//  `trakt-api-key` (o client_id) em toda requisição. Ele é público por
//  natureza no OAuth, mas embutido no bundle vira COTA do projeto à
//  vista de qualquer visitante — o mesmo argumento que pôs a chave do
//  TMDB aqui dentro, e que vale igual para uma chave que não é secreta:
//  quem tem o número gasta o limite, e quem fica sem a busca é o app.
//
//  A CHAVE
//  Vem de uma variável de ambiente, NUNCA do código:
//      npx supabase secrets set TRAKT_CLIENT_ID=<o Client ID do app>
//
//  Cria-se em https://trakt.tv/oauth/applications — só o Client ID é
//  usado aqui; o Client Secret NÃO é preciso, e por isso não é pedido:
//  esta função só lê o que é público, sem OAuth e sem token de ninguém.
//
//  Sem a chave publicada, ela devolve { semChave: true } e a tela diz
//  que a fonte não está configurada — mesma regra da buscar-tmdb.
//
//  Publicar:
//      npx supabase functions deploy buscar-trakt
//
//  SEM --no-verify-jwt, como as outras: quem importa é a tela do Perfil,
//  que só existe depois do login. Para conferir por fora:
//      curl -H "Authorization: Bearer SUA-CHAVE-ANON" \
//           ".../functions/v1/buscar-trakt?usuario=sean"
//
//  O QUE ELA DEVOLVE
//  Os campos do Trakt, com os nomes do Trakt, ENXUTOS — nunca
//  interpretados. Quem lê é o app-react/src/lib/trakt.js, que tem teste
//  em cima da resposta; interpretar aqui obrigaria a republicar a função
//  para corrigir a leitura de um campo, que foi a lição da
//  buscar-mangaupdates.
//
//  "Enxutos" é a única liberdade que ela toma, e é por tamanho: com
//  `extended=full` cada série vem com sinopse, elenco de países,
//  trailer e homepage, e a lista de episódios assistidos traz um objeto
//  por EPISÓDIO. Quem tem 300 séries baixaria alguns megabytes no
//  celular para o app usar oito campos. As temporadas viram
//  `{ number, watched }` — a CONTA de episódios assistidos, não a lista
//  deles; somar e decidir o que fazer com os especiais continua sendo do
//  lib/trakt.js.
//
//  MODO EPISÓDIO (`modo: "episodio"`, `titulo`, e opcionais `temporada`
//  e `episodio`)
//  A busca reversa do "Assistindo": a Netflix e o Crunchyroll publicam o
//  título do episódio sem o nome da série, e o TMDB não tem
//  `/search/episode`. O Trakt tem. Só é chamado quando o índice global
//  `midias_episodios` (buscar-tmdb, modo `reversa`) não conhece o
//  episódio; o app confirma cada série sugerida na temporada oficial do
//  TMDB antes de acreditar nela. Limite e cache próprios — não gasta a
//  cota da importação.
//
//  O porteiro (método, tamanho, limite, cache) mora em
//  _compartilhado/porteiro.ts, que é onde ele tem teste.
// ============================================================

import {
  candidatosDoTrakt,
  chaveDoPedidoDeEpisodio,
  pedidoDeEpisodio,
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
} from "../_compartilhado/porteiro.ts";

const API = "https://api.trakt.tv";

// Importar é um gesto raro: a pessoa faz uma vez, confere a prévia e no
// máximo repete porque errou o @. Seis por minuto cobre isso com folga e
// não cobre um laço — e cada chamada daqui são SEIS requisições ao
// Trakt, então o teto real lá é 36 por minuto por chamador.
const JANELA_MS = 60_000;
const permitir = criarLimite({ janelaMs: JANELA_MS, maximo: 6 });

// Cinco minutos. É o tempo de errar o @, corrigir, ver a prévia, voltar
// e pedir de novo — e é curto o bastante para quem marcou um episódio no
// Trakt e quer importar já com ele.
const cache = criarCache<unknown>({ ttlMs: 5 * 60_000 });

// Modo episódio: sai de um episódio terminado, não de digitação. Vinte
// por minuto e seis horas de cache — título de episódio não muda de série.
const permitirEpisodio = criarLimite({ janelaMs: JANELA_MS, maximo: 20 });
const cacheEpisodio = criarCache<unknown>({ ttlMs: 6 * 60 * 60_000 });

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

const json = (corpo: unknown, status = 200) => resposta(corpo, status, CORS);

// ---------- o @ entra no CAMINHO da URL, e por isso é conferido ----------
// `/users/${usuario}/watched/shows` com um `../` dentro sairia de
// `/users` e bateria em outra rota da API — com a chave do projeto
// junto. `encodeURIComponent` já resolveria, e a conferência fica assim
// mesmo: ela é a diferença entre uma requisição inútil ao Trakt e
// nenhuma, e o formato do nome de usuário lá é fechado.
const USUARIO = /^[A-Za-z0-9._-]{1,50}$/;

function usuarioDoPedido(bruto: unknown): string | null {
  if (typeof bruto !== "string") return null;
  const limpo = bruto.trim().replace(/^@/, "");
  return USUARIO.test(limpo) ? limpo : null;
}

const CABECALHOS = (chave: string) => ({
  "Content-Type": "application/json",
  "trakt-api-version": "2",
  "trakt-api-key": chave,
});

// `extended=full` é o que traz `aired_episodes`, `status`, `genres`,
// `country` e `runtime`. Sem ele a resposta tem título e id, e o app não
// teria como saber que uma série de 12 episódios acabou — toda obra
// importada entraria como "vendo", inclusive as que a pessoa terminou.
const rota = (usuario: string, caminho: string) =>
  `${API}/users/${encodeURIComponent(usuario)}/${caminho}?extended=full`;

type Resposta = { status: number; corpo: unknown };

async function pedir(url: string, chave: string): Promise<Resposta> {
  const r = await fetch(url, { headers: CABECALHOS(chave) });
  if (!r.ok) return { status: r.status, corpo: null };
  return { status: r.status, corpo: await r.json() };
}

const lista = (r: PromiseSettledResult<Resposta>): unknown[] =>
  r.status === "fulfilled" && Array.isArray(r.value.corpo) ? r.value.corpo : [];

// ---------- os campos que o lib/trakt.js lê, e nenhum a mais ----------
const ids = (o: any) => ({
  trakt: o?.ids?.trakt ?? null,
  slug: o?.ids?.slug ?? null,
  // O `tmdb` é o campo mais valioso da resposta inteira: é por ele que a
  // capa e a contagem de episódios podem vir depois da buscar-tmdb, que
  // já existe. O Trakt não serve imagem na API pública.
  tmdb: o?.ids?.tmdb ?? null,
  imdb: o?.ids?.imdb ?? null,
});

const serie = (s: any) => ({
  title: s?.title ?? null,
  year: s?.year ?? null,
  ids: ids(s),
  status: s?.status ?? "",
  aired_episodes: s?.aired_episodes ?? null,
  genres: Array.isArray(s?.genres) ? s.genres.filter(Boolean) : [],
  // O país é o que separa dorama de série ocidental. Vem em duas letras
  // minúsculas ("kr", "jp"), e nem toda série tem.
  country: s?.country ?? null,
});

const filme = (f: any) => ({
  title: f?.title ?? null,
  year: f?.year ?? null,
  ids: ids(f),
  status: f?.status ?? "",
  genres: Array.isArray(f?.genres) ? f.genres.filter(Boolean) : [],
  // Em MINUTOS, que é a unidade em que o app guarda progresso de filme.
  runtime: f?.runtime ?? null,
});

// Só a conta por temporada. A lista de episódios é o que faz a resposta
// do Trakt pesar megabytes, e o app não usa episódio nenhum: ele guarda
// um número de progresso.
const temporadas = (item: any) =>
  Array.isArray(item?.seasons)
    ? item.seasons.map((t: any) => ({
        number: t?.number ?? null,
        watched: Array.isArray(t?.episodes) ? t.episodes.length : 0,
      }))
    : [];

const assistidaSerie = (item: any) => ({
  show: serie(item?.show),
  seasons: temporadas(item),
});

const assistidoFilme = (item: any) => ({
  movie: filme(item?.movie),
  plays: item?.plays ?? 0,
});

// A watchlist e as notas repetem o mesmo envelope: um `type` e, dentro,
// `movie` ou `show`. `notes` é campo de quem é VIP no Trakt; vem null
// para quase todo mundo, e passar adiante não custa nada.
const daListaOuNota = (item: any) => ({
  type: item?.type ?? null,
  rating: item?.rating ?? null,
  notes: typeof item?.notes === "string" ? item.notes : null,
  show: item?.show ? serie(item.show) : null,
  movie: item?.movie ? filme(item.movie) : null,
});

// ---------- a busca reversa de episódio ----------
async function buscarEpisodio(chave: string, dados: Record<string, unknown>) {
  const pedido = pedidoDeEpisodio(dados);
  if ("invalido" in pedido) return json({ erro: "pedido inválido" }, 400);
  if (pedido.tituloNorm.length < 2) return json({ candidatos: [] });

  const chaveDoCache = chaveDoPedidoDeEpisodio(pedido);
  const naMemoria = cacheEpisodio.ler(chaveDoCache);
  if (naMemoria !== undefined) return json(naMemoria);

  const r = await fetch(
    `${API}/search/episode?query=${encodeURIComponent(pedido.titulo)}&extended=full&limit=10`,
    { headers: CABECALHOS(chave) }
  );
  if (r.status === 429) return json({ limite: true }, 429);
  if (!r.ok) return erroDaFonte(CORS);

  const saida = { candidatos: candidatosDoTrakt(await r.json()) };
  cacheEpisodio.gravar(chaveDoCache, saida);
  return json(saida);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });

  const metodoRuim = recusarMetodo(req, ["GET", "POST", "OPTIONS"], CORS);
  if (metodoRuim) return metodoRuim;

  const chamador = identificarChamador(req);

  try {
    // O app chama por POST; o GET existe para conferir com `curl`, pelo
    // mesmo porteiro e com a mesma chave do lado de cá.
    let dados: Record<string, unknown>;
    if (req.method === "GET") {
      const q = new URL(req.url).searchParams;
      dados = {
        usuario: q.get("usuario"),
        modo: q.get("modo"),
        titulo: q.get("titulo"),
        temporada: q.get("temporada"),
        episodio: q.get("episodio"),
      };
    } else {
      const corpo = await lerCorpo(req);
      if ("excedeu" in corpo) return json({ erro: "pedido grande demais" }, 413);
      dados = corpo.dados;
    }

    const modoEpisodio = dados.modo === "episodio";
    if (!(modoEpisodio ? permitirEpisodio : permitir)(chamador)) {
      return recusarExcesso(CORS, JANELA_MS);
    }

    const chave = Deno.env.get("TRAKT_CLIENT_ID");
    // Resposta explícita, e não erro: a tela precisa distinguir "esse @ não
    // existe" de "esta fonte não está configurada" para não mandar a pessoa
    // conferir um nome que está certo.
    if (!chave) return json({ semChave: true });

    if (modoEpisodio) return await buscarEpisodio(chave, dados);

    const bruto = dados.usuario;
    const usuario = usuarioDoPedido(bruto);
    if (!usuario) return json({ erro: "usuário inválido" }, 400);

    const naMemoria = cache.ler(usuario.toLowerCase());
    if (naMemoria !== undefined) return json(naMemoria);

    // ---------- a primeira sozinha, as outras cinco juntas ----------
    // Todas as seis batem no MESMO usuário, então todas falhariam pelo
    // mesmo motivo. Perguntar primeiro pela lista de séries assistidas
    // custa uma ida a mais de latência e evita CINCO requisições ao
    // Trakt para um @ digitado errado — e é ela que diz, no status, qual
    // é o problema.
    const primeira = await pedir(rota(usuario, "watched/shows"), chave);
    // 404: não existe. 401/403: existe e está fechado — o Trakt recusa
    // lista privada a quem não tem OAuth, e OAuth é justamente o que
    // esta função não faz.
    if (primeira.status === 404) return json({ naoAchei: true });
    if (primeira.status === 401 || primeira.status === 403) return json({ privado: true });
    if (primeira.status === 429) return json({ limite: true }, 429);
    if (primeira.status !== 200) return erroDaFonte(CORS);

    // `allSettled`: quem nunca marcou um filme, nunca usou watchlist ou
    // nunca deu nota recebe erro (ou lista vazia) em alguma delas, e
    // derrubar a importação inteira por causa disso deixaria a pessoa
    // sem as séries que ela TEM.
    const resto = await Promise.allSettled([
      pedir(rota(usuario, "watched/movies"), chave),
      pedir(rota(usuario, "watchlist/shows"), chave),
      pedir(rota(usuario, "watchlist/movies"), chave),
      pedir(rota(usuario, "ratings/shows"), chave),
      pedir(rota(usuario, "ratings/movies"), chave),
    ]);

    const [filmes, listaSeries, listaFilmes, notasSeries, notasFilmes] = resto;

    const saida = {
      usuario,
      watched_shows: (Array.isArray(primeira.corpo) ? primeira.corpo : []).map(assistidaSerie),
      watched_movies: lista(filmes).map(assistidoFilme),
      watchlist: [...lista(listaSeries), ...lista(listaFilmes)].map(daListaOuNota),
      ratings: [...lista(notasSeries), ...lista(notasFilmes)].map(daListaOuNota),
    };

    cache.gravar(usuario.toLowerCase(), saida);
    return json(saida);
  } catch (e) {
    return erroInterno(CORS);
  }
});
