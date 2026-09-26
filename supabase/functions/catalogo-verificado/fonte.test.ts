// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  capaDoAniList,
  doAniListResposta,
  doMangaDexResposta,
  doTMDBResposta,
  pedidoDoCliente,
  type Pedido,
} from "./fonte";

const MD = "11111111-1111-1111-1111-111111111111";

describe("o pedido do navegador", () => {
  it("aceita uma identidade e ignora os metadados do cliente", () => {
    const pedido = pedidoDoCliente({
      tipo: "anime",
      ids: { anilist: "105778", mal: "999" },
      titulo: "Título adulterado",
      total: 99999,
      pub: "finalizada",
    });
    expect(pedido).toEqual({ fonte: "anilist", tipo: "anime", id: "105778" });
  });

  it("recusa id fora do formato, só MAL, tipo inventado", () => {
    expect(
      pedidoDoCliente({ tipo: "anime", ids: { anilist: "1 OR 1=1" } }),
    ).toBeNull();
    expect(pedidoDoCliente({ tipo: "manga", ids: { mal: "123" } })).toBeNull();
    expect(pedidoDoCliente({ tipo: "filme", ids: { tmdb: "-1" } })).toBeNull();
    expect(
      pedidoDoCliente({ tipo: "novela", ids: { anilist: "1" } }),
    ).toBeNull();
    expect(pedidoDoCliente({ tipo: "manga", ids: ["30002"] })).toBeNull();
    expect(pedidoDoCliente(null)).toBeNull();
  });

  // O `Int!` do GraphQL do AniList é de 32 bits: um id de dez dígitos
  // passava daqui e voltava como erro da fonte, gastando cota.
  it("id numérico tem no máximo nove dígitos", () => {
    expect(
      pedidoDoCliente({ tipo: "anime", ids: { anilist: "999999999" } }),
    ).not.toBeNull();
    expect(
      pedidoDoCliente({ tipo: "anime", ids: { anilist: "2147483648" } }),
    ).toBeNull();
    expect(
      pedidoDoCliente({ tipo: "serie", ids: { tmdb: "1234567890" } }),
    ).toBeNull();
  });

  it("escolhe a fonte mais específica do tipo", () => {
    expect(
      pedidoDoCliente({
        tipo: "manga",
        ids: { mangadex: MD, anilist: "30002" },
      }),
    ).toEqual({
      fonte: "mangadex",
      tipo: "manga",
      id: MD,
    });
    expect(
      pedidoDoCliente({ tipo: "dorama", ids: { tmdb: "1399", anilist: "5" } })
        ?.fonte,
    ).toBe("tmdb");
  });

  // O pacote original deixava sem vínculo, para sempre, o livro (o app
  // busca livro no AniList) e a série que veio do AniList.
  it("livro e série sem TMDB vão pelo AniList", () => {
    expect(
      pedidoDoCliente({ tipo: "livro", ids: { anilist: "86300" } })?.fonte,
    ).toBe("anilist");
    expect(
      pedidoDoCliente({ tipo: "serie", ids: { anilist: "1" } })?.fonte,
    ).toBe("anilist");
    expect(
      pedidoDoCliente({ tipo: "anime", ids: { mangadex: MD } }),
    ).toBeNull();
  });
});

describe("AniList", () => {
  const resposta = (media: Record<string, unknown>) => ({
    data: {
      Media: {
        id: 105778,
        type: "ANIME",
        idMal: 1234,
        title: { english: "Obra original", romaji: "Original" },
        episodes: 12,
        chapters: null,
        duration: 24,
        status: "FINISHED",
        coverImage: { large: "https://s4.anilist.co/capa.jpg" },
        ...media,
      },
    },
  });
  const anime: Pedido = { fonte: "anilist", tipo: "anime", id: "105778" };

  it("entra só com o id e o tipo pedidos", () => {
    const dados = doAniListResposta(resposta({}), anime);
    expect(dados?.p_titulo).toBe("Obra original");
    expect(dados?.p_titulo_alt).toEqual(["Original"]);
    expect(dados?.p_total).toBe(12);
    expect(dados?.p_ids).toEqual({ anilist: "105778", mal: "1234" });
    expect(dados?.p_pub).toBe("finalizada");
    expect(doAniListResposta(resposta({ id: 2 }), anime)).toBeNull();
    expect(doAniListResposta(resposta({ type: "MANGA" }), anime)).toBeNull();
  });

  it("o total é o campo que o app lê em cada tipo", () => {
    const manga: Pedido = { fonte: "anilist", tipo: "manga", id: "105778" };
    const livro: Pedido = { fonte: "anilist", tipo: "livro", id: "105778" };
    const filme: Pedido = { fonte: "anilist", tipo: "filme", id: "105778" };
    expect(
      doAniListResposta(resposta({ type: "MANGA", chapters: 380 }), manga)
        ?.p_total,
    ).toBe(380);
    expect(
      doAniListResposta(resposta({ type: "MANGA", chapters: 12 }), livro)
        ?.p_total,
    ).toBe(12);
    // filme: a duração em minutos (capitulosService: `campo: "duration"`)
    expect(doAniListResposta(resposta({ duration: 125 }), filme)?.p_total).toBe(
      125,
    );
  });

  it("limpa HTML da sinopse e corta os textos", () => {
    const dados = doAniListResposta(
      resposta({
        description: "<b>Um</b> resumo<br>longo",
        title: { english: "x".repeat(400) },
      }),
      anime,
    );
    expect(dados?.p_sinopse).toBe("Um resumo longo");
    expect(dados?.p_titulo.length).toBe(300);
  });
});

describe("MangaDex", () => {
  const pedido: Pedido = { fonte: "mangadex", tipo: "manga", id: MD };
  const resposta = (attrs: Record<string, unknown>, id = MD) => ({
    data: {
      id,
      attributes: {
        title: { en: "Mangá confirmado" },
        status: "ongoing",
        contentRating: "safe",
        description: { en: "Sinopse confirmada" },
        links: { al: "123", mal: "456", mu: "wtbemyo" },
        ...attrs,
      },
      relationships: [
        { type: "cover_art", attributes: { fileName: "cover.jpg" } },
      ],
    },
  });

  // A capa do MangaDex não carrega fora do site dele (responde um cartão
  // "You can read this at MangaDex"): a resposta daqui sai SEM capa, e o
  // atender.ts busca a do AniList ligado à obra.
  it("usa título, ids e classificação — e não grava a capa do MangaDex", () => {
    const dados = doMangaDexResposta(resposta({}), pedido);
    expect(dados?.p_titulo).toBe("Mangá confirmado");
    expect(dados?.p_ids).toEqual({
      mangadex: MD,
      anilist: "123",
      mal: "456",
      mangaupdates: "wtbemyo",
    });
    expect(dados?.p_capa_url).toBeNull();
    expect(dados?.p_total).toBeNull();
    expect(
      doMangaDexResposta(
        resposta({}, "22222222-2222-2222-2222-222222222222"),
        pedido,
      ),
    ).toBeNull();
  });

  // lib/catalogo.js, "Lookism": o título principal vem no idioma
  // original, e o inglês mora nos alternativos.
  it("prefere o inglês, mesmo quando ele está nos alternativos", () => {
    const dados = doMangaDexResposta(
      resposta({
        title: { "ko-ro": "Oemo Jisangjuui" },
        altTitles: [{ en: "Lookism" }, { ko: "외모지상주의" }],
      }),
      pedido,
    );
    expect(dados?.p_titulo).toBe("Lookism");
    expect(dados?.p_titulo_alt).toEqual(["Oemo Jisangjuui", "외모지상주의"]);
  });

  it("o último capítulo entra quando é um número inteiro", () => {
    expect(
      doMangaDexResposta(resposta({ lastChapter: "139" }), pedido)?.p_total,
    ).toBe(139);
    expect(
      doMangaDexResposta(resposta({ lastChapter: "139.5" }), pedido)?.p_total,
    ).toBeNull();
    expect(
      doMangaDexResposta(resposta({ lastChapter: "" }), pedido)?.p_total,
    ).toBeNull();
  });

  it("não aceita link torto nem nome de capa com caminho", () => {
    const r = resposta({ links: { al: "12 OR 1", mal: "abc", mu: "../x" } });
    r.data.relationships = [
      { type: "cover_art", attributes: { fileName: "../../x.jpg" } },
    ];
    const dados = doMangaDexResposta(r, pedido);
    expect(dados?.p_ids).toEqual({ mangadex: MD });
    expect(dados?.p_capa_url).toBeNull();
  });
});

describe("a capa do AniList de uma obra do MangaDex", () => {
  const corpo = (id: number, large: unknown) => ({
    data: { Media: { id, coverImage: { large } } },
  });
  const AL =
    "https://s4.anilist.co/file/anilistcdn/media/manga/cover/large/bx113138.jpg";

  it("a capa do id pedido, do host do AniList", () => {
    expect(capaDoAniList(corpo(113138, AL), "113138")).toBe(AL);
    expect(
      capaDoAniList(corpo(1, "https://img.anili.st/media/1.jpg"), "1"),
    ).toBe("https://img.anili.st/media/1.jpg");
  });

  it("outro id, outro host ou sem https: nada", () => {
    expect(capaDoAniList(corpo(999, AL), "113138")).toBeNull();
    expect(
      capaDoAniList(
        corpo(1, "https://uploads.mangadex.org/covers/x/y.jpg"),
        "1",
      ),
    ).toBeNull();
    expect(
      capaDoAniList(corpo(1, "https://exemplo.com/capa.jpg"), "1"),
    ).toBeNull();
    expect(
      capaDoAniList(corpo(1, "http://s4.anilist.co/capa.jpg"), "1"),
    ).toBeNull();
    expect(capaDoAniList(corpo(1, null), "1")).toBeNull();
    expect(capaDoAniList({ errors: [{ status: 404 }] }, "1")).toBeNull();
  });
});

describe("TMDB", () => {
  it("filme: o total é a duração em minutos", () => {
    const pedido: Pedido = { fonte: "tmdb", tipo: "filme", id: "550" };
    const dados = doTMDBResposta(
      {
        id: 550,
        title: "Filme confirmado",
        original_title: "Original",
        release_date: "1999-10-15",
        status: "Released",
        imdb_id: "tt0137523",
        runtime: 139,
        poster_path: "/poster.jpg",
        genres: [{ name: "Drama" }],
      },
      pedido,
    );
    expect(dados?.p_titulo).toBe("Filme confirmado");
    expect(dados?.p_total).toBe(139);
    expect(dados?.p_ano).toBe(1999);
    expect(dados?.p_ids).toEqual({ tmdb: "550", imdb: "tt0137523" });
    expect(dados?.p_capa_url).toBe(
      "https://image.tmdb.org/t/p/w500/poster.jpg",
    );
  });

  it("série: episódios, e o IMDb dos ids externos", () => {
    const pedido: Pedido = { fonte: "tmdb", tipo: "serie", id: "1399" };
    const dados = doTMDBResposta(
      {
        id: 1399,
        name: "Série confirmada",
        number_of_episodes: 73,
        status: "Ended",
        external_ids: { imdb_id: "tt0944947" },
      },
      pedido,
    );
    expect(dados?.p_total).toBe(73);
    expect(dados?.p_pub).toBe("finalizada");
    expect(dados?.p_ids).toEqual({ tmdb: "1399", imdb: "tt0944947" });
  });

  it("id diferente na resposta: nada", () => {
    const pedido: Pedido = { fonte: "tmdb", tipo: "filme", id: "550" };
    expect(doTMDBResposta({ id: 551, title: "Outro" }, pedido)).toBeNull();
  });
});
