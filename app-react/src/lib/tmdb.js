import { normalizar as normalizarFaixas } from "./volumes";
import { limpar } from "./sinopse";

// ---------- Leitura da resposta do TMDB ----------
// O TMDB (themoviedb.org) é a fonte que faltava: série ocidental, dorama
// com atores e filme comum, que o AniList não tem porque é catálogo de
// animação japonesa. Até aqui esses três tipos caíam numa mensagem de
// desculpa no formulário.
//
// Este arquivo NÃO faz requisição. Ele só lê o que a Edge Function
// `buscar-tmdb` devolve — igual ao lib/mangaupdates.js. Assim a leitura
// tem teste sem rede, e corrigir a interpretação de um campo não exige
// republicar função nenhuma.
//
// ⚠️ Escrito a partir da documentação do TMDB. Os campos precisam ser
// conferidos contra uma resposta REAL antes de confiar — foi o que
// aconteceu com a MangaUpdates, onde `latest_chapter` vinha desatualizado
// e o número certo estava no texto de `status`.

// Situação da série no mundo. Os valores do TMDB, e para onde vão nos
// três que a coluna `pub_status` aceita:
//
//   Ended                       acabou             -> finalizada
//   Canceled                    cancelada          -> pausada
//   Returning Series            volta na próxima   -> lancamento
//   In Production / Planned     anunciada          -> lancamento
//   Pilot                       só o piloto        -> lancamento
const ESTADO = {
  ended: "finalizada",
  canceled: "pausada",
  cancelled: "pausada",
  "returning series": "lancamento",
  "in production": "lancamento",
  planned: "lancamento",
  pilot: "lancamento",
  // filme: quando saiu, não muda mais
  released: "finalizada",
  "post production": "lancamento",
  rumored: "lancamento",
};

export const estadoDe = (status) =>
  ESTADO[
    String(status || "")
      .trim()
      .toLowerCase()
  ] || "lancamento";

const CAPA = "https://image.tmdb.org/t/p/w500";

// `poster_path` vem como "/abc123.jpg" ou null. Montar a URL aqui e não
// no componente: o prefixo é decisão da fonte, não da tela.
export const capaDe = (caminho) =>
  typeof caminho === "string" && caminho.trim() ? CAPA + caminho.trim() : null;

const ano = (data) => {
  const n = parseInt(String(data || "").slice(0, 4), 10);
  return n >= 1000 && n <= 2200 ? n : null;
};

const texto = (v) => (typeof v === "string" && v.trim() ? v.trim() : null);

// ---------- O mapa de temporadas, de graça ----------
// `seasons[]` traz `episode_count` por temporada, e a numeração de
// episódio do app é contínua ("episódio 24" e não "temporada 2,
// episódio 12"). Então as faixas são cumulativas: 12 + 12 vira
// 1-12 e 13-24.
//
// Duas armadilhas, as duas reais:
//  - `season_number: 0` é "Especiais" no TMDB, e entraria como temporada
//    zero na frente da primeira;
//  - temporada anunciada e ainda não exibida vem com `episode_count: 0`,
//    e uma faixa vazia bagunçaria a contagem de todas as seguintes.
export function mapaDeTemporadas(seasons) {
  if (!Array.isArray(seasons)) return [];

  const ordenadas = seasons
    .filter((s) => s && Number(s.season_number) > 0 && Number(s.episode_count) > 0)
    .sort((a, b) => Number(a.season_number) - Number(b.season_number));

  const faixas = [];
  let anterior = 0;
  for (const s of ordenadas) {
    const qtd = Number(s.episode_count);
    faixas.push({ v: Number(s.season_number), de: anterior + 1, ate: anterior + qtd });
    anterior += qtd;
  }
  return normalizarFaixas(faixas);
}

// ---------- Série / dorama ----------
export function lerSerie(d) {
  if (!d || typeof d !== "object") return null;

  const titulo = texto(d.name) || texto(d.original_name);
  if (!titulo) return null;

  const temporadas = mapaDeTemporadas(d.seasons);
  // `number_of_episodes` é o número oficial; a soma das temporadas serve
  // de reserva quando ele não vem.
  const oficial = Number(d.number_of_episodes);
  const somado = temporadas.length ? temporadas[temporadas.length - 1].ate : 0;

  return {
    titulo,
    total: oficial > 0 ? oficial : somado,
    // "aproximado" quando o total teve de ser somado das temporadas: o
    // app usa isso para mostrar "~" antes do número.
    aprox: !(oficial > 0) && somado > 0,
    pub: estadoDe(d.status),
    capa: capaDe(d.poster_path),
    ano: ano(d.first_air_date),
    sinopse: limpar(texto(d.overview) || ""),
    adulto: d.adult === true,
    generos: Array.isArray(d.generos || d.genres) ? d.generos || d.genres : [],
    temporadas,
    ids: idsDe(d),
  };
}

// ---------- Filme ----------
// O total de um filme é a DURAÇÃO em minutos: a coluna `chapter` guarda
// minutos quando o tipo é filme (ver TIPOS.filme.minutos em helpers).
export function lerFilme(d) {
  if (!d || typeof d !== "object") return null;

  const titulo = texto(d.title) || texto(d.original_title);
  if (!titulo) return null;

  const minutos = Number(d.runtime);
  return {
    titulo,
    total: minutos > 0 ? minutos : 0,
    aprox: false,
    pub: estadoDe(d.status),
    capa: capaDe(d.poster_path),
    ano: ano(d.release_date),
    sinopse: limpar(texto(d.overview) || ""),
    adulto: d.adult === true,
    generos: Array.isArray(d.generos || d.genres) ? d.generos || d.genres : [],
    temporadas: [],
    ids: idsDe(d),
  };
}

// ---------- A lista de sugestões ----------
// Sai da MESMA resposta: a busca do TMDB devolve cinco resultados, e a
// função agora repassa em `resultados`. O que a lista NÃO tem é a
// contagem de episódios (ou a duração) — isso só existe no detalhe, um
// por obra.
//
// Não é problema: é exatamente o caso do MangaDex, onde obra em
// lançamento vem sem `lastChapter`. A sugestão aparece sem contagem, e
// escolher uma completa o número com UMA busca.
export function lerLista(resposta, tipo = "serie") {
  const brutos = resposta && Array.isArray(resposta.resultados) ? resposta.resultados : [];
  const ehFilme = tipo === "filme";

  return brutos
    .map((r) => {
      const titulo = ehFilme
        ? texto(r.title) || texto(r.original_title)
        : texto(r.name) || texto(r.original_name);
      if (!titulo) return null;

      return {
        id: String(r.id),
        titulo,
        // a busca não traz contagem; quem escolhe dispara a busca do
        // número, como já acontece com mangá em lançamento
        total: 0,
        pub: "lancamento",
        capa: capaDe(r.poster_path),
        ano: ano(ehFilme ? r.release_date : r.first_air_date),
        sinopse: limpar(r.overview),
        // o `genre_ids` da busca é numérico e não diz nada a ninguém; os
        // gêneros por extenso só vêm no detalhe, ao escolher
        generos: [],
        altTitles: [],
        adulto: r.adult === true,
        ids: idsDe(r),
      };
    })
    .filter(Boolean);
}

// O id do TMDB e o do IMDb, no formato de string que o catálogo canônico
// exige (ver lib/catalogo.js → idExterno).
function idsDe(d) {
  const saida = {};
  const tmdb = d.id === 0 || d.id == null ? null : String(d.id).trim();
  if (tmdb) saida.tmdb = tmdb;

  // em filme vem solto; em série vem dentro de external_ids
  const imdb = texto(d.imdb_id) || texto(d.external_ids && d.external_ids.imdb_id);
  if (imdb) saida.imdb = imdb;

  return saida;
}
