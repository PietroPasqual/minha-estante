import { describe, it, expect, vi, beforeEach } from "vitest";

const { anilistFetch } = vi.hoisted(() => ({ anilistFetch: vi.fn() }));
vi.mock("../capitulosService", async (original) => ({
  ...(await original()),
  anilistFetch: (...a) => anilistFetch(...a),
}));

import { lerLista } from "./anilist";

const media = (extra = {}) => ({
  id: 30002,
  type: "MANGA",
  chapters: 374,
  episodes: null,
  status: "FINISHED",
  title: { english: "Berserk", romaji: "Berserk", native: "ベルセルク" },
  coverImage: { large: "capa.jpg" },
  genres: ["Action", "Horror"],
  ...extra,
});

const entrada = (extra = {}) => ({
  status: "CURRENT",
  progress: 100,
  score: 9.5,
  notes: "",
  media: media(),
  ...extra,
});

const resposta = (entradas) => ({
  ok: true,
  json: async () => ({ data: { MediaListCollection: { lists: [{ entries: entradas }] } } }),
});

const vazia = () => resposta([]);

// A leitura faz DUAS consultas (MANGA e ANIME). O padrão é: mangá
// responde, anime vem vazio.
const responder = (mangas, animes = []) => {
  anilistFetch.mockImplementation(async (_q, vars) =>
    vars.t === "MANGA" ? resposta(mangas) : resposta(animes)
  );
};

// As chaves do corpo importam: `mockReset()` DEVOLVE o mock, e o Vitest
// trata o retorno de um `beforeEach` como função de limpeza — ele
// chamaria o próprio mock, sem argumento nenhum, depois de cada teste.
beforeEach(() => {
  anilistFetch.mockReset();
});

describe("a lista pública, pelo @", () => {
  it("traduz a entrada para o formato do importador", async () => {
    responder([entrada()]);
    const [e] = await lerLista("fulano");
    expect(e).toEqual({
      fonte: "anilist",
      idExterno: "30002",
      titulo: "Berserk",
      titulos: ["Berserk", "Berserk", "ベルセルク"],
      tipo: "manga",
      statusExterno: "CURRENT",
      progresso: 100,
      total: 374,
      nota: 9.5,
      pub: "finalizada",
      capa: "capa.jpg",
      notas: "",
      // em inglês: quem traduz é o lib/importar.js, pelo mesmo caminho
      // que a tela de cadastro usa
      generos: ["Action", "Horror"],
    });
  });

  // ---------- a tag que sumia ----------
  // O dono relatou que a importação não trazia tag nenhuma. Não era
  // mapeamento perdido no caminho: `genres` não aparecia uma vez sequer
  // neste arquivo, e o AniList só devolve o que a consulta seleciona.
  // Sem esta asserção o conserto volta calado — nenhum outro teste olha
  // o TEXTO da consulta, e um dublê responde o que a gente mandar ele
  // responder, tenha o campo sido pedido ou não.
  it("a consulta pede o gênero", async () => {
    responder([entrada()]);
    await lerLista("fulano");
    expect(anilistFetch).toHaveBeenCalled();
    for (const [consulta] of anilistFetch.mock.calls) expect(consulta).toMatch(/\bgenres\b/);
  });

  it("obra sem gênero não vira lista quebrada", async () => {
    responder([entrada({ media: media({ genres: null }) })]);
    const [e] = await lerLista("fulano");
    expect(e.generos).toEqual([]);
  });

  it("pergunta pelos dois tipos, e junta as duas listas", async () => {
    responder([entrada()], [entrada({ media: media({ id: 1, type: "ANIME", episodes: 26 }) })]);
    const r = await lerLista("fulano");
    expect(r).toHaveLength(2);
    expect(anilistFetch.mock.calls.map((c) => c[1].t).sort()).toEqual(["ANIME", "MANGA"]);
  });

  it("o @ na frente do nome não atrapalha", async () => {
    responder([entrada()]);
    await lerLista("  @fulano ");
    expect(anilistFetch.mock.calls[0][1].u).toBe("fulano");
  });

  // A resposta é a lista INTEIRA com capa: 500 obras passam de 300KB, e
  // no celular isso não cabe nos 8 segundos que servem para buscar uma.
  it("pede mais tempo que uma busca comum", async () => {
    responder([entrada()]);
    await lerLista("fulano");
    expect(anilistFetch.mock.calls[0][2]).toBeGreaterThan(8000);
  });

  // A nota vem na escala que a PESSOA escolheu no AniList (0-100, 0-5,
  // carinhas). Sem pedir o formato, um 85 chegaria como nota 85 numa
  // coluna que aceita até 10.
  it("pede a nota já na escala das estrelas", async () => {
    responder([entrada()]);
    await lerLista("fulano");
    expect(anilistFetch.mock.calls[0][0]).toContain("POINT_10_DECIMAL");
  });
});

describe("o tipo de cada obra", () => {
  const tipoDe = async (m) => {
    responder([entrada({ media: media(m) })]);
    return (await lerLista("fulano"))[0];
  };

  it("anime é anime, e o total dele são episódios", async () => {
    const e = await tipoDe({ type: "ANIME", episodes: 26, chapters: null });
    expect(e.tipo).toBe("anime");
    expect(e.total).toBe(26);
  });

  it("mangá conta capítulo", async () => {
    const e = await tipoDe({});
    expect(e.tipo).toBe("manga");
    expect(e.total).toBe(374);
  });

  // ---------- subformato nenhum muda a prateleira ----------
  // Light novel chega do AniList como `type: MANGA`, e filme como
  // `type: ANIME`. O que separaria os dois é o `format`, e ele deixou de
  // ser pedido na consulta — por decisão, não por esquecimento:
  //
  // - light novel fica em `manga` porque `TIPOS.livro` passou a contar
  //   PÁGINA (ver helpers.js) e o que o AniList sabe é CAPÍTULO;
  // - filme fica em `anime` porque `TIPOS.filme` conta MINUTO e o que o
  //   AniList dá é "1 episódio assistido".
  //
  // Nos dois casos a unidade certa ganhou da prateleira certa.
  //
  // Este é o teste que morde: sem o campo na resposta, NENHUMA entrada
  // consegue distinguir os casos, então só a consulta pode ser conferida.
  // Ele quebra se alguém devolver o campo e a regra antiga junto.
  it("não pergunta o formato ao AniList", async () => {
    responder([entrada()]);
    await lerLista("fulano");
    // A linha do campo, e não a palavra: `score(format: POINT_10_DECIMAL)`
    // continua na consulta e não tem nada a ver com isto.
    expect(anilistFetch.mock.calls[0][0]).not.toMatch(/^\s*format\s*$/m);
  });
});

describe("o que a lista repete", () => {
  // Quem usa lista personalizada no AniList tem a MESMA entrada em duas
  // listas: a do status e a personalizada. Sem isto a prévia mostraria a
  // obra duas vezes.
  it("a mesma obra em duas listas aparece uma vez só", async () => {
    anilistFetch.mockImplementation(async (_q, vars) =>
      vars.t === "MANGA"
        ? {
            ok: true,
            json: async () => ({
              data: {
                MediaListCollection: {
                  lists: [{ entries: [entrada()] }, { entries: [entrada()] }],
                },
              },
            }),
          }
        : vazia()
    );
    expect(await lerLista("fulano")).toHaveLength(1);
  });

  it("entrada sem título nenhum é descartada, sem derrubar as outras", async () => {
    responder([entrada({ media: media({ id: 7, title: {} }) }), entrada()]);
    expect(await lerLista("fulano")).toHaveLength(1);
  });
});

describe("os erros dizem o que fazer", () => {
  const comErro = (mensagem) =>
    anilistFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ errors: [{ message: mensagem }] }),
    });

  it("usuário que não existe", async () => {
    comErro("User not found");
    await expect(lerLista("ninguem")).rejects.toThrow(/não existe no AniList/);
  });

  it("lista privada", async () => {
    comErro("Private User List");
    await expect(lerLista("fulano")).rejects.toThrow(/privada/);
  });

  // null = o porteiro dos 429 barrou antes de sair. Dizer "usuário não
  // existe" aqui faria a pessoa conferir o @ que está certo.
  it("pausa do AniList não vira 'usuário não existe'", async () => {
    anilistFetch.mockResolvedValue(null);
    await expect(lerLista("fulano")).rejects.toThrow(/pediu uma pausa/);
  });

  it("@ em branco nem chega a virar requisição", async () => {
    await expect(lerLista("   ")).rejects.toThrow(/Escreva o @/);
    expect(anilistFetch).not.toHaveBeenCalled();
  });

  it("lista vazia é dito como lista vazia", async () => {
    responder([]);
    await expect(lerLista("fulano")).rejects.toThrow(/Não há obras/);
  });

  // Quem só tem lista de anime recebe erro na de mangá. Derrubar tudo por
  // causa disso deixaria a pessoa sem nada, quando metade já basta.
  it("um tipo falhando não derruba o outro", async () => {
    anilistFetch.mockImplementation(async (_q, vars) => {
      if (vars.t === "MANGA") throw new Error("caiu");
      return resposta([entrada({ media: media({ type: "ANIME", episodes: 26 }) })]);
    });
    expect(await lerLista("fulano")).toHaveLength(1);
  });

  it("os dois falhando vira o erro que a pessoa vê", async () => {
    anilistFetch.mockRejectedValue(new Error("caiu"));
    await expect(lerLista("fulano")).rejects.toThrow("caiu");
  });
});
