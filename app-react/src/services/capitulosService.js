import { sb } from "../lib/supabase";
import { normalizar } from "../lib/helpers";

// ---------- Camada de serviço: busca de capítulos ----------
// Descobre quantos capítulos a obra já tem, a situação da publicação
// e a capa oficial. Tenta MangaDex primeiro (mais atualizado para
// manhwa/scan) e cai para o AniList.

const MANGADEX_BASE = "https://api.mangadex.org";

// A API do MangaDex não libera acesso direto do navegador (CORS),
// então passamos por uma Edge Function do Supabase ou por proxies públicos.
const PROXIES = [
  (u) => "https://api.codetabs.com/v1/proxy/?quest=" + encodeURIComponent(u),
  (u) => "https://api.allorigins.win/raw?url=" + encodeURIComponent(u),
  (u) => "https://corsproxy.org/?url=" + encodeURIComponent(u),
];

const fetchComTimeout = (url, ms = 8000, opcoes = {}) => {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  return fetch(url, { ...opcoes, signal: ctrl.signal }).finally(() => clearTimeout(t));
};

async function proxyFetch(url) {
  let ultimoErro;
  for (const montar of PROXIES) {
    try {
      const r = await fetchComTimeout(montar(url));
      if (!r.ok) { ultimoErro = new Error("HTTP " + r.status); continue; }
      const txt = await r.text();
      try { return JSON.parse(txt); } catch (e) { ultimoErro = new Error("resposta inválida"); }
    } catch (e) { ultimoErro = e; }
  }
  throw ultimoErro || new Error("todos os proxies falharam");
}

async function mangadexFetch(path) {
  try {
    const { data, error } = await sb.functions.invoke("buscar-mangadex", { body: { path } });
    if (!error && data) return data;
  } catch (e) { /* Edge Function indisponível: cai para o proxy */ }
  return proxyFetch(MANGADEX_BASE + path);
}

const TEXTO_ESTADO = { finalizada: "finalizada", lancamento: "em lançamento", pausada: "em hiato" };

export async function buscarViaMangaDex(nome) {
  const path = "/manga?limit=5&order[relevance]=desc"
    + "&contentRating[]=safe&contentRating[]=suggestive&contentRating[]=erotica&contentRating[]=pornographic"
    + "&includes[]=cover_art"
    + "&title=" + encodeURIComponent(nome);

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
      const feed = `/manga/${manga.id}/feed?limit=1&order[chapter]=desc`
        + "&translatedLanguage[]=pt-br&translatedLanguage[]=en"
        + "&contentRating[]=safe&contentRating[]=suggestive&contentRating[]=erotica";
      const fj = await mangadexFetch(feed);
      const c = fj && fj.data && fj.data[0];
      if (c && c.attributes && c.attributes.chapter) {
        total = parseFloat(c.attributes.chapter) || 0;
        aprox = total > 0;
      }
    } catch (e) { /* sem feed, segue com 0 */ }
  }

  const estado = ({ completed: "finalizada", ongoing: "lancamento", hiatus: "pausada", cancelled: "pausada" })[manga.attributes.status] || "lancamento";

  // Capa: o relationship cover_art traz o fileName; a URL segue o padrão do MangaDex.
  let capa = null;
  const cov = (manga.relationships || []).find((r) => r.type === "cover_art");
  if (cov && cov.attributes && cov.attributes.fileName) {
    capa = `https://uploads.mangadex.org/covers/${manga.id}/${cov.attributes.fileName}.512.jpg`;
  }

  return { titulo, total, aprox, pub: estado, estadoTxt: TEXTO_ESTADO[estado], capa };
}

export async function buscarViaAniList(nome) {
  const res = await fetchComTimeout("https://graphql.anilist.co", 8000, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      query: `query ($q: String) { Media(search: $q, type: MANGA) { title { english romaji } chapters status coverImage { large } } }`,
      variables: { q: nome },
    }),
  });
  if (!res.ok) throw new Error("anilist");

  const j = await res.json();
  const m = j && j.data && j.data.Media;
  if (!m) return null;

  const estado = ({ FINISHED: "finalizada", RELEASING: "lancamento", HIATUS: "pausada", CANCELLED: "pausada" })[m.status] || "lancamento";
  return {
    titulo: m.title.english || m.title.romaji || nome,
    total: m.chapters || 0,
    aprox: false,
    pub: estado,
    estadoTxt: TEXTO_ESTADO[estado],
    capa: (m.coverImage && m.coverImage.large) || null,
  };
}

// A busca por relevância às vezes acha uma obra parecida (spin-off,
// versão colorida, algo com uma palavra em comum), não a certa. Só
// confia na contagem se o título achado for realmente o que foi
// buscado — senão é melhor devolver nada do que preencher errado.
function tituloConfiavel(buscado, encontrado) {
  const a = normalizar(buscado);
  const b = normalizar(encontrado);
  if (!a || !b) return false;
  if (a === b) return true;
  const [menor, maior] = a.length <= b.length ? [a, b] : [b, a];
  return maior.startsWith(menor) && menor.length / maior.length >= 0.6;
}

// Consulta MangaDex e AniList ao mesmo tempo (em vez de só cair para o
// segundo quando o primeiro falha) e cruza os dois resultados:
//  - nenhum título bate com o que foi buscado -> devolve null (fica em
//    branco no formulário, para preencher à mão);
//  - só um título bate -> usa esse;
//  - os dois batem e concordam na contagem -> usa com confiança alta;
//  - os dois batem mas DISCORDAM na contagem -> devolve "incerto" com
//    as duas opções, sem preencher nada sozinho.
export async function buscarCapitulos(nome) {
  const [mdR, alR] = await Promise.allSettled([buscarViaMangaDex(nome), buscarViaAniList(nome)]);
  const md = mdR.status === "fulfilled" ? mdR.value : null;
  const al = alR.status === "fulfilled" ? alR.value : null;

  const mdOk = !!(md && tituloConfiavel(nome, md.titulo));
  const alOk = !!(al && tituloConfiavel(nome, al.titulo));

  if (!mdOk && !alOk) return null;
  if (mdOk && !alOk) return md;
  if (alOk && !mdOk) return al;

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
  return md.total >= al.total ? md : al;
}

// Confere várias obras em sequência (com pausa entre elas, para não
// esbarrar no limite das APIs públicas). Devolve { [obraId]: resultado }.
export async function conferirVarias(obras, aoProgresso) {
  const saida = {};
  for (let i = 0; i < obras.length; i++) {
    const o = obras[i];
    if (aoProgresso) aoProgresso(i + 1, obras.length, o.name);
    try {
      const r = await buscarCapitulos(o.name);
      if (r && r.total > 0) saida[o.id] = r;
    } catch (e) { /* ignora a que falhar e segue */ }
    if (i < obras.length - 1) await new Promise((r) => setTimeout(r, 350));
  }
  return saida;
}

// Sugestões enquanto a pessoa digita o nome: várias opções com capa e
// total de capítulos, para escolher em vez de digitar tudo na mão.
export async function buscarSugestoes(nome, limite = 5) {
  if (!nome || nome.trim().length < 3) return [];
  const termo = nome.trim();

  try {
    const path = `/manga?limit=${limite}&order[relevance]=desc`
      + "&contentRating[]=safe&contentRating[]=suggestive&contentRating[]=erotica&contentRating[]=pornographic"
      + "&includes[]=cover_art&title=" + encodeURIComponent(termo);

    const bj = await mangadexFetch(path);
    const lista = (bj && bj.data) || [];

    return lista.map((m) => {
      const titulo = m.attributes.title.en || Object.values(m.attributes.title)[0] || termo;
      const total = parseFloat(m.attributes.lastChapter) || 0;
      const estado = ({ completed: "finalizada", ongoing: "lancamento",
                        hiatus: "pausada", cancelled: "pausada" })[m.attributes.status] || "lancamento";

      let capa = null;
      const cov = (m.relationships || []).find((r) => r.type === "cover_art");
      if (cov && cov.attributes && cov.attributes.fileName) {
        capa = `https://uploads.mangadex.org/covers/${m.id}/${cov.attributes.fileName}.256.jpg`;
      }

      const ano = m.attributes.year || null;
      return { id: m.id, titulo, total, pub: estado, capa, ano };
    });
  } catch (e) {
    return [];   // sem sugestão é melhor que erro na cara do usuário
  }
}
