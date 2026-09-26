import { normalizar } from "./helpers";

// ---------- Juntar o que dois catálogos dizem da mesma obra ----------
// O MangaDex e o AniList descrevem as MESMAS obras, cada um bem numa
// coisa e mal na outra:
//
//   MangaDex  casa melhor com o que se digita em manhwa/manhua, e sabe
//             o estado da publicação. Mas `lastChapter` vem vazio na
//             maioria das entradas, não tem nota nenhuma, e a capa que
//             ele serve é bloqueada fora do site dele.
//   AniList   tem `chapters`, `averageScore` e capa que carrega em
//             qualquer lugar. Mas o acervo de manhwa é mais pobre e o
//             título vem no romaji com mais frequência.
//
// O app escolhia UM dos dois por obra ("se o MangaDex respondeu, pronto")
// e ficava com os defeitos do escolhido. Buscar "Solo leveling" como
// mangá dava capa de aviso, "sem contagem" e nenhuma nota; o MESMO termo
// como livro (que por acaso consulta o AniList) devolvia capa de verdade,
// 201 capítulos e ★ 8.4.
//
// Aqui as duas listas viram uma, campo a campo.

// ---------- a chave de junção é o ID, não o título ----------
// E isso é o que faz esta função valer a pena: `doMangaDex` lê
// `links.al` e `links.mal`, então a entrada do MangaDex normalmente
// CARREGA o id do AniList da mesma obra. Não é parecença de texto — é
// igualdade.
//
// Casar por título seria adivinhação: "Solo Leveling", "Solo Leveling
// (Book Version)" e "ナは俺だけレベルアップな件" são a mesma história com
// três nomes, e "Solo Leveling: Ragnarok" é outra história com nome
// parecido. Errar para qualquer lado funde obras diferentes ou deixa a
// mesma obra duplicada na lista.
//
// O título só entra quando não há id nenhum em comum, e aí é o
// desempate possível — não o preferido.
//
// ---------- e a exceção, que é o LIVRO ----------
// A Open Library não referencia o AniList nem o contrário: são catálogos
// de mundos diferentes, e nenhuma entrada de um carrega o id do outro.
// Entre essas duas listas o título não é "o desempate possível" — é o
// ÚNICO parentesco que existe. Sem ele, "Solo Leveling" aparece duas
// vezes na busca de livro: uma da Open Library sem contagem, outra do
// AniList com 201 capítulos.
//
// Por isso `porTitulo` é um parâmetro, e não o padrão. Ligá-lo para todo
// mundo mudaria a junção de mangá — onde o id existe e é confiável — em
// troca de nada. Quem liga é a busca de livro, que sabe que está
// juntando dois catálogos sem id em comum.
const CHAVES = ["anilist", "mal", "mangaupdates", "mangadex"];

export function chavesDe(sug, porTitulo = false) {
  const ids = (sug && sug.ids) || {};
  const fora = CHAVES.filter((k) => ids[k]).map((k) => `${k}:${ids[k]}`);
  if (fora.length) {
    if (!porTitulo) return fora;
    const t = normalizar(sug && sug.titulo);
    return t ? [...fora, `t:${t}`] : fora;
  }
  // Sem id externo: o título normalizado é o que sobra. `normalizar`
  // joga fora tudo que não é a-z0-9, então título só em coreano vira
  // string vazia — e chave vazia casaria TODAS as entradas assim entre
  // si. Nesse caso é melhor não ter chave: a obra fica sozinha.
  const t = normalizar(sug && sug.titulo);
  return t ? [`t:${t}`] : [];
}

// ---------- a capa do MangaDex não serve fora do MangaDex ----------
// O `uploads.mangadex.org` responde com um cartão escrito "You can read
// the at MANGADEX" quando a imagem é pedida de outro domínio. Ou seja:
// a requisição dá certo, a `<img>` carrega, e o que aparece na lista é
// um aviso no lugar de toda capa.
//
// Não dá para descobrir isso pelo status HTTP — só olhando o pixel. Por
// isso a regra é pela ORIGEM, e não por tentar carregar e ver no que dá.
//
// ---------- a origem é o HOST, e não o texto ----------
// Uma capa colada de outro site pode trazer o endereço do MangaDex no
// caminho ou na busca — um proxy de imagem, `?url=uploads.mangadex.org/…`
// — e carregar normalmente: quem pede ao MangaDex é o proxy. Procurar o
// texto em qualquer lugar da URL escondia essa capa (apontado na revisão
// do PR #324, quando a `Capa` passou a usar esta regra). A base é só
// para ler o endereço sem esquema (`//uploads.mangadex.org/…`), que o
// navegador pediria ao MangaDex do mesmo jeito.
const HOST_MANGADEX = "uploads.mangadex.org";
const ehDoMangaDex = (url) => {
  try {
    const host = new URL(url, "https://estanty.invalid/").hostname;
    return host.replace(/\.$/, "") === HOST_MANGADEX;
  } catch {
    return /uploads\.mangadex\.org/i.test(url);
  }
};

export const capaQueCarrega = (url) =>
  typeof url === "string" && url.trim() && !ehDoMangaDex(url) ? url : null;

// ---------- juntar dois registros da mesma obra ----------
// Campo a campo, e sempre do mesmo jeito: quem tem dado ganha de quem
// não tem. Onde os dois têm, vale a ordem em que as listas chegaram —
// por isso `mesclarSugestoes` recebe a preferida primeiro.
//
// `total` é a exceção e é o pedido explícito: entre duas versões da
// mesma obra, vale a MAIOR contagem. O MangaDex costuma trazer 0 e o
// AniList o número certo; e quando os dois trazem, o maior é o que está
// mais atualizado.
function fundir(base, extra) {
  const junto = { ...base };

  for (const campo of ["titulo", "pub", "ano", "sinopse", "adulto"]) {
    if (vazio(junto[campo]) && !vazio(extra[campo])) junto[campo] = extra[campo];
  }

  junto.total = Math.max(Number(base.total) || 0, Number(extra.total) || 0);

  // A nota só existe no AniList; a capa, só uma das duas presta.
  if (!(Number(junto.nota) > 0) && Number(extra.nota) > 0) junto.nota = extra.nota;
  if (!capaQueCarrega(junto.capa)) junto.capa = capaQueCarrega(extra.capa) || junto.capa;

  // Listas: a maior ganha, em vez de concatenar. Somar os gêneros dos
  // dois catálogos daria oito rótulos numa linha que mostra três, e
  // somar os títulos alternativos encheria a busca de sinônimos.
  for (const campo of ["generos", "altTitles"]) {
    const a = Array.isArray(junto[campo]) ? junto[campo] : [];
    const b = Array.isArray(extra[campo]) ? extra[campo] : [];
    if (b.length > a.length) junto[campo] = b;
  }

  // Os ids se somam: é justamente o que faz a obra ser reconhecida na
  // próxima busca, e o que a tabela `midias` vai gravar.
  junto.ids = { ...(extra.ids || {}), ...(base.ids || {}) };

  return junto;
}

const vazio = (v) => v === null || v === undefined || v === "";

// ---------- a ORDEM não é mexida aqui, de propósito ----------
// A tentação é rebaixar quem fica sem capa e sem contagem — que é a
// assinatura do derivado (doujinshi, "Pre-serialization", "Book
// Version") que o `order[relevance]` do MangaDex empurra para o topo.
//
// Fica de fora porque reordenar é uma decisão sobre o que a pessoa
// procurava, e esta função não sabe isso: ela só sabe quem tem qual
// campo preenchido. Mexer na ordem por causa de dado faltando faria a
// lista mudar de posição conforme o catálogo estivesse mais ou menos
// completo naquele dia — e às vezes o derivado É o que se quer.
//
// A relevância de cada catálogo continua valendo, e a ordem de saída é
// a ordem de chegada: as listas entram na ordem de preferência, e uma
// obra que aparece nas duas fica na posição em que apareceu primeiro.
export function mesclarSugestoes(listas, limite = 5, porTitulo = false) {
  const porChave = new Map();
  const ordem = [];

  for (const lista of listas) {
    for (const sug of Array.isArray(lista) ? lista : []) {
      if (!sug || !sug.titulo) continue;

      const chaves = chavesDe(sug, porTitulo);
      const jaVista = chaves.map((k) => porChave.get(k)).find(Boolean);

      if (jaVista) {
        const fundido = fundir(jaVista.sug, sug);
        jaVista.sug = fundido;
        // As chaves do registro novo passam a apontar para o fundido —
        // sem isto, uma terceira entrada que casasse só pelo id do
        // MangaDex entraria como obra separada.
        for (const k of chavesDe(fundido, porTitulo)) porChave.set(k, jaVista);
        continue;
      }

      const entrada = { sug };
      ordem.push(entrada);
      for (const k of chaves) porChave.set(k, entrada);
    }
  }

  return ordem.map((e) => e.sug).slice(0, limite);
}
