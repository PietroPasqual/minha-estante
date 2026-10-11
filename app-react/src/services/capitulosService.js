// @ts-check
import { sb } from "../lib/supabase";
import { lerSerie as lerSerieMangaUpdates } from "../lib/mangaupdates";
import { mapaDoAggregate } from "../lib/volumes";
import { doMangaDex, doAniList } from "../lib/catalogo";
import { mesclarSugestoes, capaQueCarrega } from "../lib/sugestoes";
import { lerBuscaOpenLibrary } from "../lib/openlibrary";
import { criarPorteiro } from "../lib/limite";
import { comCache } from "./buscaCacheService";
import { lerBuscaCompartilhada } from "./buscaCompartilhadaService";
import {
  termoDeBusca,
  resultadoDeMidia,
  tituloConfiavel,
  linhaDoCatalogoConfere,
} from "../lib/buscaCache";
import { lerSerie as lerSerieTmdb, lerFilme, lerLista } from "../lib/tmdb";

// ---------- Camada de serviço: busca de capítulos ----------
// Descobre quantos capítulos a obra já tem, a situação da publicação
// e a capa oficial. Tenta MangaDex primeiro (mais atualizado para
// manhwa/scan) e cai para o AniList.

// O `MANGADEX_BASE` saiu daqui junto com os proxies públicos: a URL da
// API agora é montada dentro da Edge Function, que é quem fala com o
// MangaDex. O merge do #216 o trouxe de volta por estar no mesmo bloco
// das constantes de classificação — e o lint pegou, órfão.

// ---------- descobrir não é o mesmo que acompanhar ----------
// O MangaDex classifica cada obra em `safe`, `suggestive`, `erotica` ou
// `pornographic`, e a consulta pedia as QUATRO em todo lugar. Quem
// digitava três letras na caixa de nome podia receber capa e título
// pornográficos sem ter pedido nada disso — a lista de sugestões é o
// primeiro lugar do app onde aparece obra que a pessoa não escolheu.
//
// A separação aqui é entre DESCOBRIR e ACOMPANHAR, e ela não é
// cosmética:
//
//   DESCOBRIR   a lista de sugestões enquanto se digita. Mostra obra
//               que ninguém pediu, então vai só até `suggestive`.
//   ACOMPANHAR  a contagem de capítulos, o feed e o mapa de volumes de
//               uma obra que JÁ está na estante, buscada pelo nome que
//               a própria pessoa escolheu. Estreitar aqui não protege
//               ninguém: só quebra a contagem de quem já acompanha uma
//               obra adulta, que é dado dela e não convite a nada.
//
// Se um dia houver uma preferência explícita ("quero ver conteúdo
// adulto na busca"), é ESTA constante que ela troca — e o filtro do
// `buscarSugestoes` lá embaixo, que é o segundo portão.
const CLASSIFICACAO_DESCOBERTA = "&contentRating[]=safe&contentRating[]=suggestive";
const CLASSIFICACAO_COMPLETA =
  "&contentRating[]=safe&contentRating[]=suggestive&contentRating[]=erotica&contentRating[]=pornographic";

// ---------- Onde procurar cada tipo de obra ----------
// O app rastreia seis tipos, mas a busca era toda de mangá: procurar um
// ANIME devolvia a contagem de capítulos do mangá dele e gravava isso
// como total de episódios. Aqui cada tipo diz onde procurar e qual campo
// é o "total" dele.
//
// O MangaDex é só de mangá/manhwa. O AniList tem os dois catálogos, e
// quem escolhe é o `type` do GraphQL.
//
// `campo` existe porque o total não é a mesma coisa em todo tipo: filme
// guarda MINUTOS em chapter (veja TIPOS.filme.minutos em helpers), então
// para ele o total é a duração, não a contagem de episódios.
// `tmdb` é a fonte de série ocidental, dorama com atores e filme comum —
// tudo que o AniList não tem por ser catálogo de animação japonesa.
//
// ANIME NÃO usa TMDB de propósito: o AniList é melhor nisso (conhece
// temporada, formato e o mangá de origem), e o TMDB mistura anime com
// série ocidental de um jeito que atrapalharia a contagem.
//
// O AniList continua como reserva nos três: se o TMDB não achar — ou se
// a chave dele nunca tiver sido cadastrada —, a busca cai para lá, que
// é exatamente o comportamento de hoje.
// Alinhada à mão, e vale mais aqui do que em qualquer outro lugar: a
// pergunta que se faz a esta tabela é "quais tipos usam o TMDB?" e
// "quem procura no MangaDex?" — respostas de coluna, não de linha.
// prettier-ignore
/** @type {Record<string, { anilist: string, formatos?: string[], formatosFora?: string[],
 *                          mangadex: boolean, tmdb: boolean, openlibrary?: boolean,
 *                          campo: string }>} */
export const FONTES = {
  manga:  { anilist: "MANGA", formatosFora: ["NOVEL"], mangadex: true,  tmdb: false, campo: "chapters" },
  livro:  { anilist: "MANGA", formatos: ["NOVEL"],    mangadex: false, tmdb: false, openlibrary: true, campo: "chapters" },
  anime:  { anilist: "ANIME",                         mangadex: false, tmdb: false, campo: "episodes" },
  serie:  { anilist: "ANIME",                         mangadex: false, tmdb: true,  campo: "episodes" },
  dorama: { anilist: "ANIME",                         mangadex: false, tmdb: true,  campo: "episodes" },
  filme:  { anilist: "ANIME",                         mangadex: false, tmdb: true,  campo: "duration" },
};

// ---------- o TIPO do AniList não separa mangá de livro ----------
// `MANGA`, para ele, é tudo que se lê: o formato `MANGA`, o `ONE_SHOT` e
// o `NOVEL` (light novel e romance) moram no mesmo tipo. Como `manga` e
// `livro` pedem os dois o mesmo `type: MANGA`, a recomendação de mangá
// vinha com novel no meio, e a de livro vinha com mangá — cada uma com o
// rótulo do que foi PEDIDO, não do que voltou.
//
// O `format` resolve, e ele existe desde sempre; o app é que só olhava o
// `type`. Onde dá, o corte vai na consulta (`format_in`), para não gastar
// vaga da página; onde não dá — a rota de recomendações, que não aceita
// filtro —, ele acontece na volta.
//
// Anime, série, dorama e filme ficam com `null` de propósito: `ANIME` no
// AniList já é só animação, e listar TV/OVA/ONA/MOVIE aqui excluiria
// formatos legítimos sem separar nada.
// ---------- quando o AniList não fala a UNIDADE daquele tipo ----------
// `livro` conta PÁGINA (ver TIPOS em helpers.js) e o que o AniList sabe
// de light novel é CAPÍTULO. A busca já resolve isso há tempo: ela deixa
// o AniList entrar com capa, ano, nota e sinopse e CALAR sobre o total
// (ver `buscarSugestoes`, onde a Open Library é quem conta página).
//
// A recomendação passou a precisar da mesma regra, porque agora ela
// também traz light novel para a prateleira de livro. Sem isso, uma obra
// de 120 capítulos apareceria como "120 pág." — número certo, rótulo
// errado, que é exatamente o que o `importers/anilist.js` decidiu
// evitar.
//
// Zerar não perde informação: o card só mostra a unidade quando há
// número (ver `Sugestao`), então ele deixa de falar de tamanho em vez de
// falar errado. Quando houver fonte que conte página, ela conta.
const CONTA_EM_OUTRA_UNIDADE = new Set(["livro"]);
/**
 * @template {{ total?: number }} T
 * @param {T[]} lista
 * @param {string} tipo
 * @returns {T[]}
 */
export const semContagemAlheia = (lista, tipo) =>
  CONTA_EM_OUTRA_UNIDADE.has(tipo) ? lista.map((s) => ({ ...s, total: 0 })) : lista;

/**
 * @param {{ format?: string }|null|undefined} media
 * @param {{ formatos?: string[], formatosFora?: string[] }} fonte
 */
export const combinaOFormato = (media, fonte) => {
  const formato = media && media.format;
  // ---------- e o formato ausente cai para o lado LARGO ----------
  // `format` é anulável no AniList, e as duas pontas precisam responder
  // igual — a consulta por gênero corta no servidor, a de recomendações
  // corta na volta. Por isso mangá é escrito como EXCLUSÃO e livro como
  // inclusão: `format_not_in` deixa passar quem não tem formato, e
  // `format_in` não.
  //
  // A assimetria não é acidente. "Não sei o formato" pode ficar na
  // prateleira larga — mangá é tudo que se lê menos novel, e um item a
  // mais ali não desmente nada. Não pode ser PROMOVIDO para a estreita:
  // livro é novel, e admitir o desconhecido devolveria mangá para a
  // lista de livro, que é o defeito que este corte existe para tirar.
  if (fonte.formatosFora) return !formato || !fonte.formatosFora.includes(formato);
  if (fonte.formatos) return fonte.formatos.includes(formato || "");
  return true;
};

// tipo desconhecido (backup antigo, dado estranho) cai em mangá, igual
// ao tipoDe() de helpers
/** @param {string} tipo */
export const fonteDe = (tipo) => FONTES[tipo] || FONTES.manga;

/**
 * @param {string} url
 * @param {number} [ms]
 * @param {RequestInit} [opcoes]
 */
const fetchComTimeout = (url, ms = 8000, opcoes = {}) => {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  return fetch(url, { ...opcoes, signal: ctrl.signal }).finally(() => clearTimeout(t));
};

// ---------- os proxies públicos saíram do caminho ----------
// A API do MangaDex não libera acesso direto do navegador (CORS), e a
// reserva eram três proxies de terceiros: api.codetabs.com,
// api.allorigins.win e corsproxy.org. Todo termo que alguém digitava na
// busca de mangá passava por um deles — serviços que não são nossos, sem
// contrato, sem política de retenção conhecida — e a resposta voltava
// para dentro do app sem ninguém saber de onde tinha vindo de verdade.
//
// A `buscar-mangadex` sempre foi a primeira opção; ela só nunca esteve
// no repositório. Agora está (supabase/functions/buscar-mangadex), com
// lista fechada de rotas, e é o único caminho.
//
// O preço é este: sem a função publicada, a busca de mangá não funciona,
// em vez de funcionar por fora. É a troca certa — melhor uma busca que
// avisa que está fora do ar do que uma que manda o que a pessoa digitou
// para um servidor qualquer.
/** @param {string} path */
async function mangadexFetch(path) {
  const { data, error } = await sb.functions.invoke("buscar-mangadex", { body: { path } });
  if (error || !data) throw new Error("A busca no MangaDex está indisponível.");
  return data;
}

// "finalizada" combina com mangá, "finalizado / no ar" com anime.
// Alinhada à mão para as duas linhas ficarem comparáveis: é a mesma
// situação dita com palavra de mangá e com palavra de anime.
// prettier-ignore
/** @type {Record<string, Record<string, string>>} */
const TEXTO_ESTADO = {
  MANGA: { finalizada: "finalizada", lancamento: "em lançamento", pausada: "em hiato" },
  ANIME: { finalizada: "finalizado", lancamento: "no ar",         pausada: "em hiato" },
};

// NOT_YET_RELEASED só aparece em anime (temporada anunciada e ainda não
// exibida). Vira "lançamento" porque é o mais próximo entre os três
// valores que a coluna pub_status aceita.
/** @type {Record<string, string>} */
export const ESTADO_ANILIST = {
  FINISHED: "finalizada",
  RELEASING: "lancamento",
  HIATUS: "pausada",
  CANCELLED: "pausada",
  NOT_YET_RELEASED: "lancamento",
};

/** @param {string} nome */
export async function buscarViaMangaDex(nome) {
  const path =
    "/manga?limit=5&order[relevance]=desc" +
    // acompanhar: a obra veio do nome que a pessoa escolheu
    CLASSIFICACAO_COMPLETA +
    "&includes[]=cover_art" +
    "&title=" +
    encodeURIComponent(nome);

  const bj = await mangadexFetch(path);
  const lista = (bj && bj.data) || [];
  if (!lista.length) return null;

  // O resultado mais relevante é sempre o certo (é a própria API quem
  // ordena por relevância). Mangás em lançamento não têm "lastChapter"
  // preenchido — usar isso como critério de escolha (como era antes)
  // fazia o app pular a obra correta e pegar outra qualquer da lista
  // que por acaso já estivesse completa.
  const manga = lista[0];
  const titulo = manga.attributes.title.en || Object.values(manga.attributes.title)[0] || nome;
  let total = manga.attributes.lastChapter ? parseFloat(manga.attributes.lastChapter) : 0;
  if (isNaN(total)) total = 0;

  // Obra em lançamento não tem "lastChapter": pegamos o maior já publicado.
  let aprox = false;
  if (!total) {
    try {
      const feed =
        `/manga/${manga.id}/feed?limit=1&order[chapter]=desc` +
        "&translatedLanguage[]=pt-br&translatedLanguage[]=en" +
        "&contentRating[]=safe&contentRating[]=suggestive&contentRating[]=erotica";
      const fj = await mangadexFetch(feed);
      const c = fj && fj.data && fj.data[0];
      if (c && c.attributes && c.attributes.chapter) {
        total = parseFloat(c.attributes.chapter) || 0;
        aprox = total > 0;
      }
    } catch (e) {
      /* sem feed, segue com 0 */
    }
  }

  const estado =
    /** @type {Record<string, string>} */ ({
      completed: "finalizada",
      ongoing: "lancamento",
      hiatus: "pausada",
      cancelled: "pausada",
    })[manga.attributes.status] || "lancamento";

  // ---------- a capa do MangaDex não serve fora do MangaDex ----------
  // O `uploads.mangadex.org` responde com um cartão escrito "You can read
  // the at MANGADEX" quando a imagem é pedida de outro domínio — e às
  // vezes nem responde, e a <img> fica vazia. Confirmado na tela: a
  // entrada que não tinha par no AniList (e por isso manteve esta URL)
  // apareceu com o cartão branco na lista de sugestões.
  //
  // Aqui é PIOR que na lista, porque esta capa é a que o botão de busca
  // grava em `obras.cover_url`: o aviso ficaria no card para sempre.
  //
  // A regra mora no lib/sugestoes e é aplicada onde a URL NASCE, e não
  // onde é consumida — assim o `md.capa || al.capa` mais abaixo cai
  // sozinho para o AniList, sem cada consumidor precisar lembrar.
  let capa = null;
  const cov = (manga.relationships || []).find(
    /** @param {{ type?: string }} r */ (r) => r.type === "cover_art"
  );
  if (cov && cov.attributes && cov.attributes.fileName) {
    capa = capaQueCarrega(
      `https://uploads.mangadex.org/covers/${manga.id}/${cov.attributes.fileName}.512.jpg`
    );
  }

  return { titulo, total, aprox, pub: estado, estadoTxt: TEXTO_ESTADO.MANGA[estado], capa };
}

// Os três campos de total vêm juntos no mesmo objeto Media: o AniList
// devolve null no que não se aplica (episodes num mangá, chapters num
// anime), então pedir os três de uma vez não custa nada e evita montar
// uma query diferente por tipo.
//
// ---------- Por que são DUAS listas de campos ----------
// O AniList cobra por REQUISIÇÃO, não por campo — então ampliar a query
// é de graça em número de chamadas. Mas não é de graça em bytes, e os
// dois caminhos que consultam o AniList têm necessidades opostas:
//
//   buscarViaAniList     um Media só, e o que se quer dele é o NÚMERO.
//                        Sinopse e gênero seriam payload jogado fora.
//   sugestoesViaAniList  Page de 5, e o que se quer é ajudar a escolher
//                        entre eles — aí sinopse e gênero são o ponto.
//
// Com uma lista compartilhada, cada tecla-pausa no formulário pediria
// cinco vezes o peso do caminho de contagem. No celular, com o dedo
// parado esperando, isso aparece.
// O pedaço comum fica separado do `title` de propósito: as duas listas
// pedem títulos diferentes (a sugestão quer o nativo, para os títulos
// alternativos), e repetir `title { … }` na mesma seleção depende da
// fusão de campos do GraphQL para funcionar. Funciona, é spec — mas não
// dá para conferir contra a API de verdade a partir dos testes, e uma
// query recusada deixaria TODA sugestão fora de mangá em branco.
// `extraLarge` além de `large`: a lista de sugestões continua usando
// `large` (muitas capas de uma vez, tamanho pequeno na tela), mas a capa
// que fica GRAVADA em `obras.cover_url` — usada em cards maiores, e como
// imagem de post no feed quando não há foto — merece a versão mais
// nítida que o AniList tem. Pedir os dois campos juntos não custa nada
// extra na resposta de quem só usa um dos dois.
const CAMPOS_CONTAGEM = "chapters episodes duration status coverImage { large extraLarge }";

const CAMPOS_TOTAL = `title { english romaji } ${CAMPOS_CONTAGEM}`;

const CAMPOS_SUGESTAO = `id idMal format
  title { english romaji native } synonyms
  ${CAMPOS_CONTAGEM}
  genres description(asHtml: false)
  season seasonYear startDate { year }
  averageScore isAdult`;

// A ficha completa — `relations`, `recommendations(perPage: 8)`,
// `staff(perPage: 4)`, `tags { name rank isGeneralSpoiler }`,
// `bannerImage`, `siteUrl`, `countryOfOrigin`, `nextAiringEpisode` — não
// está escrita aqui de propósito. Ela pesa cinco vezes mais e só faz
// sentido para UMA obra escolhida, que é a página da obra (B1). Escrever
// a constante agora seria código morto até lá, e código morto apodrece:
// quando B1 chegar, a query vai ser montada olhando o payload real, não
// uma lista de campos de seis meses atrás.

// 90 requisições por minuto, 30 quando a API está degradada. Quem mais
// se aproxima disso é a lista de sugestões: uma busca por pausa de
// digitação, com o nome sendo corrigido letra a letra.
const porteiroAniList = criarPorteiro();

// Quanto falta para o AniList voltar a atender. A tela usa isto para
// dizer "o catálogo pediu uma pausa" em vez de "não achei nada" — que
// era o que a pessoa via, e que a fazia tentar de novo na hora errada.
export const esperaDoAniList = () => porteiroAniList.espera();

// Devolve null quando o porteiro está de pé: nem sai da máquina. Insistir
// durante o castigo é o que empurra o limite para frente.
// `ms` é parâmetro porque a importação passa por aqui com uma lista
// inteira na resposta: 500 obras com capa não cabem nos 8 segundos que
// servem para buscar UMA. E ela precisa passar por aqui, e não por um
// fetch próprio, senão o porteiro do 429 valeria só para metade das
// chamadas ao AniList.
/**
 * @param {string} query
 * @param {Record<string, any>} variables
 * @param {number} [ms]
 */
export async function anilistFetch(query, variables, ms = 8000) {
  if (porteiroAniList.barrado()) return null;

  const res = await fetchComTimeout("https://graphql.anilist.co", ms, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ query, variables }),
  });

  if (res.status === 429) {
    // O `get` do Headers devolve null quando o cabeçalho não veio, e o
    // porteiro já sabe o que fazer com null.
    const quanto = porteiroAniList.barrar(
      res.headers && res.headers.get ? res.headers.get("Retry-After") : null
    );
    console.warn(`[estante] AniList pediu ${quanto}s de pausa (429).`);
    return null;
  }

  return res;
}

/**
 * @param {string} nome
 * @param {string} [tipo]
 */
export async function buscarViaAniList(nome, tipo = "manga") {
  const fonte = fonteDe(tipo);
  const res = await anilistFetch(
    `query ($q: String, $t: MediaType) { Media(search: $q, type: $t) { ${CAMPOS_TOTAL} } }`,
    { q: nome, t: fonte.anilist }
  );
  // null = o porteiro barrou antes de sair; sem isso, um 429 vira
  // "não encontrei essa obra", que é mentira e faz tentar de novo.
  if (!res || !res.ok) throw new Error("anilist");

  const j = await res.json();
  const m = j && j.data && j.data.Media;
  if (!m) return null;

  const estado = ESTADO_ANILIST[m.status] || "lancamento";
  return {
    titulo: m.title.english || m.title.romaji || nome,
    total: m[fonte.campo] || 0,
    aprox: false,
    pub: estado,
    estadoTxt: TEXTO_ESTADO[fonte.anilist][estado],
    // extraLarge primeiro: é a capa que fica salva na obra. `large` só
    // entra se o AniList não tiver a maior (raro, mas acontece).
    capa: (m.coverImage && (m.coverImage.extraLarge || m.coverImage.large)) || null,
  };
}

// ---------- MangaUpdates ----------
// Catálogo, não hospedagem: por isso costuma acertar onde o MangaDex
// erra. O MangaDex só tem o que alguém subiu, e manhwa coreano quase
// sempre está incompleto lá — foi assim que uma obra no capítulo 112
// aparecia como 76 no app.
//
// A API não manda Access-Control-Allow-Origin, então a chamada só
// funciona pela Edge Function. Se ela não estiver publicada, esta fonte
// devolve null e o app segue com as outras duas, como antes.
/** @param {string} nome */
export async function buscarViaMangaUpdates(nome) {
  try {
    const { data, error } = await sb.functions.invoke("buscar-mangaupdates", { body: { nome } });
    if (error || !data || data.erro || data.vazio) return null;

    const r = lerSerieMangaUpdates(data);
    if (!r || !r.total) return null;

    return {
      titulo: r.titulo,
      total: r.total,
      aprox: r.aprox,
      pub: r.pub,
      estadoTxt: TEXTO_ESTADO.MANGA[r.pub],
      capa: data.image || null,
    };
  } catch (e) {
    return null; // função ausente ou fora do ar: as outras fontes seguem
  }
}

// ---------- TMDB ----------
// Série, dorama e filme. Passa pela Edge Function porque a chave do
// TMDB não pode ir embutida no JavaScript do navegador.
//
// Uma requisição serve aos DOIS usos: a função devolve o detalhe da
// obra mais relevante e, junto, a lista de cinco resultados da busca —
// que é o que a lista de sugestões precisa.
//
// ---------- "não pude perguntar" NÃO é "não tem" ----------
// Os dois voltavam `null`, e `null` aqui faz série, dorama e filme
// caírem para o AniList — um catálogo de ANIME. Em 24/09 a função
// respondeu 401 no Firefox de um amigo do dono (relógio atrasado, ver
// lib/sessaoRecusada.js), e "Mr. Robot" virou um anime de 2025 com o
// mesmo nome: sinopse em inglês, "1 ep. · finalizada", e o formulário
// preenchido com a contagem dele. Pior, a resposta errada foi para o
// cache do aparelho como se fosse a certa.
//
// Agora a falha LANÇA. Quem chama já trata exceção como "as bases não
// responderam" (formulário, busca do catálogo, os lotes de conferência),
// e o `comCache` não guarda o que lançou.
//
// Continuam `null`, e continuam caindo para o AniList como antes: o TMDB
// respondeu e não achou (`vazio`), a chave não está cadastrada
// (`semChave`), a função não foi publicada (404) e o pedido recusado por
// ser curto ou grande demais (400, 413) — nos três últimos, perguntar de
// novo daria na mesma.
export class CatalogoIndisponivel extends Error {
  /** @param {string} fonte @param {number} [status] */
  constructor(fonte, status = 0) {
    super(`${fonte} indisponível${status ? ` (${status})` : ""}`);
    this.name = "CatalogoIndisponivel";
    this.fonte = fonte;
    this.status = status;
  }
}

const NAO_ADIANTA_REPETIR = [400, 404, 413];

/**
 * @param {string} nome
 * @param {string} tipo
 */
async function tmdbBruto(nome, tipo) {
  /** @type {{ data: any, error: any }} */
  let resposta;
  try {
    resposta = await sb.functions.invoke("buscar-tmdb", { body: { nome, tipo } });
  } catch (e) {
    throw new CatalogoIndisponivel("tmdb");
  }
  const { data, error } = resposta;
  if (error) {
    // `context` é a resposta HTTP no erro de status; na queda de rede
    // ele é outra coisa, sem `status` — e aí é falha também.
    const status =
      error.context && typeof error.context.status === "number" ? error.context.status : 0;
    if (NAO_ADIANTA_REPETIR.includes(status)) return null;
    throw new CatalogoIndisponivel("tmdb", status);
  }
  if (!data || data.vazio) return null;
  // função publicada mas sem a chave cadastrada: não é erro, é fonte
  // não configurada. O app segue com o AniList, como antes.
  if (data.semChave) return null;
  if (data.limite || data.erro) throw new CatalogoIndisponivel("tmdb");
  return data;
}

/**
 * @param {string} nome
 * @param {string} tipo
 */
export async function buscarViaTmdb(nome, tipo) {
  const bruto = await tmdbBruto(nome, tipo);
  if (!bruto) return null;

  const r = tipo === "filme" ? lerFilme(bruto) : lerSerieTmdb(bruto);
  if (!r || !r.titulo) return null;

  return {
    ...r,
    estadoTxt: TEXTO_ESTADO.ANIME[r.pub],
  };
}

/**
 * @param {string} termo
 * @param {string} tipo
 */
async function sugestoesViaTmdb(termo, tipo) {
  const bruto = await tmdbBruto(termo, tipo);
  return bruto ? lerLista(bruto, tipo) : [];
}

// ---------- Open Library: a fonte de LIVRO ----------
// Vai direto do navegador, sem Edge Function e sem proxy: a API é aberta,
// não pede chave e responde com CORS liberado. Foi o argumento que a
// escolheu — nenhuma variável de ambiente para o dono configurar.
//
// `fields` explícito porque a resposta padrão da busca traz dezenas de
// campos por resultado, e o app usa sete. Pedir só o que se usa é a
// diferença entre uma resposta de KB e uma de centenas deles no celular.
//
// Falha em silêncio, como as outras: sem sugestão é melhor que erro na
// cara de quem só quis digitar um nome. E como a lista vazia faz o
// `buscarSugestoes` seguir para o AniList, uma Open Library fora do ar
// devolve exatamente o comportamento de antes dela existir.
const CAMPOS_OL = "key,title,author_name,first_publish_year,cover_i,number_of_pages_median,subject";

/**
 * @param {string} termo
 * @param {number} limite
 */
async function sugestoesViaOpenLibrary(termo, limite) {
  try {
    const url =
      "https://openlibrary.org/search.json" +
      `?q=${encodeURIComponent(termo)}&limit=${limite}&fields=${CAMPOS_OL}`;
    const r = await fetchComTimeout(url);
    if (!r.ok) return [];
    return lerBuscaOpenLibrary(await r.json(), limite);
  } catch (e) {
    return [];
  }
}

// A `tituloConfiavel` morava aqui. Mudou para o lib/buscaCache.js
// porque passou a ter dois usos — a resposta da REDE (abaixo) e a linha
// do CATÁLOGO compartilhado (`lerDoCatalogo`) — e duas cópias de "é a
// mesma obra?" divergiriam na primeira edição.

// Consulta MangaDex e AniList ao mesmo tempo (em vez de só cair para o
// segundo quando o primeiro falha) e cruza os dois resultados:
//  - nenhum título bate com o que foi buscado -> devolve null (fica em
//    branco no formulário, para preencher à mão);
//  - só um título bate -> usa esse;
//  - os dois batem e concordam na contagem -> usa com confiança alta;
//  - os dois batem mas DISCORDAM na contagem -> devolve "incerto" com
//    as duas opções, sem preencher nada sozinho.
// ---------- O cache fica na CASCA, não no miolo ----------
// A função foi renomeada e ganhou um invólucro, em vez de um `if` no
// começo do corpo. O motivo é o de sempre neste repositório: assim há um
// caminho só. Um `if (cache) return` lá dentro conviveria com quatro
// `return` espalhados pelas fontes, e o próximo `return` a ser
// acrescentado sairia sem passar pela gravação.
//
// A contagem usa discriminantes versionados, separados do limite numérico
// das sugestões. Uma resposta da versão antiga não herda a nova confiança.
// `precisaCapa` entra na CHAVE do cache, e não é detalhe: sem isso, a
// conferida diária guardaria um resultado sem capa sob a mesma chave, e o
// botão do formulário receberia essa resposta de volta sem nunca ir à
// rede — o mesmo beco sem saída, só que uma camada acima.
/**
 * @param {string} nome
 * @param {string} [tipo]
 * @param {boolean} [precisaCapa]
 */
export const buscarCapitulos = (nome, tipo = "manga", precisaCapa = false) =>
  // Versão só da contagem: descarta resultados do cache compartilhado antigo.
  // Não apaga a estante offline nem as sugestões guardadas.
  comCache(nome, tipo, precisaCapa ? "capa:integridade-v1" : "total:integridade-v1", async () => {
    // Três camadas, nesta ordem: o aparelho, o catálogo, a rede.
    const doCatalogo = await lerDoCatalogo(nome, tipo, precisaCapa);
    if (doCatalogo) return doCatalogo;
    return buscarCapitulosNaRede(nome, tipo);
  });

// ---------- o cache COMPARTILHADO entra aqui, e só aqui ----------
// Não entra no `buscarSugestoes`, e a diferença não é preguiça:
//
//   buscarCapitulos  quer UMA resposta — quantos capítulos esta obra
//                    tem. Uma linha guardada no catálogo é exatamente
//                    isso, e é esta a busca que o app repete em massa:
//                    a conferida de novidades chama uma por obra em
//                    leitura, todo dia, e o mesmo mangá popular está na
//                    estante de várias pessoas.
//
//   buscarSugestoes  quer uma LISTA para escolher. O que o catálogo
//                    guarda é a obra que as pessoas escolheram, uma só —
//                    servir isso como "as sugestões" esconderia as
//                    outras opções de quem procurava justamente a
//                    spin-off. A camada local já cobre o caso real ali,
//                    que é apagar e redigitar o mesmo nome.
/**
 * @param {string} nome
 * @param {string} tipo
 * @param {boolean} [precisaCapa]
 * @param {string} [capaIgnorada]
 */
async function lerDoCatalogo(nome, tipo, precisaCapa = false, capaIgnorada = "") {
  const termo = termoDeBusca(nome);
  if (!termo) return null;

  const linhas = await lerBuscaCompartilhada(termo, tipo);
  // Sem total guardado não serve: o motivo desta busca existir é o
  // número, e devolver uma linha com total 0 faria o formulário dizer
  // "sem contagem" quando a fonte externa saberia responder.
  //
  // ---------- e sem CAPA também não serve, quando é capa que se quer ----------
  // O botão do formulário promete "buscar contagem E capa". Uma linha do
  // catálogo com número e sem `capa_url` atendia essa promessa pela
  // metade e, pior, ENCERRAVA a busca: o `buscarCapitulos` devolve o que
  // vem daqui e não chega à rede. A obra ficava impossível de ilustrar —
  // apertar o botão de novo dava a mesma resposta sem capa, para sempre.
  //
  // Relatado pelo dono depois de importar 700 obras: parte entrou sem
  // capa, e o botão que existe para resolver isso não resolvia.
  //
  // `precisaCapa` é parâmetro, e não o padrão, porque quem mais chama o
  // `buscarCapitulos` é a conferida diária de capítulos — e para ela o
  // catálogo é justamente o que evita centenas de requisições por dia.
  // Ela quer o número; só o formulário quer a imagem.
  //
  // ---------- e o título tem de ser o que se procurou ----------
  // A mesma conferência que a resposta da REDE sempre passou (ver
  // `buscarCapitulosNaRede`), e que a linha do catálogo pulava. O cache é
  // escrito por qualquer conta: uma que apontasse "one piece" para outra
  // obra fazia a conferida diária de todo mundo ler o total da obra
  // errada. Conferido AQUI, no aparelho de quem lê — que é o lado que o
  // atacante não controla. Linha que não confere é ignorada, e a busca
  // segue para a próxima linha ou para a rede, como se o cache não
  // soubesse.
  const ignorada = typeof capaIgnorada === "string" ? capaIgnorada.trim() : "";
  const util = (linhas || []).find(
    (l) =>
      l &&
      Number(l.total) > 0 &&
      linhaDoCatalogoConfere(nome, l) &&
      (!precisaCapa || (l.capa_url && (!ignorada || String(l.capa_url).trim() !== ignorada)))
  );
  if (!util) return null;

  const r = resultadoDeMidia(util);
  if (!r) return null;

  // O texto do estado é da tabela daqui, não do catálogo: ele depende do
  // TIPO ("finalizada" para mangá, "encerrada" para série), e guardar a
  // frase pronta no banco seria guardar tradução.
  const fonte = fonteDe(tipo);
  return { ...r, estadoTxt: TEXTO_ESTADO[fonte.anilist][r.pub] || "" };
}

/**
 * @param {string} nome
 * @param {string} [tipo]
 */
async function buscarCapitulosNaRede(nome, tipo = "manga") {
  // Fora do mangá só existe o AniList — não há segunda fonte para
  // cruzar. A proteção que sobra é o tituloConfiavel: sem ele, procurar
  // uma série qualquer traria o anime de nome parecido e gravaria a
  // contagem de episódios dele como se fosse da obra certa.
  const fonte = fonteDe(tipo);

  // Série, dorama e filme: TMDB primeiro. Ele é o único dos dois que
  // conhece série ocidental — e, quando acha, traz o mapa de temporadas
  // junto, que o AniList não tem.
  if (fonte.tmdb) {
    const tm = await buscarViaTmdb(nome, tipo);
    if (tm && tituloConfiavel(nome, tm.titulo)) return tm;
  }

  if (!fonte.mangadex) {
    let al = null;
    try {
      al = await buscarViaAniList(nome, tipo);
    } catch (e) {
      return null;
    }
    return al && tituloConfiavel(nome, al.titulo) ? al : null;
  }

  const [mdR, alR, muR] = await Promise.allSettled([
    buscarViaMangaDex(nome),
    buscarViaAniList(nome, tipo),
    buscarViaMangaUpdates(nome),
  ]);
  const md = mdR.status === "fulfilled" ? mdR.value : null;
  const al = alR.status === "fulfilled" ? alR.value : null;
  const mu = muR.status === "fulfilled" ? muR.value : null;

  // A MangaUpdates ganha das outras duas quando acha a obra certa. Não é
  // preferência de gosto: as outras duas erram por motivo estrutural. O
  // MangaDex só conhece o que subiram lá, e o AniList deixa `chapters`
  // vazio enquanto a obra não termina. A MangaUpdates é catálogo — o
  // trabalho dela é justamente saber em que capítulo a obra está.
  //
  // Ela não entra no cruzamento md/al abaixo de propósito: aquele existe
  // para decidir entre duas fontes igualmente falíveis. Com uma fonte
  // melhor disponível, "discordam, então não preencho" só faria o app
  // deixar em branco um dado que ele tem.
  if (mu && tituloConfiavel(nome, mu.titulo)) {
    // Empresta a capa de quem tiver uma. Era só do MangaDex; hoje a dele
    // nasce nula (a URL não carrega fora do site dele — ver
    // `buscarViaMangaDex`), então o AniList entra como a fonte real.
    if (!mu.capa) mu.capa = (md && md.capa) || (al && al.capa) || null;
    return mu;
  }

  const mdOk = md != null && tituloConfiavel(nome, md.titulo);
  const alOk = al != null && tituloConfiavel(nome, al.titulo);

  if (!mdOk || !alOk) {
    if (mdOk) return md;
    if (alOk) return al;
    return null;
  }

  if (md.total > 0 && al.total > 0 && md.total !== al.total) {
    return {
      titulo: md.titulo,
      total: 0,
      incerto: true,
      opcoes: [md.total, al.total],
      pub: md.pub,
      estadoTxt: md.estadoTxt,
      capa: md.capa || al.capa,
    };
  }

  // ---------- a escolhida empresta a capa da outra ----------
  // `md.capa` nasce nula desde que a regra do hotlink passou a valer, e
  // a decisão aqui é pela CONTAGEM. Sem emprestar, o MangaDex ganhar por
  // ter mais capítulos jogaria fora a capa do AniList que está do lado —
  // e a obra ficaria sem capa por causa de uma comparação que não é
  // sobre capa nenhuma.
  const [escolhida, outra] = md.total >= al.total ? [md, al] : [al, md];
  return escolhida.capa ? escolhida : { ...escolhida, capa: outra.capa || null };
}

// Confere várias obras em sequência (com pausa entre elas, para não
// esbarrar no limite das APIs públicas). Devolve { [obraId]: resultado }.
/**
 * @param {{ id: string, name: string, tipo?: string }[]} obras
 * @param {(feitas: number, total: number, nome: string) => void} [aoProgresso]
 */
export async function conferirVarias(obras, aoProgresso) {
  /** @type {Record<string, any>} */
  const saida = {};
  for (let i = 0; i < obras.length; i++) {
    const o = obras[i];
    if (aoProgresso) aoProgresso(i + 1, obras.length, o.name);
    try {
      const r = await buscarCapitulos(o.name, o.tipo);
      if (r && r.total > 0) saida[o.id] = r;
    } catch (e) {
      /* ignora a que falhar e segue */
    }
    if (i < obras.length - 1) await new Promise((r) => setTimeout(r, 350));
  }
  return saida;
}

// ---------- as capas que faltam, em lote ----------
// Mesmo desenho do `conferirVarias` logo acima — uma de cada vez, com
// pausa, e a que falhar não leva as outras junto. Devolve
// `{ [obraId]: { capa } }`.
//
// ---------- `true` no terceiro argumento, e é o ponto ----------
// É o `precisaCapa` do `buscarCapitulos`. Sem ele, uma linha do catálogo
// com contagem e SEM `capa_url` responde a busca e encerra: a obra volta
// sem capa por mais que se procure. Foi exatamente esse beco que fez o
// dono apertar o 🔎 repetidas vezes sem resultado, e é a razão de este
// lote existir. Chamar sem o `true` aqui devolveria 700 obras sem capa
// em silêncio — a varredura correria inteira, e não acharia nada.
//
// ---------- por que dá para parar no meio ----------
// O `conferirVarias` não tem parada, e não precisa: ele roda sobre as
// obras EM LEITURA, que são poucas. Este roda sobre tudo que não tem
// capa — 700 obras a 350ms são quatro minutos. Quatro minutos sem
// botão de parar é uma tela travada.
//
// `deveParar` é conferido ANTES de cada obra, e não durante: a que já
// saiu para a rede termina e conta. Parar no meio não desfaz nada — o
// que já foi encontrado até ali é gravado pelo store do mesmo jeito.
/** @param {{ name: string, tipo?: string, cover_url?: string|null }} o */
async function buscarCapaPara(o) {
  const ignorada = typeof o.cover_url === "string" ? o.cover_url.trim() : "";
  if (!ignorada) return buscarCapitulos(o.name, o.tipo, true);

  // Uma URL que o navegador já confirmou como quebrada não pode vir do
  // cache local nem voltar do catálogo compartilhado como se fosse nova.
  // Procura outra linha útil e, se não houver, consulta as fontes.
  const doCatalogo = await lerDoCatalogo(o.name, o.tipo || "manga", true, ignorada);
  if (doCatalogo && doCatalogo.capa) return doCatalogo;

  const daRede = await buscarCapitulosNaRede(o.name, o.tipo);
  const capa = daRede && typeof daRede.capa === "string" ? daRede.capa.trim() : "";
  return capa && capa !== ignorada ? daRede : null;
}

/**
 * @param {{ id: string, name: string, tipo?: string, cover_url?: string|null }[]} obras
 * @param {(feitas: number, total: number, nome: string) => void} [aoProgresso]
 * @param {() => boolean} [deveParar]
 */
export async function buscarCapasDe(obras, aoProgresso, deveParar) {
  /** @type {Record<string, { capa: string }>} */
  const saida = {};
  const lista = Array.isArray(obras) ? obras : [];

  for (let i = 0; i < lista.length; i++) {
    if (deveParar && deveParar()) return { capas: saida, tentadas: i, parou: true };

    const o = lista[i];
    if (aoProgresso) aoProgresso(i + 1, lista.length, o.name);
    try {
      const r = await buscarCapaPara(o);
      if (r && r.capa) saida[o.id] = { capa: r.capa };
    } catch (e) {
      /* ignora a que falhar e segue */
    }
    if (i < lista.length - 1) await new Promise((r) => setTimeout(r, 350));
  }

  return { capas: saida, tentadas: lista.length, parou: false };
}

// Sugestões enquanto a pessoa digita o nome: várias opções com capa e
// total de capítulos, para escolher em vez de digitar tudo na mão.
//
// ---------- o segundo portão, e por que ele fica FORA do cache -------
// O primeiro portão é a consulta (ver CLASSIFICACAO_DESCOBERTA e o
// `isAdult: false` do AniList). Este aqui pega o que passou mesmo assim:
//
//   - a mescla junta MangaDex e AniList por id, e um item pode entrar
//     pela lista de um catálogo carregando o `adulto` do outro;
//   - a Open Library e o TMDB têm cada um a sua noção de adulto, e o
//     `lib/catalogo.js` já a traduz para o mesmo campo `adulto`;
//   - e, sobretudo, o cache do aparelho guarda a resposta ANTIGA. Quem
//     buscou ontem tem no localStorage uma lista montada sem o filtro,
//     e o `comCache` a devolve sem ir à rede — por isso o filtro
//     envolve o cache em vez de morar dentro dele. Dentro, a busca
//     velha continuaria passando até o cache vencer.
/**
 * @param {string} nome
 * @param {string} [tipo]
 * @param {number} [limite]
 */
export const buscarSugestoes = async (nome, tipo = "manga", limite = 5) => {
  const lista = await comCache(nome, tipo, limite, () => buscarSugestoesNaRede(nome, tipo, limite));
  return (lista || []).filter(/** @param {{ adulto?: boolean }} s */ (s) => s && s.adulto !== true);
};

/**
 * @param {string} nome
 * @param {string} [tipo]
 * @param {number} [limite]
 */
async function buscarSugestoesNaRede(nome, tipo = "manga", limite = 5) {
  if (!nome || nome.trim().length < 3) return [];
  const termo = nome.trim();
  const fonte = fonteDe(tipo);
  // ---------- mangá pergunta às DUAS fontes e junta ----------
  // Era cascata: `if (doMangaDex.length) return doMangaDex`. Ou seja, se
  // o MangaDex respondesse qualquer coisa, o AniList nunca era
  // consultado — e a lista ficava com os defeitos do MangaDex mesmo
  // quando o AniList sabia responder melhor.
  //
  // Medido nas duas telas do mesmo termo: "Solo leveling" como MANGÁ
  // dava capa de aviso, "sem contagem" em 3 de 4 e nota nenhuma; o mesmo
  // termo como LIVRO dava capa de verdade, 201 capítulos e ★ 8.4. A
  // diferença não era o acervo — era que `FONTES.livro` consulta o
  // AniList e `FONTES.manga` não chegava lá.
  //
  // As duas em PARALELO, não em sequência: são serviços diferentes, uma
  // não depende da resposta da outra, e em série a espera seria a soma.
  //
  // O MangaDex vai primeiro na mescla porque é o que casa melhor com o
  // que se digita em manhwa/manhua — o título dele é o que a pessoa
  // reconhece. O que o AniList tem de melhor (capa que carrega, contagem,
  // nota) entra campo a campo; ver lib/sugestoes.js.
  if (fonte.mangadex) {
    // Nomes diferentes de `doMangaDex`/`doAniList` de propósito: aqueles
    // são os normalizadores importados do lib/catalogo, e sombreá-los
    // aqui dentro seria armadilha para quem ler depois.
    const [listaMangaDex, listaAniList] = await Promise.all([
      sugestoesViaMangaDex(termo, limite),
      sugestoesViaAniList(termo, fonte, limite),
    ]);
    const juntas = mesclarSugestoes([listaMangaDex, listaAniList], limite);
    if (juntas.length) return juntas;
  }

  // ---------- livro pergunta às duas, e MESCLA ----------
  // Mesma forma do mangá logo acima, e pelo mesmo motivo. A tentação era
  // "Open Library primeiro, AniList se ela não achar" — e isso perderia
  // o que o AniList tem de melhor em livro: light novel com contagem de
  // capítulos de verdade. A Open Library não conta capítulo nenhum (ver
  // lib/openlibrary.js), então em cascata "Solo Leveling" como LIVRO
  // voltaria a aparecer sem número.
  //
  // Mesclando, cada uma entra com o que sabe: a Open Library cobre o
  // livro que o AniList nunca teve (Machado, Tolkien, qualquer romance),
  // e o AniList continua trazendo contagem e nota onde ele conhece a
  // obra. O `mesclarSugestoes` já resolve campo a campo, e o `total`
  // dele é o MAIOR entre os dois — que aqui significa "o que souber
  // contar, conta".
  //
  // A Open Library vai primeiro na mescla porque em livro é o título
  // dela que a pessoa reconhece.
  if (fonte.openlibrary) {
    const [listaOL, listaAniList] = await Promise.all([
      sugestoesViaOpenLibrary(termo, limite),
      sugestoesViaAniList(termo, fonte, limite),
    ]);
    // ---------- o AniList entra sem a contagem ----------
    // `livro` conta PÁGINA (ver TIPOS em helpers.js), e o que o AniList
    // sabe de light novel é CAPÍTULO. O `fundir` resolve `total` pela
    // MAIOR das duas — o que, aqui, compararia página com capítulo e
    // deixaria vencer o número maior, não o certo.
    //
    // Então ele contribui com o que sabe (capa, ano, nota, sinopse,
    // gêneros) e cala sobre o total. Quem conta página é a Open Library,
    // que é a fonte que fala a unidade deste tipo.
    const semContagem = listaAniList.map((s) => ({ ...s, total: 0 }));
    const juntas = mesclarSugestoes([listaOL, semContagem], limite, true);
    if (juntas.length) return juntas;
  }

  // TMDB primeiro nos tipos que ele cobre; lista vazia (fonte não
  // configurada, ou nada achado) cai para o AniList, como antes.
  if (fonte.tmdb) {
    const doTmdb = await sugestoesViaTmdb(termo, tipo);
    if (doTmdb.length) return doTmdb.slice(0, limite);
  }

  return sugestoesViaAniList(termo, fonte, limite);
}

// SEARCH_MATCH ordena por proximidade com o que foi digitado, que é o
// equivalente ao order[relevance] do MangaDex.
/**
 * @param {string} termo
 * @param {{ anilist: string, campo: string, formatos?: string[], formatosFora?: string[] }} fonte
 * @param {number} limite
 */
async function sugestoesViaAniList(termo, fonte, limite) {
  try {
    const res = await anilistFetch(
      // `isAdult: false` é o mesmo portão do CLASSIFICACAO_DESCOBERTA do
      // MangaDex, do outro lado: sem ele, o AniList devolvia hentai na
      // lista de sugestões de quem digitou um nome parecido. É argumento
      // do `media`, não filtro depois — o que não vem não gasta
      // requisição nem chega perto da tela.
      `query ($q: String, $t: MediaType, $n: Int) {
         Page(perPage: $n) {
           media(search: $q, type: $t, sort: SEARCH_MATCH, isAdult: false) {
             ${CAMPOS_SUGESTAO}
           }
         }
       }`,
      { q: termo, t: fonte.anilist, n: limite }
    );
    if (!res || !res.ok) return [];

    const j = await res.json();
    const lista = (j && j.data && j.data.Page && j.data.Page.media) || [];

    return comoSugestao(lista, fonte.campo, termo);
  } catch (e) {
    return []; // sem sugestão é melhor que erro na cara do usuário
  }
}

// ---------- a resposta do AniList no formato do app ----------
// Extraído quando a recomendação passou a pedir obras POR GÊNERO ao mesmo
// catálogo: são duas consultas com perguntas diferentes e a MESMA
// resposta, e duas cópias deste mapeamento divergiriam no primeiro campo
// novo — com uma tela mostrando nota e a outra não.
//
// `campo` é o que conta o total naquele tipo (capítulo, episódio ou
// minuto — ver FONTES), e `padrao` é o título de reserva: na busca é o
// termo digitado, e na recomendação não há nenhum.
/**
 * @param {Record<string, any>[]} lista
 * @param {string} campo
 * @param {string} [padrao]
 */
function comoSugestao(lista, campo, padrao = "") {
  return lista.map((m) => {
    // O `|| {}` existe para não repetir a checagem de nulo em sete
    // leituras abaixo, e para o verificador `{}` não tem propriedade
    // nenhuma. `Partial<>` é o tipo exato do que sai daqui: quando a
    // conversão devolve o objeto vazio, nenhum campo está presente.
    const meta = /** @type {Partial<NonNullable<ReturnType<typeof doAniList>>>} */ (
      doAniList(m) || {}
    );
    return {
      id: String(m.id),
      titulo: meta.titulo || padrao,
      total: m[campo] || 0,
      pub: ESTADO_ANILIST[m.status] || "lancamento",
      capa: (m.coverImage && m.coverImage.large) || null,
      ano: meta.ano,
      sinopse: meta.sinopse,
      generos: meta.generos,
      altTitles: meta.altTitles,
      adulto: meta.adulto,
      ids: meta.ids,
      // 0-100 no AniList, 0-10 na estante — a mesma escala das
      // estrelas, senão a nota da comunidade e a sua não se comparam.
      nota: isFinite(m.averageScore) && m.averageScore > 0 ? m.averageScore / 10 : null,
    };
  });
}

// ---------- as obras POPULARES de um gênero ----------
// A fonte de candidatos da recomendação. Não é uma integração nova: é o
// mesmo `anilistFetch`, com o mesmo porteiro de 429, os mesmos campos e o
// mesmo cache do aparelho — só a pergunta muda, de "quem se chama assim?"
// para "o que é popular neste gênero?".
//
// ---------- por que o AniList, e só ele ----------
// Ele é o único das quatro fontes que aceita gênero como parâmetro numa
// consulta que devolve LISTA: o MangaDex filtra por tag em outra rota, a
// Open Library não tem gênero fechado, e a busca do TMDB devolve gênero
// como número. Ver o cabeçalho do `useBuscaCatalogo`.
//
// A consequência está escrita em quem chama: recomendação só existe para
// os tipos que o AniList cobre de verdade. Pedir ANIME para recomendar
// "série" traria anime com rótulo de série ocidental, que é pior que não
// recomendar.
//
// ---------- o cache é o de sempre, com uma chave sintética ----------
// `comCache` guarda por (termo, tipo, limite), e "genero:Fantasy" é um
// termo que ninguém digita — então a entrada não colide com busca
// nenhuma, vence em 24h como as outras e sai junto no logout (o prefixo
// `cache:` é o que o `limparCache` varre).
// ---------- a marca que joga fora o cache velho ----------
// O cache do aparelho guarda por 24h, por (termo, tipo, limite). Quando
// a REGRA da consulta muda — o corte de formato do AniList, o corte de
// animação do dorama —, a chave continua igual e a pessoa recebe por um
// dia inteiro a resposta montada pela regra antiga. Não é hipótese: é o
// que faria o conserto parecer que não funcionou, para quem já tinha
// aberto a seção.
//
// Subir esta marca é a maneira barata de dizer "aquilo não vale mais":
// as entradas antigas deixam de ser encontradas e vencem sozinhas. Suba
// junto com qualquer mudança que altere o que uma mesma pergunta
// devolve.
const REGRA = "r2";

/**
 * @param {string} genero
 * @param {string} [tipo]
 * @param {number} [limite]
 * @param {number} [pagina]
 */
export const popularesPorGenero = async (genero, tipo = "manga", limite = 12, pagina = 1) => {
  if (!genero) return [];
  // A PÁGINA entra na chave do cache, e não só na consulta: é ela que
  // faz "Trocar sugestões" trazer obra diferente em vez de reencontrar
  // a mesma resposta guardada há 24h.
  const lista = await comCache(`genero:${REGRA}:${genero}:p${pagina}`, tipo, limite, () =>
    porGeneroNaRede(genero, tipo, limite, pagina)
  );
  // O segundo portão do adulto, o mesmo do `buscarSugestoes` e pelo mesmo
  // motivo: o cache do aparelho pode guardar uma resposta montada antes
  // deste filtro existir.
  return (lista || []).filter(/** @param {{ adulto?: boolean }} s */ (s) => s && s.adulto !== true);
};

// O piso de popularidade separa "bem avaliado" de "acaso estatístico":
// obra com trinta votos e média 9 lidera qualquer ordenação por nota, e
// isso não é recomendação. O número é generoso de propósito — ele corta
// o ruído, não o acervo.
const PISO_DE_PUBLICO = 1000;

/**
 * @param {string} genero
 * @param {string} tipo
 * @param {number} limite
 * @param {number} [pagina]
 */
async function porGeneroNaRede(genero, tipo, limite, pagina = 1) {
  const fonte = fonteDe(tipo);

  // ---------- por que não é mais só POPULARITY_DESC ----------
  // Popularidade pura devolve o que TODO MUNDO já conhece — e quem tem
  // trinta obras de fantasia na estante já viu (ou já tem) as dez mais
  // famosas do gênero. `SCORE_DESC` com um piso de público devolve o que
  // é BEM AVALIADO entre o que tem leitor de verdade.
  //
  // ---------- e por que o piso sabe desistir ----------
  // Ele é um número escolhido de fora do catálogo, e catálogo não avisa
  // quando um número ficou apertado demais: gênero pequeno, tipo com
  // menos público (livro, no AniList, é um acervo bem menor que anime)
  // ou página funda simplesmente devolvem NADA — e "nada" aqui vira
  // "você já viu tudo", que é mentira sobre a estante de quem está
  // lendo. Então a lista vazia refaz a pergunta sem o piso, uma vez.
  // Recomendar com ruído é melhor que não recomendar.
  /** @param {number} piso */
  const perguntar = async (piso) => {
    const filtroDePublico = piso ? `popularity_greater: ${piso}` : "";
    // Aqui o corte de formato vai na CONSULTA, e não na volta: filtrado
    // depois, uma página de doze viria com metade fora do tipo pedido e
    // a seção ficaria com seis candidatos em vez de doze. Ver
    // `combinaOFormato` — os nomes são constantes deste arquivo, nunca
    // texto de quem usa o app.
    const filtroDeFormato = fonte.formatosFora
      ? `format_not_in: [${fonte.formatosFora.join(", ")}]`
      : fonte.formatos
        ? `format_in: [${fonte.formatos.join(", ")}]`
        : "";
    const res = await anilistFetch(
      // `isAdult: false` é o mesmo portão da busca, do outro lado: o que
      // não vem não gasta requisição nem chega perto da tela.
      `query ($g: String, $t: MediaType, $n: Int, $p: Int) {
         Page(page: $p, perPage: $n) {
           media(genre: $g, type: $t, sort: SCORE_DESC, isAdult: false, ${filtroDeFormato} ${filtroDePublico}) {
             ${CAMPOS_SUGESTAO}
           }
         }
       }`,
      { g: genero, t: fonte.anilist, n: limite, p: Math.max(1, pagina) }
    );

    // ---------- pausa é lista vazia; falha é falha ----------
    // `null` é o porteiro do 429 barrando ANTES de sair da máquina, e a
    // tela trata isso como a busca trata: lista vazia mais o aviso da
    // pausa (`esperaDoAniList`), porque "tente de novo" durante o
    // castigo é o pior conselho possível.
    if (!res) return null;
    // O resto — 500, DNS, timeout — sobe. Engolido, o "Para você" diria
    // "você já tem (ou já dispensou) as populares desses gêneros", que é
    // mentira sobre a estante de quem está lendo.
    if (!res.ok) throw new Error("anilist");

    const j = await res.json();
    const lista = (j && j.data && j.data.Page && j.data.Page.media) || [];
    return semContagemAlheia(comoSugestao(lista, fonte.campo), tipo).filter((s) => s.titulo);
  };

  const comPiso = await perguntar(PISO_DE_PUBLICO);
  if (comPiso === null) return []; // porteiro do 429: nem tenta de novo
  if (comPiso.length) return comPiso;

  const semPiso = await perguntar(0);
  return semPiso || [];
}

// ---------- "quem gostou desta, gostou daquela" ----------
// A recomendação por GÊNERO diz pouco: "Fantasia" cabe em Berserk e em
// Sailor Moon, e quem avalia bem uma raramente quer a outra. O AniList
// guarda, em cada obra, as recomendações que os LEITORES dela fizeram —
// e é o sinal mais forte que este app tem acesso sem inventar nada.
//
// A frase que a tela mostra muda junto: "Porque você gostou de Berserk"
// é uma afirmação verificável (você deu nota alta para Berserk), e não
// uma dedução sobre gosto de gênero.
//
// `sort: RATING_DESC` ordena pelo quanto a comunidade concordou com a
// recomendação — não é a nota da obra recomendada, é o peso do "sim,
// essa combina".
//
// O tipo é conferido antes de entrar: o AniList recomenda o ANIME de um
// mangá (e vice-versa), e um anime com rótulo de mangá na estante seria
// uma obra errada com contagem errada.
/**
 * @param {string|number} anilistId
 * @param {string} [tipo]
 * @param {number} [limite]
 * @param {number} [pagina]
 */
export const parecidasCom = async (anilistId, tipo = "manga", limite = 12, pagina = 1) => {
  const id = Number(anilistId);
  if (!Number.isFinite(id) || id <= 0) return [];
  // A PÁGINA entra na chave, como na consulta por gênero: sem ela,
  // "Trocar sugestões" devolveria as mesmas parecidas guardadas há 24h,
  // e metade da lista não trocaria.
  const lista = await comCache(`parecidas:${REGRA}:${id}:p${pagina}`, tipo, limite, () =>
    parecidasNaRede(id, tipo, limite, pagina)
  );
  return (lista || []).filter(/** @param {{ adulto?: boolean }} s */ (s) => s && s.adulto !== true);
};

/**
 * @param {string|number} id
 * @param {string} tipo
 * @param {number} limite
 * @param {number} [pagina]
 */
async function parecidasNaRede(id, tipo, limite, pagina = 1) {
  const fonte = fonteDe(tipo);
  const res = await anilistFetch(
    `query ($id: Int, $n: Int, $p: Int) {
       Media(id: $id) {
         recommendations(sort: RATING_DESC, page: $p, perPage: $n) {
           nodes {
             mediaRecommendation {
               type
               ${CAMPOS_SUGESTAO}
             }
           }
         }
       }
     }`,
    { id, n: limite, p: Math.max(1, pagina) }
  );

  // A mesma regra do `porGeneroNaRede`: pausa do 429 é lista vazia,
  // falha é falha.
  if (!res) return [];
  if (!res.ok) throw new Error("anilist");

  const j = await res.json();
  const nos =
    (j &&
      j.data &&
      j.data.Media &&
      j.data.Media.recommendations &&
      j.data.Media.recommendations.nodes) ||
    [];
  const cruas = nos
    .map(/** @param {{ mediaRecommendation?: any }} n */ (n) => n && n.mediaRecommendation)
    // O tipo E o formato: `recommendations` não aceita filtro, então o
    // corte é na volta. Sem ele, "quem gostou deste mangá" devolvia
    // light novel com rótulo de mangá — ver `combinaOFormato`.
    .filter(
      /** @param {{ type?: string, format?: string }} m */
      (m) => m && m.type === fonte.anilist && combinaOFormato(m, fonte)
    );
  return semContagemAlheia(comoSugestao(cruas, fonte.campo), tipo).filter((s) => s.titulo);
}

// ---------- e o que o AniList não cobre: série, dorama e filme ----------
// Eles ficavam FORA da recomendação inteira, e a razão era honesta: o
// AniList é catálogo de animação japonesa, e pedir ANIME para recomendar
// "série" traria anime com rótulo de série ocidental.
//
// Quem cobre os três é o TMDB, que o app já consulta na busca — e lá o
// /discover responde exatamente a pergunta da recomendação ("o que é
// popular neste gênero?"). O gênero vai como NÚMERO (ver
// `generoDoTmdb`), porque é assim que o TMDB fala.
//
// Fonte não configurada (sem chave, função não republicada com o modo
// novo) devolve lista vazia, e não erro: é a mesma regra do resto deste
// arquivo — ausência não é falha.
/**
 * @param {string|number} generoId
 * @param {string} [tipo]
 * @param {number} [limite]
 * @param {number} [pagina]
 */
export const popularesPorGeneroTmdb = async (generoId, tipo = "serie", limite = 12, pagina = 1) => {
  const id = Number(generoId);
  if (!Number.isFinite(id) || id <= 0) return [];
  const lista = await comCache(`tmdb:${REGRA}:${id}:p${pagina}`, tipo, limite, () =>
    descobrirNoTmdb(id, tipo, pagina)
  );
  return (lista || [])
    .filter(/** @param {{ adulto?: boolean }} s */ (s) => s && s.adulto !== true)
    .slice(0, limite);
};

/**
 * @param {string|number} generoId
 * @param {string} tipo
 * @param {number} pagina
 */
async function descobrirNoTmdb(generoId, tipo, pagina) {
  try {
    const { data, error } = await sb.functions.invoke("buscar-tmdb", {
      body: { genero: generoId, tipo, pagina },
    });
    // `erro` aqui é a função ANTIGA respondendo "nome muito curto": ela
    // não conhece o modo de descoberta ainda. Tratar como fonte não
    // configurada é o que faz publicar a função ser um ganho, e não
    // publicá-la não ser um defeito.
    if (error || !data || data.erro || data.semChave || data.limite) return [];
    return lerLista(data, tipo);
  } catch (e) {
    return [];
  }
}

/**
 * @param {string} termo
 * @param {number} limite
 */
async function sugestoesViaMangaDex(termo, limite) {
  try {
    const path =
      `/manga?limit=${limite}&order[relevance]=desc` +
      CLASSIFICACAO_DESCOBERTA +
      "&includes[]=cover_art&title=" +
      encodeURIComponent(termo);

    const bj = await mangadexFetch(path);
    const lista = (bj && bj.data) || [];

    // O metadado (sinopse, gêneros, títulos alternativos, ids externos)
    // já vem nesta MESMA resposta — o app é que só lia quatro campos e
    // descartava o resto. Não há requisição nova aqui.
    return lista.map(
      /** @param {Record<string, any>} m */ (m) => {
        const meta = doMangaDex(m, termo);
        const a = m.attributes || {};
        const titulo = meta.titulo || termo;
        const total = parseFloat(a.lastChapter) || 0;
        const estado =
          /** @type {Record<string, string>} */ ({
            completed: "finalizada",
            ongoing: "lancamento",
            hiatus: "pausada",
            cancelled: "pausada",
          })[a.status] || "lancamento";

        // Mesma regra do `buscarViaMangaDex`: a URL nasce já filtrada, e
        // não sobrevive em entrada que não encontre par no AniList — que
        // era exatamente o caso que ainda mostrava o cartão branco.
        let capa = null;
        const cov = (m.relationships || []).find(
          /** @param {{ type?: string }} r */ (r) => r.type === "cover_art"
        );
        if (cov && cov.attributes && cov.attributes.fileName) {
          capa = capaQueCarrega(
            `https://uploads.mangadex.org/covers/${m.id}/${cov.attributes.fileName}.256.jpg`
          );
        }

        return {
          id: m.id,
          titulo,
          total,
          pub: estado,
          capa,
          ano: meta.ano,
          sinopse: meta.sinopse,
          generos: meta.generos,
          altTitles: meta.altTitles,
          adulto: meta.adulto,
          ids: meta.ids,
        };
      }
    );
  } catch (e) {
    return []; // sem sugestão é melhor que erro na cara do usuário
  }
}

// ---------- Mapa de volumes pronto, do MangaDex ----------
// Evita digitar "1:1-4, 2:5-10, 3:11-18" à mão para uma coleção inteira.
//
// Não precisa de Edge Function nova: a rota /aggregate é GET, e o
// mangadexFetch acima já cuida do caminho (função de borda primeiro,
// proxies públicos depois).
//
// Duas chamadas: a busca acha o id, o aggregate traz os volumes. A busca
// pede 5 resultados e não 1 porque numa consulta real "Mob Psycho 100"
// devolveu em primeiro lugar o "Mob Psycho 100 Official Fanbook." — o
// tituloConfiavel derruba esse caso, mas só se houver outros candidatos
// para escolher.
/** @param {string} nome */
export async function buscarVolumes(nome) {
  if (!nome || nome.trim().length < 3) return null;
  const termo = nome.trim();

  try {
    const busca = await mangadexFetch(
      "/manga?limit=5&order[relevance]=desc" +
        // acompanhar: o mapa de volumes é de uma obra já escolhida
        CLASSIFICACAO_COMPLETA +
        "&title=" +
        encodeURIComponent(termo)
    );

    const achado = ((busca && busca.data) || []).find(
      /** @param {Record<string, any>} m */ (m) => {
        const t = m.attributes.title.en || Object.values(m.attributes.title)[0] || "";
        return tituloConfiavel(termo, t);
      }
    );
    if (!achado) return null;

    // SEM filtro de idioma de propósito: volume é propriedade da obra,
    // não da tradução, e filtrar por inglês devolvia vazio em obra
    // licenciada — que é justamente a que tem volume encadernado.
    const agg = await mangadexFetch(`/manga/${achado.id}/aggregate`);
    const mapa = mapaDoAggregate(agg);
    if (!mapa.length) return null;

    return {
      titulo: achado.attributes.title.en || Object.values(achado.attributes.title)[0] || termo,
      mapa,
    };
  } catch (e) {
    return null;
  }
}
