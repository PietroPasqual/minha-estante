import { estadoDe as estadoDoTmdb } from "./tmdb";

// ---------- Leitura da resposta do Trakt ----------
// O Trakt é a lista de quem acompanha série, dorama e filme — os três
// tipos que o AniList não tem, e por isso os três que ninguém conseguia
// TRAZER para cá. O catálogo já tinha resposta para eles (a
// buscar-tmdb); a importação, não.
//
// Este arquivo NÃO faz requisição. Ele só lê o que a Edge Function
// `buscar-trakt` devolve — igual ao lib/tmdb.js e ao lib/mangaupdates.js.
// Assim a leitura tem teste sem rede, e corrigir a interpretação de um
// campo não exige republicar função nenhuma.
//
// O que sai daqui são as ENTRADAS do lib/importar.js, no mesmo formato
// que o anilist.js e o mal.js produzem — quem decide status, duplicata e
// obra final continua sendo aquele arquivo, para as três fontes.
//
// ⚠️ Escrito a partir da documentação do Trakt. Os campos precisam ser
// conferidos contra uma resposta REAL antes de confiar — foi o que
// aconteceu com a MangaUpdates, onde `latest_chapter` vinha desatualizado
// e o número certo estava no texto de `status`.
//
// ---------- e por que essa conferência ainda não aconteceu ----------
// Em 30/07/2026 o Trakt passou a exigir assinatura VIP para CRIAR uma
// chave de API. Sem chave não há resposta real para conferir, e sem ela a
// fonte não tem como funcionar para ninguém — então o chip do Trakt saiu
// da tela do Importar (ver ImportarModal.jsx). O caminho inteiro
// continua aqui, com teste, porque o que faltou não foi código: foi uma
// assinatura. No dia em que houver chave, é uma linha na tela e o
// `curl` do README para conferir os campos.

// ---------- Situação da obra no mundo ----------
// O vocabulário do Trakt é o MESMO do TMDB, e não por coincidência: o
// Trakt sincroniza o catálogo de lá. "ended", "returning series",
// "canceled", "released", "in production" — palavra por palavra.
//
// Então quem traduz continua sendo o lib/tmdb.js, e não uma segunda
// tabela igual à primeira: duas tabelas com o mesmo conteúdo divergem no
// dia em que só uma ganha um estado novo, e aí a mesma série entra como
// "finalizada" pelo catálogo e "em lançamento" pela importação.
//
// Aqui ficam só as duas palavras que o TMDB não usa. O resto — inclusive
// o desconhecido e o ausente, que viram "lancamento" — é de lá.
const SO_DO_TRAKT = {
  continuing: "lancamento",
  upcoming: "lancamento",
};

export function estadoDe(status) {
  const chave = String(status || "")
    .trim()
    .toLowerCase();
  return SO_DO_TRAKT[chave] || estadoDoTmdb(chave);
}

// ---------- Que prateleira é essa série? ----------
// O Trakt não separa anime de série nem dorama de série: é tudo `show`.
// O app separa, e a diferença aparece na estante (emoji, filtro, e a
// contagem por tipo).
//
// Dois sinais dão conta da maioria, nesta ordem:
//
//   1. gênero `anime` (ou `donghua`, o equivalente chinês) → anime
//   2. país asiático em série de gente de verdade → dorama
//
// A ordem importa: anime japonês tem `country: "jp"`, e sem a regra do
// gênero na frente todo anime viraria dorama.
//
// O custo, dito: uma série coreana de FICÇÃO CIENTÍFICA vai para dorama
// junto com as novelas, porque o país é o que o Trakt dá e "dorama" no
// app é a prateleira do drama asiático. Quem discordar troca o tipo num
// toque no formulário — e é um toque por obra, não trezentos.
const ANIMACAO_ASIATICA = new Set(["anime", "donghua"]);
const PAISES_DE_DORAMA = new Set(["kr", "jp", "cn", "tw", "th"]);

export function tipoDaSerie(show) {
  const generos = (show && Array.isArray(show.genres) ? show.genres : []).map((g) =>
    String(g || "").toLowerCase()
  );
  if (generos.some((g) => ANIMACAO_ASIATICA.has(g))) return "anime";

  const pais = String((show && show.country) || "").toLowerCase();
  return PAISES_DE_DORAMA.has(pais) ? "dorama" : "serie";
}

// ---------- Gênero ----------
// O Trakt escreve em minúscula e com hífen ("science-fiction"). O
// lib/generos.js fala a língua do AniList e do MangaDex, que escrevem com
// espaço — então o hífen vira espaço aqui, e não lá: trocar a chave do
// mapa por causa de uma fonte quebraria as outras duas.
//
// `anime` e `donghua` saem da lista porque já viraram o TIPO da obra
// logo acima. Como tag, repetiriam na estante o que o emoji do card já
// diz. `none` é o "sem gênero" literal do Trakt, e viraria uma tag
// chamada "none".
const NAO_E_TAG = new Set(["anime", "donghua", "none"]);

// Grafias que o mapa já conhece por outro nome. Traduzi-las aqui é o que
// impede a estante de ganhar uma tag "history" em inglês ao lado da
// "Histórico" que a mesma pessoa já tem de outra fonte.
const SINONIMOS = {
  history: "historical",
  suspense: "thriller",
};

export function generosDa(obra) {
  const brutos = obra && Array.isArray(obra.genres) ? obra.genres : [];
  const saida = [];
  for (const g of brutos) {
    const palavra = String(g || "")
      .trim()
      .toLowerCase()
      .replace(/-/g, " ");
    if (!palavra || NAO_E_TAG.has(palavra)) continue;
    saida.push(SINONIMOS[palavra] || palavra);
  }
  return saida;
}

// ---------- Quantos episódios essa pessoa viu ----------
// A temporada 0 é a dos ESPECIAIS (OVA, recap, episódio de Natal), e o
// `aired_episodes` do Trakt não a conta. Somar os especiais contra um
// total que não os inclui produziria "26/24 episódios" — e, pior,
// marcaria como terminada a série de quem viu dois especiais no meio da
// segunda temporada.
export function assistidos(item) {
  const temporadas = item && Array.isArray(item.seasons) ? item.seasons : [];
  let n = 0;
  for (const t of temporadas) {
    if (!t || Number(t.number) <= 0) continue;
    const vistos = Number(t.watched);
    if (isFinite(vistos) && vistos > 0) n += vistos;
  }
  return n;
}

// ---------- Terminou, ou está em dia? ----------
// Não é a mesma coisa, e confundir as duas é o erro que esta função
// existe para não cometer: quem viu os 8 episódios que já foram ao ar de
// uma série que VOLTA na próxima temporada não terminou nada — está em
// dia. Marcá-la "finalizada" tiraria a obra da aba de quem está vendo,
// que é justamente onde ela precisa aparecer quando o episódio novo sair.
//
// Então "finalizado" pede as duas coisas: viu tudo E a série acabou no
// mundo. O status externo sai no vocabulário do lib/importar.js
// (COMPLETED / WATCHING), e não numa tabela nova — a tabela de status é
// uma só para as três fontes, e é lá.
export function statusDaSerie({ vistos, total, pub }) {
  const acabou = pub === "finalizada";
  return acabou && total > 0 && vistos >= total ? "COMPLETED" : "WATCHING";
}

const idDe = (o) => {
  const id = o && o.ids && o.ids.trakt;
  return id === 0 || id ? String(id) : null;
};

const chaveDe = (midia, obra) => `${midia}:${idDe(obra) || (obra && obra.title) || ""}`;

// ---------- que obra é essa, se é que é uma ----------
// A watchlist e as notas do Trakt são listas de QUALQUER coisa: filme,
// série, temporada, episódio e até pessoa. A Edge Function só pede as
// duas primeiras (`/watchlist/shows`, `/ratings/movies`…), então
// temporada e episódio não deveriam chegar aqui.
//
// "Não deveriam" é o motivo de a conferência existir. Uma nota de
// EPISÓDIO traz o `show` inteiro dentro, e ler só a presença do campo
// faria "dei 10 ao final de Breaking Bad" virar "dei 10 a Breaking Bad"
// — nota que a pessoa nunca deu, gravada na estante dela. O `type` é o
// campo que sabe a diferença, então é ele que decide.
const MIDIA = { show: "serie", movie: "filme" };

function midiaDe(item) {
  if (!item) return null;
  const tipo = String(item.type || "").toLowerCase();
  if (tipo) return MIDIA[tipo] || null;
  // Sem `type` — a lista de assistidos não manda — sobra a presença.
  if (item.show) return "serie";
  if (item.movie) return "filme";
  return null;
}

// ---------- As notas, indexadas ----------
// A nota do Trakt vem numa lista à parte da lista de assistidos — a
// mesma série aparece nas duas. Aqui elas viram um índice por id para o
// cruzamento não ser uma varredura da lista inteira por obra: quem tem
// 400 séries e 400 notas faria 160 mil comparações.
export function indiceDeNotas(ratings) {
  const indice = new Map();
  for (const r of ratings || []) {
    const midia = midiaDe(r);
    if (!midia) continue;
    const obra = (r && (midia === "serie" ? r.show : r.movie)) || null;
    if (!obra) continue;
    const nota = Number(r.rating);
    indice.set(chaveDe(midia, obra), {
      nota: isFinite(nota) && nota > 0 ? nota : 0,
      notas: r.notes || "",
      midia,
      obra,
    });
  }
  return indice;
}

function entradaDeSerie(show, { statusExterno, vistos, nota, notas }) {
  if (!show || !show.title) return null;

  const pub = estadoDe(show.status);
  const total = Number(show.aired_episodes) || 0;

  return {
    fonte: "trakt",
    idExterno: idDe(show),
    titulo: show.title,
    // O Trakt devolve UM título, sempre em inglês. É a mesma limitação do
    // export do MyAnimeList, e o mesmo efeito: quem cadastrou "Round 6" à
    // mão vai receber "Squid Game" como obra nova.
    titulos: [show.title],
    tipo: tipoDaSerie(show),
    statusExterno,
    progresso: vistos,
    total,
    nota,
    pub,
    // O Trakt não serve imagem na API pública. A obra entra sem capa, e o
    // `completar()` do importService a busca no catálogo compartilhado
    // pelo título, como já faz com o export do MyAnimeList.
    capa: null,
    notas,
    generos: generosDa(show),
  };
}

function entradaDeFilme(movie, { statusExterno, nota, notas }) {
  if (!movie || !movie.title) return null;

  // ---------- filme não tem progresso, tem duração ----------
  // `TIPOS.filme` conta MINUTO na coluna `chapter` (ver helpers.js). O
  // Trakt diz "assistido 1 vez", que viraria um filme de 1 minuto se
  // fosse tratado como progresso — a mesma armadilha que o anilist.js
  // documenta ter evitado com os filmes do AniList.
  //
  // Então `progresso: 0` e o total em minutos: quem assistiu entra como
  // COMPLETED, e o próprio lib/importar.js sobe o `chapter` até o total.
  // Quem só pôs na watchlist entra na Fila (`comecar`) com a duração à frente.
  return {
    fonte: "trakt",
    idExterno: idDe(movie),
    titulo: movie.title,
    titulos: [movie.title],
    tipo: "filme",
    statusExterno,
    progresso: 0,
    total: Number(movie.runtime) || 0,
    nota,
    pub: estadoDe(movie.status),
    capa: null,
    notas,
    generos: generosDa(movie),
  };
}

// ---------- A resposta inteira vira ENTRADAS ----------
// Três listas entram (assistidos, watchlist, notas) e uma sai. A ordem é
// a regra de desempate, e é a única que não inventa nada: o que a pessoa
// ASSISTIU manda sobre o que ela pretende ver. Um filme que está nos dois
// lugares — acontece com quem esquece de tirar da lista — entra uma vez
// só, como assistido.
export function entradasDaResposta(dados) {
  const d = dados || {};
  const notas = indiceDeNotas(d.ratings);
  const entradas = [];
  const vistas = new Set();

  const juntar = (chave, entrada) => {
    if (!entrada || vistas.has(chave)) return;
    vistas.add(chave);
    entradas.push(entrada);
  };

  const notaDe = (chave) => notas.get(chave) || { nota: 0, notas: "" };

  for (const item of d.watched_shows || []) {
    const show = item && item.show;
    if (!show) continue;
    const chave = chaveDe("serie", show);
    const vistos = assistidos(item);
    const n = notaDe(chave);
    juntar(
      chave,
      entradaDeSerie(show, {
        statusExterno: statusDaSerie({
          vistos,
          total: Number(show.aired_episodes) || 0,
          pub: estadoDe(show.status),
        }),
        vistos,
        nota: n.nota,
        notas: n.notas,
      })
    );
  }

  for (const item of d.watched_movies || []) {
    const movie = item && item.movie;
    if (!movie) continue;
    const chave = chaveDe("filme", movie);
    const n = notaDe(chave);
    juntar(
      chave,
      entradaDeFilme(movie, { statusExterno: "COMPLETED", nota: n.nota, notas: n.notas })
    );
  }

  // ---------- a watchlist é a fila, e é status de verdade ----------
  // "Quero ver" é a aba Fila do app, e o lib/importar.js já sabe
  // disso: PLANTOWATCH é a palavra que a tabela de status entende, a
  // mesma que o AniList e o MyAnimeList mandam.
  for (const item of d.watchlist || []) {
    const midia = midiaDe(item);
    if (!midia) continue;
    const obra = (midia === "serie" ? item.show : item.movie) || null;
    if (!obra) continue;
    const chave = chaveDe(midia, obra);
    const n = notaDe(chave);
    const anotacao = item.notes || n.notas;

    juntar(
      chave,
      midia === "serie"
        ? entradaDeSerie(obra, {
            statusExterno: "PLANTOWATCH",
            vistos: 0,
            nota: n.nota,
            notas: anotacao,
          })
        : entradaDeFilme(obra, { statusExterno: "PLANTOWATCH", nota: n.nota, notas: anotacao })
    );
  }

  // ---------- nota sem histórico: o filme entra, a série não ----------
  // Dar nota no Trakt não marca nada como assistido, e muita gente só dá
  // nota. O filme dessas pessoas entra: progresso de filme é sim ou não,
  // e quem deu 9 a um filme viu o filme — não há número para inventar.
  //
  // A série, não. "Viu tudo" é uma afirmação sobre um NÚMERO de
  // episódios, e o Trakt não disse nenhum: a série entraria finalizada no
  // último episódio para alguém que talvez tenha parado na segunda
  // temporada. Perder a obra é ruim; escrever na estante um progresso que
  // a pessoa nunca declarou é pior — e é o tipo de erro que ela só
  // descobre quando for continuar de onde parou.
  for (const [chave, n] of notas) {
    if (n.midia !== "filme") continue;
    juntar(
      chave,
      entradaDeFilme(n.obra, { statusExterno: "COMPLETED", nota: n.nota, notas: n.notas })
    );
  }

  return entradas;
}
