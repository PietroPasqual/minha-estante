import { describe, it, expect } from "vitest";
import { mesclarSugestoes, chavesDe, capaQueCarrega } from "./sugestoes";

const CAPA_MD = "https://uploads.mangadex.org/covers/abc/def.256.jpg";
const CAPA_AL = "https://s4.anilist.co/file/anilistcdn/media/manga/cover/large/x1.jpg";

// Como o MangaDex costuma responder: sem contagem, sem nota, capa que
// não carrega fora do site dele — mas com o id do AniList em `links.al`,
// que `doMangaDex` já extrai.
const doMangaDex = (extra = {}) => ({
  id: "md-1",
  titulo: "Solo Leveling",
  total: 0,
  pub: "finalizada",
  capa: CAPA_MD,
  ano: 2018,
  generos: ["Action", "Adventure"],
  altTitles: ["나 혼자만 레벨업"],
  ids: { mangadex: "uuid-md", anilist: "105398" },
  ...extra,
});

// Como o AniList responde: contagem e nota preenchidas, capa que carrega.
const doAniList = (extra = {}) => ({
  id: "105398",
  titulo: "Solo Leveling",
  total: 201,
  pub: "finalizada",
  capa: CAPA_AL,
  ano: 2018,
  nota: 8.4,
  generos: ["Action", "Adventure", "Fantasy"],
  altTitles: ["Only I Level Up"],
  ids: { anilist: "105398", mal: "121496" },
  ...extra,
});

describe("a capa que carrega fora do catálogo", () => {
  // O `uploads.mangadex.org` responde com um cartão escrito "You can read
  // the at MANGADEX" quando a imagem é pedida de outro domínio: a
  // requisição dá certo e o que aparece na lista é um aviso. Não dá para
  // saber isso pelo status HTTP — só pela origem.
  it("a do MangaDex não serve", () => {
    expect(capaQueCarrega(CAPA_MD)).toBe(null);
  });

  it("a do AniList serve", () => {
    expect(capaQueCarrega(CAPA_AL)).toBe(CAPA_AL);
  });

  it("sem capa continua sem capa", () => {
    expect(capaQueCarrega(null)).toBe(null);
    expect(capaQueCarrega("")).toBe(null);
    expect(capaQueCarrega("   ")).toBe(null);
  });

  // Apontado na revisão do PR #324: a regra procurava o texto em
  // qualquer lugar da URL, e escondia a capa de um proxy de imagem que
  // leva o endereço do MangaDex na busca — e que carrega, porque quem
  // pede ao MangaDex é o proxy.
  it("é pelo host: o MangaDex no caminho ou na busca de outro site não conta", () => {
    const PROXY = "https://images.weserv.nl/?url=uploads.mangadex.org/covers/abc/def.256.jpg";
    const CAMINHO = "https://exemplo.com/uploads.mangadex.org/capa.jpg";
    expect(capaQueCarrega(PROXY)).toBe(PROXY);
    expect(capaQueCarrega(CAMINHO)).toBe(CAMINHO);
  });

  it("o host do MangaDex continua fora em qualquer grafia que o navegador pediria", () => {
    expect(capaQueCarrega("https://UPLOADS.MangaDex.org/covers/abc/def.jpg")).toBe(null);
    expect(capaQueCarrega("//uploads.mangadex.org/covers/abc/def.jpg")).toBe(null);
    expect(capaQueCarrega("https://uploads.mangadex.org./covers/abc/def.jpg")).toBe(null);
    expect(capaQueCarrega("http://uploads.mangadex.org:80/covers/abc/def.jpg")).toBe(null);
    expect(capaQueCarrega("  https://uploads.mangadex.org/covers/abc/def.jpg  ")).toBe(null);
  });
});

// ---------- a chave é o ID, não o título ----------
// `doMangaDex` lê `links.al`, então a entrada do MangaDex normalmente
// CARREGA o id do AniList da mesma obra. Casar por texto seria
// adivinhação — "Solo Leveling" e "Solo Leveling: Ragnarok" são obras
// diferentes com nomes parecidos.
describe("como duas entradas se reconhecem", () => {
  it("id externo vira chave", () => {
    expect(chavesDe(doAniList())).toContain("anilist:105398");
    expect(chavesDe(doMangaDex())).toContain("anilist:105398");
  });

  it("sem id nenhum, cai para o título normalizado", () => {
    expect(chavesDe({ titulo: "Solo Leveling", ids: {} })).toEqual(["t:solo leveling"]);
  });

  // `normalizar` joga fora tudo que não é a-z0-9, então título só em
  // coreano vira string vazia — e chave vazia casaria TODAS as entradas
  // assim entre si, fundindo obras que não têm nada a ver.
  it("título que normaliza para nada não vira chave", () => {
    expect(chavesDe({ titulo: "나 혼자만 레벨업", ids: {} })).toEqual([]);
  });
});

describe("juntar o que os dois catálogos sabem", () => {
  it("a mesma obra vira uma linha só", () => {
    const r = mesclarSugestoes([[doMangaDex()], [doAniList()]]);
    expect(r).toHaveLength(1);
  });

  // O caso das duas capturas: o mesmo termo dava capa de aviso e "sem
  // contagem" como mangá, e capa de verdade com 201 cap. e ★ 8.4 como
  // livro — porque livro consulta o AniList por acaso.
  it("a linha fica com a capa, a contagem e a nota que existirem", () => {
    const [r] = mesclarSugestoes([[doMangaDex()], [doAniList()]]);
    expect(r.capa).toBe(CAPA_AL);
    expect(r.total).toBe(201);
    expect(r.nota).toBe(8.4);
  });

  // O MangaDex vem primeiro porque casa melhor com o que se digita em
  // manhwa/manhua — o título dele é o que a pessoa reconhece.
  it("o título é o da lista preferida", () => {
    const [r] = mesclarSugestoes([
      [doMangaDex({ titulo: "Solo Leveling" })],
      [doAniList({ titulo: "Na Honjaman Level Up" })],
    ]);
    expect(r.titulo).toBe("Solo Leveling");
  });

  // Entre versões da mesma obra vale a MAIOR: o MangaDex costuma trazer
  // 0, e quando os dois trazem número, o maior é o mais atualizado.
  it("a contagem maior ganha, venha de onde vier", () => {
    const [r] = mesclarSugestoes([[doMangaDex({ total: 270 })], [doAniList({ total: 201 })]]);
    expect(r.total).toBe(270);
  });

  it("os ids das duas fontes se somam", () => {
    const [r] = mesclarSugestoes([[doMangaDex()], [doAniList()]]);
    expect(r.ids).toEqual({ mangadex: "uuid-md", anilist: "105398", mal: "121496" });
  });

  // Somar os gêneros dos dois daria oito rótulos numa linha que mostra
  // três. A lista maior ganha inteira, em vez de virar mistura.
  it("a lista de gêneros maior ganha, sem concatenar", () => {
    const [r] = mesclarSugestoes([[doMangaDex()], [doAniList()]]);
    expect(r.generos).toEqual(["Action", "Adventure", "Fantasy"]);
  });

  it("obra que só um catálogo tem continua na lista", () => {
    const r = mesclarSugestoes([
      [doMangaDex()],
      [doAniList(), doAniList({ id: "9", titulo: "Outra", ids: { anilist: "999" } })],
    ]);
    expect(r.map((x) => x.titulo)).toEqual(["Solo Leveling", "Outra"]);
  });

  // Nomes parecidos, ids diferentes: são obras diferentes e não podem
  // virar uma.
  it("obra de nome parecido NÃO é fundida", () => {
    const r = mesclarSugestoes([
      [doMangaDex()],
      [doAniList({ id: "2", titulo: "Solo Leveling: Ragnarok", ids: { anilist: "777" } })],
    ]);
    expect(r).toHaveLength(2);
  });

  // ---------- a terceira entrada que casa pelo outro id ----------
  // Sem repontar as chaves para o registro já fundido, uma entrada que
  // casasse só pelo id do MangaDex entraria como obra separada — a mesma
  // obra apareceria duas vezes na lista.
  it("uma terceira entrada casa pelo id que o fundido herdou", () => {
    const r = mesclarSugestoes([
      [doMangaDex()], // traz mangadex + anilist
      [doAniList()], // casa por anilist, e o fundido guarda o mal
      [{ titulo: "Solo Leveling", total: 0, ids: { mal: "121496" } }], // casa pelo mal
    ]);
    expect(r).toHaveLength(1);
  });

  it("respeita o limite pedido", () => {
    const muitas = Array.from({ length: 9 }, (_, i) => ({
      titulo: "Obra " + i,
      total: i,
      ids: { anilist: String(i) },
    }));
    expect(mesclarSugestoes([muitas], 5)).toHaveLength(5);
  });

  it("lista vazia, entrada torta e nulo não derrubam nada", () => {
    expect(mesclarSugestoes([])).toEqual([]);
    expect(mesclarSugestoes([null, undefined])).toEqual([]);
    expect(mesclarSugestoes([[null, {}, { titulo: "" }]])).toEqual([]);
  });
});

// ---------- juntar por título é opção, e não padrão ----------
// A Open Library não referencia o AniList nem o contrário: entre esses
// dois catálogos o título é o ÚNICO parentesco que existe. Sem ligar a
// opção, "Solo Leveling" aparece duas vezes na busca de livro — uma sem
// contagem, outra com 201 capítulos.
//
// E ela é OPÇÃO porque ligá-la para todo mundo mudaria a junção de
// mangá, onde o id existe e é confiável, em troca de nada.
describe("mesclar por título, só quando pedido", () => {
  const daOL = { titulo: "Solo Leveling", total: 0, ids: { openlibrary: "OL1W" }, capa: "ol.jpg" };
  const doAL = { titulo: "Solo Leveling", total: 201, nota: 8.4, ids: { anilist: "105398" } };

  it("sem a opção, os dois catálogos viram DUAS linhas", () => {
    expect(mesclarSugestoes([[daOL], [doAL]], 5)).toHaveLength(2);
  });

  it("com a opção, viram uma só — e o número vem de quem sabe contar", () => {
    const r = mesclarSugestoes([[daOL], [doAL]], 5, true);
    expect(r).toHaveLength(1);
    expect(r[0].total).toBe(201);
    expect(r[0].nota).toBe(8.4);
    // e os ids se somam: é o que faz a obra ser reconhecida na próxima busca
    expect(r[0].ids).toEqual({ openlibrary: "OL1W", anilist: "105398" });
  });

  // O padrão continua sendo o id: dois registros de mesmo título com ids
  // DIFERENTES continuam separados em mangá, que é a regra que o
  // comentário do topo defende.
  it("o padrão não mudou para quem tem id", () => {
    const a = { titulo: "Ragnarok", total: 10, ids: { anilist: "1" } };
    const b = { titulo: "Ragnarok", total: 20, ids: { anilist: "2" } };
    expect(mesclarSugestoes([[a], [b]], 5)).toHaveLength(2);
  });
});
