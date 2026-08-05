import { limpar } from "./sinopse";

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
  if (typeof valor === "object") return null;          // {} , [] , nada disso é id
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
    return s;   // URL torta: melhor guardar como veio do que perder o dado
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

// `altTitles` é uma lista de mapas de uma chave só: [{ ja: "…" }, { en: "…" }].
// Achatar e tirar repetido (e o próprio título principal, que às vezes
// aparece de novo em outro idioma).
function alternativosMangaDex(lista, principal) {
  const vistos = new Set([(principal || "").toLowerCase()]);
  const saida = [];
  for (const item of lista || []) {
    for (const t of Object.values(item || {})) {
      const s = typeof t === "string" ? t.trim() : "";
      if (!s || vistos.has(s.toLowerCase())) continue;
      vistos.add(s.toLowerCase());
      saida.push(s);
    }
  }
  return saida;
}

export function doMangaDex(m) {
  const a = (m && m.attributes) || {};
  const titulo = a.title ? (a.title.en || Object.values(a.title)[0] || "") : "";
  const links = a.links || {};

  // Só o grupo "genre". O MangaDex também tem "theme", "format" e
  // "content", que são outra coisa — misturar tudo encheria a tela de
  // rótulo sem eixo comum com os `genres` do AniList.
  const generos = (a.tags || [])
    .filter((t) => t && t.attributes && t.attributes.group === "genre")
    .map((t) => (t.attributes.name && (t.attributes.name.en || Object.values(t.attributes.name)[0])) || "")
    .filter(Boolean);

  return {
    fonte: "mangadex",
    titulo,
    altTitles: alternativosMangaDex(a.altTitles, titulo),
    sinopse: limpar(descricaoMangaDex(a.description)),
    generos,
    ano: a.year || null,
    temporada: null,                       // o MangaDex não tem esse dado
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

// As `tags` do AniList ficam de fora de propósito. Elas trazem
// `isGeneralSpoiler`, e uma tag de spoiler numa lista de sugestões
// entrega o final da obra que a pessoa está prestes a adicionar. Quando
// houver uma página de obra para mostrá-las com o cuidado devido (B1),
// elas entram — com o filtro escrito junto.
