import { limpar } from "./sinopse";
import { normalizar } from "./helpers";

// ---------- Metadado de catálogo, num formato só ----------
// MangaDex e AniList descrevem a mesma obra de jeitos incompatíveis: um
// devolve `attributes.tags[]` com grupo, o outro `genres[]` de texto; um
// tem `contentRating`, o outro `isAdult`; um guarda a sinopse num mapa
// por idioma, o outro num campo só, em inglês.
//
// Aqui os dois viram a mesma coisa:
//
//   { titulo, altTitles[], sinopse, generos[], ano, temporada, adulto,
//     ids: { mangadex?, anilist?, mal?, mangaupdates? } }
//
// Nada disso é gravado ainda — até a tabela `midias` existir, metadado é
// de exibição. Este arquivo existe primeiro porque é ele que vai dizer a
// forma daquela tabela, e não o contrário.

// ---------- Ids externos ----------
// A regra mais importante do arquivo, e a que não é óbvia:
// TUDO VIRA STRING. O AniList devolve id inteiro (30002), o MangaDex
// devolve uuid em texto, e o MangaUpdates ora um, ora outro. Quando isso
// for para uma coluna `ids_externos jsonb`, o Postgres trata 30002 e
// "30002" como valores DIFERENTES — passariam pelo índice único como se
// fossem duas obras distintas, e o catálogo canônico nasceria duplicado.
// Normalizar aqui, num lugar só, é o que impede isso.
export function idExterno(valor) {
  if (valor === null || valor === undefined) return null;
  if (typeof valor === "object") return null; // {} , [] , nada disso é id
  if (typeof valor === "number" && !isFinite(valor)) return null;

  const s = String(valor).trim();
  // "0" é id de verdade em lugar nenhum, e é o que aparece quando a
  // fonte devolve campo vazio já convertido para número.
  return !s || s === "0" ? null : s;
}

// O `links` do MangaDex é irregular: às vezes o id puro ("30002"), às
// vezes a URL inteira ("https://www.mangaupdates.com/series.html?id=abc"),
// dependendo da época em que a entrada foi criada. Guardar a URL como se
// fosse id faria duas entradas da mesma obra nunca se encontrarem.
export function idDeLink(valor) {
  const s = idExterno(valor);
  if (!s || !s.includes("://")) return s;

  try {
    const u = new URL(s);
    const daQuery = u.searchParams.get("id");
    if (daQuery) return idExterno(daQuery);

    const ultimo = u.pathname.split("/").filter(Boolean).pop() || "";
    return idExterno(ultimo.replace(/\.html?$/i, ""));
  } catch (e) {
    return s; // URL torta: melhor guardar como veio do que perder o dado
  }
}

// Tira as chaves vazias em vez de deixá-las com null. Num jsonb, a chave
// presente com null e a chave ausente respondem diferente ao operador `?`
// que o índice parcial de `midias` vai usar.
const soPreenchidos = (obj) => {
  const saida = {};
  for (const [k, v] of Object.entries(obj)) if (v) saida[k] = v;
  return saida;
};

// ---------- MangaDex ----------
// A sinopse vem num mapa por idioma. Preferimos português porque o app é
// em português — e o MangaDex costuma ter `pt-br` preenchido, coisa que
// o AniList não tem em nenhuma obra.
const IDIOMAS = ["pt-br", "pt", "en"];

function descricaoMangaDex(mapa) {
  if (!mapa || typeof mapa !== "object") return "";
  for (const lang of IDIOMAS) if (mapa[lang]) return mapa[lang];
  const primeira = Object.values(mapa).find((v) => typeof v === "string" && v.trim());
  return primeira || "";
}

// Todos os outros nomes da obra, tirando o que foi escolhido para
// mostrar. Sai do MESMO conjunto de candidatos, e não só do altTitles —
// senão o título principal (que agora pode perder a escolha) sumiria da
// lista de alternativos e a busca por ele deixaria de funcionar.
function outrosTitulos(candidatos, escolhido) {
  const vistos = new Set([(escolhido || "").toLowerCase()]);
  const saida = [];
  for (const { texto } of candidatos) {
    const s = texto.trim();
    if (!s || vistos.has(s.toLowerCase())) continue;
    vistos.add(s.toLowerCase());
    saida.push(s);
  }
  return saida;
}

// ---------- Qual dos títulos mostrar ----------
// O MangaDex guarda o título principal no idioma ORIGINAL, e o resto em
// `altTitles`. Consulta real de "Lookism":
//
//   title:    { "ko-ro": "Oemo Jisangjuui" }
//   altTitles: [{ "en": "Lookism" }, { "ko": "외모지상주의" }, …]
//
// Pegar `title.en || o primeiro que aparecer` mostrava "Oemo
// Jisangjuui" para quem digitou "Lookism" — a obra certa, com um nome
// que a pessoa não reconhece, ao lado de um spin-off que ela reconhece.
// Numa lista de escolha, isso faz escolher errado.
//
// A regra: ganha o título que se parece com O QUE FOI DIGITADO. Depois
// dele, o inglês, que é o nome pelo qual mangá e manhwa circulam. Só
// então o principal, como veio.
//
// Português NÃO tem preferência aqui, e é de propósito — diferente da
// sinopse, onde tem. Quem procura em português digita o nome que
// conhece, e aí a primeira regra já resolve; forçar pt traria tradução
// obscura no lugar do nome pelo qual a obra é conhecida.
function candidatosDeTitulo(a) {
  const lista = [];
  for (const [lang, t] of Object.entries((a && a.title) || {})) {
    if (typeof t === "string" && t.trim()) lista.push({ lang, texto: t.trim(), principal: true });
  }
  for (const item of Array.isArray(a && a.altTitles) ? a.altTitles : []) {
    for (const [lang, t] of Object.entries(item || {})) {
      if (typeof t === "string" && t.trim()) lista.push({ lang, texto: t.trim() });
    }
  }
  return lista;
}

// `normalizar` do helpers joga fora tudo que não é a-z0-9 — então
// "외모지상주의" e "看臉時代" viram string VAZIA. Duas consequências, as
// duas descobertas por teste:
//
//  - quem procura no idioma original nunca acharia nada;
//  - e, pior, `"berserk".startsWith("")` é verdadeiro, então todo título
//    em coreano ou chinês pontuava como se fosse o que foi digitado.
//
// A saída é cair para o texto cru em minúsculas quando não sobra nada.
// Aí "외모지상주의" se compara com "외모지상주의", que é o que se espera.
const chave = (s) =>
  normalizar(s) ||
  String(s || "")
    .trim()
    .toLowerCase();

export function melhorTitulo(a, termo = "") {
  const lista = candidatosDeTitulo(a);
  if (!lista.length) return "";

  const alvo = chave(termo);
  const principal = lista.find((c) => c.principal) || lista[0];
  if (!alvo) return (lista.find((c) => c.lang === "en") || principal).texto;

  const nota = (c) => {
    const n = chave(c.texto);
    if (!n) return 0;
    if (n === alvo) return 4; // é exatamente o que digitou
    if (n.startsWith(alvo) || alvo.startsWith(n)) return 3; // digitou pela metade
    if (n.includes(alvo)) return 2; // está lá dentro
    if (c.lang === "en") return 1; // o nome pelo qual circula
    return 0;
  };

  // Em empate, o primeiro da lista vence — e a ordem é: título
  // principal, depois os alternativos na ordem da API.
  let melhor = principal;
  let melhorNota = nota(principal);
  for (const c of lista) {
    const n = nota(c);
    if (n > melhorNota) {
      melhor = c;
      melhorNota = n;
    }
  }
  return melhor.texto;
}

export function doMangaDex(m, termo = "") {
  const a = (m && m.attributes) || {};
  const candidatos = candidatosDeTitulo(a);
  const titulo = melhorTitulo(a, termo);
  const links = a.links || {};

  // Só o grupo "genre". O MangaDex também tem "theme", "format" e
  // "content", que são outra coisa — misturar tudo encheria a tela de
  // rótulo sem eixo comum com os `genres` do AniList.
  const generos = (a.tags || [])
    .filter((t) => t && t.attributes && t.attributes.group === "genre")
    .map(
      (t) =>
        (t.attributes.name && (t.attributes.name.en || Object.values(t.attributes.name)[0])) || ""
    )
    .filter(Boolean);

  return {
    fonte: "mangadex",
    titulo,
    altTitles: outrosTitulos(candidatos, titulo),
    sinopse: limpar(descricaoMangaDex(a.description)),
    generos,
    ano: a.year || null,
    temporada: null, // o MangaDex não tem esse dado
    adulto: a.contentRating === "erotica" || a.contentRating === "pornographic",
    ids: soPreenchidos({
      mangadex: idExterno(m && m.id),
      anilist: idDeLink(links.al),
      mal: idDeLink(links.mal),
      mangaupdates: idDeLink(links.mu),
    }),
  };
}

// ---------- AniList ----------
export function doAniList(m) {
  if (!m) return null;
  const t = m.title || {};
  const titulo = t.english || t.romaji || t.native || "";

  const alt = [t.english, t.romaji, t.native, ...(m.synonyms || [])]
    .map((s) => (typeof s === "string" ? s.trim() : ""))
    .filter((s) => s && s.toLowerCase() !== titulo.toLowerCase());

  return {
    fonte: "anilist",
    titulo,
    altTitles: [...new Set(alt)],
    sinopse: limpar(m.description),
    generos: (m.genres || []).filter((g) => typeof g === "string" && g.trim()),
    // `seasonYear` é o ano da estreia; `startDate.year` é o começo da
    // publicação. Batem quase sempre, mas quando discordam o primeiro é
    // o que o AniList mostra na ficha.
    ano: m.seasonYear || (m.startDate && m.startDate.year) || null,
    temporada: m.season || null,
    adulto: m.isAdult === true,
    ids: soPreenchidos({
      anilist: idExterno(m.id),
      mal: idExterno(m.idMal),
    }),
  };
}

// ---------- O registro de uma escolha ----------
// Do que sai daqui, o `midiasService.vincular` manda à Edge Function
// `catalogo-verificado` só `p_ids` e `p_tipo`: título, capa, sinopse e o
// resto são os da FONTE, que a função consulta (antes, iam todos para a
// `vincular_midia`, e era o navegador quem os escrevia no catálogo). Os
// outros campos continuam aqui porque são a mesma leitura da sugestão, e
// o teste deles guarda a regra de limpeza.
//
// Devolve null quando NÃO dá para catalogar. Isso não é detalhe: sem id
// externo não há o que conferir na fonte, e uma chamada que já se sabe
// que vai falhar é uma requisição desperdiçada e um erro no console por
// nada.

// Tetos iguais aos CHECK da tabela, para a recusa acontecer aqui — de
// graça — em vez de virar ida ao servidor.
const LIMITES = { titulo: 300, sinopse: 5000, generos: 12, alt: 10, fonte: 40 };

const TEMPORADAS = ["WINTER", "SPRING", "SUMMER", "FALL"];

const texto = (v, max) => {
  const s = typeof v === "string" ? v.trim() : "";
  return s ? s.slice(0, max) : null;
};

const lista = (v, max) =>
  (Array.isArray(v) ? v : [])
    .map((s) => (typeof s === "string" ? s.trim() : ""))
    .filter(Boolean)
    .slice(0, max);

export function paraMidia(sug, tipo = "manga") {
  if (!sug) return null;

  const ids = sug.ids && typeof sug.ids === "object" ? sug.ids : {};
  const limpos = {};
  // tmdb e imdb entram aqui porque série, dorama e filme não existem
  // em nenhuma das outras quatro fontes — a identidade deles é o TMDB.
  for (const chave of ["anilist", "mangadex", "mal", "mangaupdates", "tmdb", "imdb"]) {
    const v = idExterno(ids[chave]);
    if (v) limpos[chave] = v;
  }
  if (!Object.keys(limpos).length) return null;

  const titulo = texto(sug.titulo, LIMITES.titulo);
  if (!titulo) return null;

  const ano = Number(sug.ano);

  return {
    p_ids: limpos,
    p_tipo: tipo,
    p_titulo: titulo,
    p_titulo_alt: lista(sug.altTitles, LIMITES.alt),
    p_sinopse: texto(sug.sinopse, LIMITES.sinopse),
    p_capa_url: texto(sug.capa || sug.capa_url, 2000),
    p_generos: lista(sug.generos, LIMITES.generos),
    p_ano: Number.isInteger(ano) && ano >= 1000 && ano <= 2200 ? ano : null,
    p_temporada: TEMPORADAS.includes(sug.temporada) ? sug.temporada : null,
    p_adulto: sug.adulto === true,
    // De onde veio o registro. O MangaDex ganha quando os dois estão
    // presentes porque foi ele quem trouxe o conjunto de ids completo.
    p_fonte: limpos.mangadex ? "mangadex" : limpos.tmdb ? "tmdb" : "anilist",
  };
}

// ---------- a sugestão vista como MÍDIA ----------
// A descoberta fala de mídia: `{ midia_id, titulo, capa_url, tipo }` é o
// que a tira das populares devolve, o que a ficha desenha e o que a loja
// adiciona. A busca no catálogo devolve SUGESTÃO — outro formato, com os
// mesmos fatos e outros nomes (`capa` em vez de `capa_url`, `altTitles`
// em vez de `titulo_alt`).
//
// Esta função é a tradução, e ela mora aqui pela mesma razão que o
// `paraMidia`: é a única camada que conhece os dois vocabulários, e
// traduzir na tela deixaria a regra espalhada por quem desenha.
//
// ---------- o que ela NÃO faz ----------
// Não vincula nada. `midia_id` sai nulo porque o resultado de uma busca
// ainda não tem linha em `midias` — quem a cria é a Edge Function
// `catalogo-verificado`, na hora em que alguém ESCOLHE a obra (ver
// `adicionarDoCatalogo`). Olhar
// uma lista de resultados não cadastra o catálogo inteiro.
//
// A `sugestao` viaja junto justamente para esse momento: é ela que o
// `vincular` precisa, e guardá-la aqui evita que a tela tenha de
// carregar duas versões do mesmo resultado.
//
// `detalhes` tem a forma de uma LINHA de `midias` porque é assim que a
// ficha lê os dados — vindos do banco ou daqui, ela não precisa saber.
export function midiaDaSugestao(sug, tipo = "manga") {
  if (!sug || !sug.titulo) return null;
  const nota = Number(sug.nota);
  return {
    midia_id: null,
    titulo: sug.titulo,
    capa_url: sug.capa || sug.capa_url || null,
    tipo,
    sugestao: sug,
    detalhes: {
      tipo,
      titulo: sug.titulo,
      titulo_alt: Array.isArray(sug.altTitles) ? sug.altTitles : [],
      sinopse: sug.sinopse || null,
      capa_url: sug.capa || sug.capa_url || null,
      generos: Array.isArray(sug.generos) ? sug.generos : [],
      ano: sug.ano || null,
      adulto: sug.adulto === true,
      total: Number(sug.total) > 0 ? Number(sug.total) : null,
      pub: sug.pub || null,
      // ---------- de onde vem esta nota, e por que dá para dizer ----------
      // Só o AniList devolve nota nas buscas deste app: o MangaDex não
      // tem o campo, a Open Library não o pede e a lista do TMDB não o
      // traz (ver `lerLista` no lib/tmdb.js). É a mesma afirmação que o
      // `fundir` do lib/sugestoes.js já fazia — "a nota só existe no
      // AniList" — e é o que permite a ficha escrever a FONTE ao lado do
      // número em vez de mostrar uma estrela órfã.
      //
      // A escala já chega convertida para 0–10 (o AniList devolve
      // 0–100), que é a mesma das estrelas da estante.
      nota_externa: nota > 0 ? { valor: nota, fonte: "AniList" } : null,
    },
  };
}

// O total de capítulos NÃO vai para o catálogo, de propósito. Com a
// regra "primeiro que escreve ganha", o número da primeira pessoa a
// catalogar ficaria congelado para todo mundo — e obra em lançamento
// muda de total toda semana. Total continua por pessoa, em
// `obras.last_chapter`, onde o botão 🔎 já sabe atualizar.

// As `tags` do AniList ficam de fora de propósito. Elas trazem
// `isGeneralSpoiler`, e uma tag de spoiler numa lista de sugestões
// entrega o final da obra que a pessoa está prestes a adicionar. Quando
// houver uma página de obra para mostrá-las com o cuidado devido (B1),
// elas entram — com o filtro escrito junto.
