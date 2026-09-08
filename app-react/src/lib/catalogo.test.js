import { describe, it, expect } from "vitest";
import {
  idExterno,
  idDeLink,
  doMangaDex,
  doAniList,
  paraMidia,
  melhorTitulo,
  midiaDaSugestao,
} from "./catalogo";

describe("idExterno: tudo vira string", () => {
  // O motivo do arquivo existir. Em jsonb, 12345 e "12345" são valores
  // diferentes e passariam pelo índice único de `midias` como se fossem
  // duas obras — o catálogo canônico nasceria duplicado.
  it("número e texto do mesmo id dão o mesmo resultado", () => {
    expect(idExterno(12345)).toBe("12345");
    expect(idExterno("12345")).toBe("12345");
    expect(idExterno(12345)).toBe(idExterno("12345"));
  });

  it("aceita uuid do MangaDex sem mexer", () => {
    const uuid = "a1c7c817-4e59-43b7-9365-09675a149a6f";
    expect(idExterno(uuid)).toBe(uuid);
  });

  it("tira espaço em volta", () => {
    expect(idExterno("  30002 ")).toBe("30002");
  });

  it("devolve null para o que não é id", () => {
    expect(idExterno(null)).toBe(null);
    expect(idExterno(undefined)).toBe(null);
    expect(idExterno("")).toBe(null);
    expect(idExterno("   ")).toBe(null);
    expect(idExterno(0)).toBe(null);
    expect(idExterno("0")).toBe(null);
    expect(idExterno({})).toBe(null);
    expect(idExterno([])).toBe(null);
    expect(idExterno(NaN)).toBe(null);
  });
});

describe("idDeLink: o `links` do MangaDex é irregular", () => {
  it("id puro passa direto", () => {
    expect(idDeLink("30002")).toBe("30002");
  });

  it("URL com ?id= devolve o id, não a URL", () => {
    expect(idDeLink("https://www.mangaupdates.com/series.html?id=abc123")).toBe("abc123");
  });

  it("URL sem query devolve o último pedaço do caminho", () => {
    expect(idDeLink("https://anilist.co/manga/30002")).toBe("30002");
    expect(idDeLink("https://myanimelist.net/manga/13/One_Piece")).toBe("One_Piece");
  });

  it("tira o .html do fim", () => {
    expect(idDeLink("https://www.mangaupdates.com/series/grand-blue.html")).toBe("grand-blue");
  });

  it("vazio continua vazio", () => {
    expect(idDeLink(null)).toBe(null);
    expect(idDeLink("")).toBe(null);
  });
});

// ---------- MangaDex ----------
const md = (extra = {}) => ({
  id: "a1c7c817-4e59-43b7-9365-09675a149a6f",
  attributes: {
    title: { en: "Chainsaw Man" },
    altTitles: [{ ja: "チェンソーマン" }, { pt: "Homem Motosserra" }],
    description: { "pt-br": "Denji quer uma vida simples.", en: "Denji wants a simple life." },
    links: { al: "105778", mal: "116778", mu: "https://www.mangaupdates.com/series.html?id=xyz" },
    tags: [
      { attributes: { name: { en: "Action" }, group: "genre" } },
      { attributes: { name: { en: "Horror" }, group: "genre" } },
      { attributes: { name: { en: "Demons" }, group: "theme" } },
      { attributes: { name: { en: "Long Strip" }, group: "format" } },
    ],
    year: 2018,
    contentRating: "safe",
    ...extra,
  },
});

describe("doMangaDex", () => {
  it("lê o que a resposta já traz e o app jogava fora", () => {
    const r = doMangaDex(md());
    expect(r.titulo).toBe("Chainsaw Man");
    expect(r.sinopse).toBe("Denji quer uma vida simples.");
    expect(r.ano).toBe(2018);
    expect(r.adulto).toBe(false);
  });

  it("prefere português na sinopse — o app é em português", () => {
    expect(doMangaDex(md()).sinopse).toBe("Denji quer uma vida simples.");
    expect(doMangaDex(md({ description: { en: "Only english." } })).sinopse).toBe("Only english.");
    expect(doMangaDex(md({ description: { ru: "Только русский." } })).sinopse).toBe(
      "Только русский."
    );
    expect(doMangaDex(md({ description: {} })).sinopse).toBe("");
  });

  it("limpa a sinopse pelo caminho", () => {
    const r = doMangaDex(
      md({
        description: {
          en: "**Aviso:** leia em [Jump](https://x.com).\n\n---\n\nLinks: https://x.com",
        },
      })
    );
    expect(r.sinopse).toBe("Aviso: leia em Jump.");
  });

  it("só o grupo genre vira gênero", () => {
    expect(doMangaDex(md()).generos).toEqual(["Action", "Horror"]);
  });

  it("os ids externos vêm de graça na mesma resposta", () => {
    // Este é o achado que muda o A1: o app já faz esta requisição e já
    // recebe as chaves do AniList, do MAL e da MangaUpdates. Não precisa
    // de busca nova nem de casamento por nome.
    expect(doMangaDex(md()).ids).toEqual({
      mangadex: "a1c7c817-4e59-43b7-9365-09675a149a6f",
      anilist: "105778",
      mal: "116778",
      mangaupdates: "xyz",
    });
  });

  it("chave que não veio fica AUSENTE, não nula", () => {
    const r = doMangaDex(md({ links: { al: "105778" } }));
    expect(r.ids).toEqual({ mangadex: "a1c7c817-4e59-43b7-9365-09675a149a6f", anilist: "105778" });
    expect("mal" in r.ids).toBe(false);
  });

  it("títulos alternativos achatados, sem repetir o principal", () => {
    const r = doMangaDex(
      md({
        altTitles: [{ ja: "チェンソーマン" }, { en: "chainsaw man" }, { pt: "Homem Motosserra" }],
      })
    );
    expect(r.altTitles).toEqual(["チェンソーマン", "Homem Motosserra"]);
  });

  it("classificação de conteúdo vira adulto", () => {
    expect(doMangaDex(md({ contentRating: "suggestive" })).adulto).toBe(false);
    expect(doMangaDex(md({ contentRating: "erotica" })).adulto).toBe(true);
    expect(doMangaDex(md({ contentRating: "pornographic" })).adulto).toBe(true);
  });

  it("resposta capenga não derruba nada", () => {
    expect(() => doMangaDex({})).not.toThrow();
    expect(() => doMangaDex(null)).not.toThrow();
    const vazio = doMangaDex({ id: "x", attributes: {} });
    expect(vazio.titulo).toBe("");
    expect(vazio.generos).toEqual([]);
    expect(vazio.altTitles).toEqual([]);
    expect(vazio.ids).toEqual({ mangadex: "x" });
  });
});

// ---------- AniList ----------
const al = (extra = {}) => ({
  id: 105778,
  idMal: 116778,
  title: { english: "Chainsaw Man", romaji: "Chainsaw Man", native: "チェンソーマン" },
  description: "Denji quer uma vida simples.<br><i>Ação.</i>",
  genres: ["Action", "Horror"],
  seasonYear: 2018,
  season: "WINTER",
  isAdult: false,
  ...extra,
});

describe("doAniList", () => {
  it("lê os campos que a query nova vai pedir", () => {
    const r = doAniList(al());
    expect(r.titulo).toBe("Chainsaw Man");
    expect(r.generos).toEqual(["Action", "Horror"]);
    expect(r.ano).toBe(2018);
    expect(r.temporada).toBe("WINTER");
    expect(r.adulto).toBe(false);
  });

  it("id inteiro vira string, igual ao do MangaDex", () => {
    // A obra vista pelas duas fontes tem que dar a MESMA chave, senão o
    // catálogo canônico ganha duas linhas para a mesma coisa.
    expect(doAniList(al()).ids.anilist).toBe("105778");
    expect(doAniList(al()).ids.anilist).toBe(doMangaDex(md()).ids.anilist);
    expect(doAniList(al()).ids.mal).toBe(doMangaDex(md()).ids.mal);
  });

  it("limpa o HTML que o asHtml:false não limpou", () => {
    expect(doAniList(al()).sinopse).toBe("Denji quer uma vida simples.\nAção.");
  });

  it("cai para romaji e depois para o nativo quando não há inglês", () => {
    expect(doAniList(al({ title: { romaji: "Kimetsu no Yaiba" } })).titulo).toBe(
      "Kimetsu no Yaiba"
    );
    expect(doAniList(al({ title: { native: "鬼滅の刃" } })).titulo).toBe("鬼滅の刃");
    expect(doAniList(al({ title: {} })).titulo).toBe("");
  });

  it("os outros títulos viram alternativos, sem repetir o principal", () => {
    const r = doAniList(
      al({
        title: { english: "Attack on Titan", romaji: "Shingeki no Kyojin" },
        synonyms: ["AoT", "Attack on Titan"],
      })
    );
    expect(r.altTitles).toEqual(["Shingeki no Kyojin", "AoT"]);
  });

  it("sem seasonYear usa o ano de início", () => {
    expect(doAniList(al({ seasonYear: null, startDate: { year: 2018 } })).ano).toBe(2018);
    expect(doAniList(al({ seasonYear: null, startDate: null })).ano).toBe(null);
  });

  it("isAdult só é verdade quando é verdade", () => {
    expect(doAniList(al({ isAdult: true })).adulto).toBe(true);
    expect(doAniList(al({ isAdult: null })).adulto).toBe(false);
    expect(doAniList(al({})).adulto).toBe(false);
  });

  it("resposta vazia devolve null em vez de estourar", () => {
    expect(doAniList(null)).toBe(null);
    expect(doAniList(undefined)).toBe(null);
    const magro = doAniList({ id: 1 });
    expect(magro.titulo).toBe("");
    expect(magro.generos).toEqual([]);
    expect(magro.ids).toEqual({ anilist: "1" });
  });
});

// ---------- paraMidia: o registro que vai para a função do banco ----------
const sug = (extra = {}) => ({
  id: "1",
  titulo: "Chainsaw Man",
  total: 97,
  pub: "finalizada",
  capa: "https://uploads.mangadex.org/covers/x/y.256.jpg",
  ano: 2018,
  sinopse: "Denji quer uma vida simples.",
  generos: ["Action", "Horror"],
  altTitles: ["チェンソーマン"],
  adulto: false,
  ids: { mangadex: "a1c7", anilist: "105778" },
  ...extra,
});

describe("paraMidia", () => {
  it("monta os parâmetros com os nomes que a função espera", () => {
    expect(paraMidia(sug(), "manga")).toEqual({
      p_ids: { anilist: "105778", mangadex: "a1c7" },
      p_tipo: "manga",
      p_titulo: "Chainsaw Man",
      p_titulo_alt: ["チェンソーマン"],
      p_sinopse: "Denji quer uma vida simples.",
      p_capa_url: "https://uploads.mangadex.org/covers/x/y.256.jpg",
      p_generos: ["Action", "Horror"],
      p_ano: 2018,
      p_temporada: null,
      p_adulto: false,
      p_fonte: "mangadex",
    });
  });

  // Sem id externo a função do banco recusa. Descobrir isso aqui evita
  // uma requisição que já se sabe que vai falhar.
  it("sem id externo não vira chamada nenhuma", () => {
    expect(paraMidia(sug({ ids: {} }))).toBe(null);
    expect(paraMidia(sug({ ids: null }))).toBe(null);
    expect(paraMidia(sug({ ids: undefined }))).toBe(null);
    expect(paraMidia(sug({ ids: { outrafonte: "9" } }))).toBe(null);
    expect(paraMidia(sug({ ids: { anilist: "" } }))).toBe(null);
    expect(paraMidia(sug({ ids: { anilist: 0 } }))).toBe(null);
    expect(paraMidia(null)).toBe(null);
  });

  it("sem título também não vai", () => {
    expect(paraMidia(sug({ titulo: "" }))).toBe(null);
    expect(paraMidia(sug({ titulo: "   " }))).toBe(null);
    expect(paraMidia(sug({ titulo: null }))).toBe(null);
  });

  it("id numérico vira texto antes de sair daqui", () => {
    expect(paraMidia(sug({ ids: { anilist: 105778 } })).p_ids).toEqual({ anilist: "105778" });
  });

  it("chave desconhecida não passa junto com as boas", () => {
    const r = paraMidia(sug({ ids: { anilist: "1", lixo: "x", __proto__: "y" } }));
    expect(r.p_ids).toEqual({ anilist: "1" });
  });

  // Os mesmos tetos dos CHECK da tabela, para a recusa sair de graça
  // aqui em vez de virar ida ao servidor.
  it("corta o que passaria do tamanho aceito", () => {
    const r = paraMidia(
      sug({
        titulo: "a".repeat(400),
        sinopse: "b".repeat(6000),
        generos: Array.from({ length: 30 }, (_, i) => `g${i}`),
        altTitles: Array.from({ length: 30 }, (_, i) => `t${i}`),
      })
    );
    expect(r.p_titulo).toHaveLength(300);
    expect(r.p_sinopse).toHaveLength(5000);
    expect(r.p_generos).toHaveLength(12);
    expect(r.p_titulo_alt).toHaveLength(10);
  });

  it("ano fora da faixa e temporada inventada viram null", () => {
    expect(paraMidia(sug({ ano: 3000 })).p_ano).toBe(null);
    expect(paraMidia(sug({ ano: 0 })).p_ano).toBe(null);
    expect(paraMidia(sug({ ano: null })).p_ano).toBe(null);
    expect(paraMidia(sug({ ano: 2018.5 })).p_ano).toBe(null);
    expect(paraMidia(sug({ temporada: "OUTONO" })).p_temporada).toBe(null);
    expect(paraMidia(sug({ temporada: "FALL" })).p_temporada).toBe("FALL");
  });

  it("campo vazio vira null, não string vazia", () => {
    const r = paraMidia(sug({ sinopse: "   ", capa: "" }));
    expect(r.p_sinopse).toBe(null);
    expect(r.p_capa_url).toBe(null);
    expect(r.p_generos).toEqual(["Action", "Horror"]);
  });

  it("adulto só é verdade quando é verdade", () => {
    expect(paraMidia(sug({ adulto: true })).p_adulto).toBe(true);
    expect(paraMidia(sug({ adulto: "sim" })).p_adulto).toBe(false);
    expect(paraMidia(sug({ adulto: undefined })).p_adulto).toBe(false);
  });

  it("a fonte é o MangaDex quando ele está entre os ids", () => {
    expect(paraMidia(sug()).p_fonte).toBe("mangadex");
    expect(paraMidia(sug({ ids: { anilist: "1", mal: "2" } })).p_fonte).toBe("anilist");
  });

  it("o tipo vem de quem chamou, não da sugestão", () => {
    expect(paraMidia(sug(), "anime").p_tipo).toBe("anime");
  });

  // Com "primeiro que escreve ganha", o total da primeira pessoa a
  // catalogar ficaria congelado para todo mundo — e obra em lançamento
  // muda de total toda semana.
  it("o total de capítulos NÃO vai para o catálogo", () => {
    const r = paraMidia(sug({ total: 97 }));
    expect(JSON.stringify(r)).not.toContain("97");
  });
});

// ---------- melhorTitulo: payload REAL de "Lookism" ----------
// O MangaDex guarda o principal no idioma original. Esta resposta veio
// de uma consulta de verdade, e é o caso que fez a lista mostrar
// "Oemo Jisangjuui" para quem digitou "Lookism".
const lookism = {
  title: { "ko-ro": "Oemo Jisangjuui" },
  altTitles: [
    { en: "Lookism" },
    { zh: "看臉時代" },
    { ko: "외모지상주의" },
    { uk: "Лукізм" },
    { vi: "Hoán Đổi Diệu Kỳ" },
    { ja: "外見至上主義" },
  ],
  links: { al: "86848", mal: "111202", mu: "0udr4gz", ap: "lookism" },
  status: "ongoing",
};

describe("melhorTitulo", () => {
  it("mostra o nome que a pessoa digitou, não o do idioma original", () => {
    expect(melhorTitulo(lookism, "Lookism")).toBe("Lookism");
  });

  it("nome digitado pela metade também acha", () => {
    expect(melhorTitulo(lookism, "look")).toBe("Lookism");
    expect(melhorTitulo(lookism, "LOOKISM")).toBe("Lookism");
  });

  it("quem digita no idioma original recebe o idioma original", () => {
    expect(melhorTitulo(lookism, "외모지상주의")).toBe("외모지상주의");
    expect(melhorTitulo(lookism, "Oemo Jisangjuui")).toBe("Oemo Jisangjuui");
  });

  it("sem termo nenhum, cai no inglês — o nome pelo qual a obra circula", () => {
    expect(melhorTitulo(lookism, "")).toBe("Lookism");
    expect(melhorTitulo(lookism)).toBe("Lookism");
  });

  it("termo que não bate com nada também cai no inglês", () => {
    expect(melhorTitulo(lookism, "berserk")).toBe("Lookism");
  });

  // Sem inglês em lugar nenhum, o principal continua valendo.
  it("sem título em inglês, fica o principal", () => {
    const so = { title: { ja: "ワンピース" }, altTitles: [{ ja: "One Piece JP" }] };
    expect(melhorTitulo(so, "algo")).toBe("ワンピース");
  });

  it("resposta sem título nenhum não vira 'undefined' na tela", () => {
    expect(melhorTitulo({}, "x")).toBe("");
    expect(melhorTitulo(null, "x")).toBe("");
    expect(melhorTitulo({ title: {}, altTitles: [] }, "x")).toBe("");
  });

  // Se altTitles vier torto, o for...of estouraria e o catch da busca
  // devolveria lista VAZIA — "sem sugestões" sem explicação.
  it("altTitles fora do formato não derruba a lista", () => {
    expect(() => melhorTitulo({ title: { en: "X" }, altTitles: { en: "Y" } }, "x")).not.toThrow();
    expect(melhorTitulo({ title: { en: "X" }, altTitles: "nada" }, "")).toBe("X");
  });
});

describe("doMangaDex com o termo buscado", () => {
  it("usa o título que combina com a busca", () => {
    const r = doMangaDex({ id: "u1", attributes: lookism }, "Lookism");
    expect(r.titulo).toBe("Lookism");
    // e o nome original não some: vira alternativo
    expect(r.altTitles).toContain("Oemo Jisangjuui");
  });

  it("os ids do payload real são lidos, inclusive o slug da MangaUpdates", () => {
    expect(doMangaDex({ id: "u1", attributes: lookism }, "Lookism").ids).toEqual({
      mangadex: "u1",
      anilist: "86848",
      mal: "111202",
      mangaupdates: "0udr4gz",
    });
  });
});

// Série, dorama e filme não existem em nenhuma das quatro fontes de
// mangá e anime: a identidade deles é o id do TMDB.
describe("paraMidia com as chaves do TMDB", () => {
  const serie = {
    id: "1668",
    titulo: "Friends",
    total: 228,
    capa: "https://image.tmdb.org/t/p/w500/f.jpg",
    ano: 1994,
    sinopse: "Seis jovens.",
    generos: ["Comédia"],
    altTitles: [],
    adulto: false,
    ids: { tmdb: "1668", imdb: "tt0108778" },
  };

  it("as duas chaves passam", () => {
    expect(paraMidia(serie, "serie").p_ids).toEqual({ tmdb: "1668", imdb: "tt0108778" });
  });

  it("a fonte registrada é o TMDB", () => {
    expect(paraMidia(serie, "serie").p_fonte).toBe("tmdb");
  });

  it("id numérico do TMDB vira texto, como todos os outros", () => {
    expect(paraMidia({ ...serie, ids: { tmdb: 1668 } }, "serie").p_ids).toEqual({ tmdb: "1668" });
  });

  it("o tipo vai junto, para o catálogo saber o que é", () => {
    expect(paraMidia(serie, "dorama").p_tipo).toBe("dorama");
    expect(paraMidia(serie, "filme").p_tipo).toBe("filme");
  });
});

// ---------- a sugestão vista como MÍDIA ----------
// A descoberta fala `{ midia_id, titulo, capa_url, tipo }`; a busca
// devolve `{ id, titulo, capa, altTitles… }`. Sem uma tradução só, cada
// tela renomearia os campos do seu jeito.
describe("midiaDaSugestao", () => {
  const sug = {
    id: "1",
    titulo: "Chainsaw Man",
    capa: "capa.jpg",
    total: 97,
    pub: "finalizada",
    ano: 2018,
    nota: 8.4,
    sinopse: "Denji quer uma vida simples.",
    generos: ["Action"],
    altTitles: ["チェンソーマン"],
    adulto: false,
    ids: { anilist: "105778" },
  };

  it("traduz os nomes dos campos que a descoberta usa", () => {
    const m = midiaDaSugestao(sug, "anime");
    expect(m).toMatchObject({ titulo: "Chainsaw Man", capa_url: "capa.jpg", tipo: "anime" });
    expect(m.detalhes).toMatchObject({
      titulo_alt: ["チェンソーマン"],
      sinopse: "Denji quer uma vida simples.",
      generos: ["Action"],
      ano: 2018,
      total: 97,
      pub: "finalizada",
      tipo: "anime",
    });
  });

  // O resultado de uma busca ainda não tem linha em `midias`: ela nasce
  // quando alguém ESCOLHE a obra, e não quando ela passa numa lista.
  it("não inventa vínculo, e leva a sugestão para quando ele for criado", () => {
    const m = midiaDaSugestao(sug, "manga");
    expect(m.midia_id).toBe(null);
    expect(m.sugestao).toBe(sug);
  });

  // A nota sai com a FONTE junto: sem ela, a ficha teria três estrelas
  // iguais (a externa, a da comunidade e a sua) sem dizer qual é qual.
  it("a nota externa carrega de onde veio", () => {
    expect(midiaDaSugestao(sug, "manga").detalhes.nota_externa).toEqual({
      valor: 8.4,
      fonte: "AniList",
    });
  });

  it("sem nota, não inventa uma", () => {
    expect(midiaDaSugestao({ ...sug, nota: null }, "manga").detalhes.nota_externa).toBe(null);
    expect(midiaDaSugestao({ ...sug, nota: 0 }, "manga").detalhes.nota_externa).toBe(null);
  });

  // Zero não é total: obra sem contagem conhecida vem com `total: 0` das
  // fontes, e escrever "0 cap." na ficha diria que ela não tem nenhum.
  it("total zero vira ausência, e não zero", () => {
    expect(midiaDaSugestao({ ...sug, total: 0 }, "manga").detalhes.total).toBe(null);
  });

  it("sem título não há mídia nenhuma", () => {
    expect(midiaDaSugestao(null, "manga")).toBe(null);
    expect(midiaDaSugestao({ id: "1" }, "manga")).toBe(null);
  });
});
