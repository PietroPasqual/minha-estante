import { doAniList } from "@/nucleo/catalogo/anilist";
import { idDeLink, idExterno } from "@/nucleo/catalogo/ids";
import { doMangaDex, lerBuscaMangaDex, melhorTitulo } from "@/nucleo/catalogo/mangadex";
import { capaQueCarrega, chavesDe, mesclarSugestoes } from "@/nucleo/catalogo/mesclar";
import vetores from "@/nucleo/vetores/fontes.json";

// ---------- TUDO VIRA STRING ----------
// Num `ids_externos jsonb`, o Postgres trata 30002 e "30002" como valores
// DIFERENTES: passariam pelo índice único como duas obras, e o catálogo
// canônico nasceria duplicado.
describe("os ids externos", () => {
  it.each(vetores.idExterno.map((c) => [JSON.stringify(c.entrada), c] as const))(
    "idExterno(%s)",
    (_r, caso) => {
      const entrada = caso.entrada === "NaN" ? NaN : caso.entrada;
      expect(idExterno(entrada)).toBe(caso.saida);
    }
  );

  it("o resultado é sempre texto ou nulo, nunca número", () => {
    const tipos = vetores.idExterno.map((c) => (c.saida === null ? "null" : typeof c.saida));
    expect([...new Set(tipos)].sort()).toEqual(["null", "string"]);
  });

  it("zero não é id de verdade em lugar nenhum", () => {
    expect(idExterno(0)).toBe(null);
    expect(idExterno("0")).toBe(null);
  });

  it.each(vetores.idDeLink.map((c) => [c.entrada, c] as const))("idDeLink(%s)", (_r, caso) => {
    expect(idDeLink(caso.entrada)).toBe(caso.saida);
  });
});

describe("a leitura do AniList", () => {
  it.each(vetores.doAniList.map((c) => [c.nome, c] as const))("%s", (_r, caso) => {
    expect(doAniList(caso.entrada)).toEqual(caso.saida);
  });

  it("o título escolhido não aparece de novo entre os alternativos", () => {
    const completo = vetores.doAniList.find((c) => c.nome === "completo")?.saida;
    expect(completo?.altTitles).not.toContain(completo?.titulo);
  });

  it("o spoiler não sobrevive à sinopse", () => {
    const completo = vetores.doAniList.find((c) => c.nome === "completo")?.saida;
    expect(completo?.sinopse).not.toContain("protagonista morre");
  });
});

// ---------- a capa do MangaDex não serve fora do MangaDex ----------
// O host devolve um cartão escrito "You can read the at MANGADEX" quando a
// imagem é pedida de outro domínio: a requisição dá certo, a imagem carrega,
// e o que aparece é um aviso no lugar de toda capa.
describe("a capa que carrega", () => {
  it.each(vetores.capaQueCarrega.map((c) => [JSON.stringify(c.entrada), c] as const))(
    "capaQueCarrega(%s)",
    (_r, caso) => {
      expect(capaQueCarrega(caso.entrada)).toBe(caso.saida);
    }
  );

  it("a regra é pela origem, e não por tentar carregar e ver no que dá", () => {
    expect(capaQueCarrega("https://UPLOADS.MANGADEX.ORG/x.jpg")).toBe(null);
  });
});

describe("as chaves da mescla", () => {
  it.each(vetores.chavesDe.map((c) => [c.nome, c] as const))("%s", (_r, caso) => {
    expect(chavesDe(caso.entrada as never, caso.porTitulo)).toEqual(caso.saida);
  });

  // `normalizar` joga fora tudo que não é a-z0-9, e chave vazia casaria
  // TODAS as obras assim entre si.
  it("título só em coreano não vira chave", () => {
    expect(chavesDe({ titulo: "나 혼자만", ids: {} } as never, false)).toEqual([]);
  });
});

describe("a mescla das sugestões", () => {
  it.each(vetores.mesclarSugestoes.map((c) => [c.nome, c] as const))("%s", (_r, caso) => {
    expect(mesclarSugestoes(caso.listas as never, caso.limite, caso.porTitulo)).toEqual(caso.saida);
  });

  it("o total é o MAIOR entre as duas — o mais atualizado", () => {
    const juntas = vetores.mesclarSugestoes[0]?.saida;
    expect(juntas?.[0]?.total).toBe(201);
  });

  it("os ids se somam: é o que faz a obra ser reconhecida na próxima busca", () => {
    expect(vetores.mesclarSugestoes[0]?.saida?.[0]?.ids).toMatchObject({
      mangadex: "md-1",
      anilist: "105398",
      mal: "121496",
    });
  });

  it("sem porTitulo, dois catálogos sem id em comum ficam separados", () => {
    const separados = vetores.mesclarSugestoes.find((c) => c.nome.includes("ficam separados"));
    expect(separados?.saida).toHaveLength(2);
  });
});

// ---------- ganha o título que se parece com O QUE FOI DIGITADO ----------
// Consulta real de "Lookism": o principal é "Oemo Jisangjuui" em coreano
// romanizado, e o inglês está no altTitles. Mostrar o principal dá a obra
// certa com um nome que a pessoa não reconhece.
describe("qual título do MangaDex mostrar", () => {
  const lookism = {
    title: { "ko-ro": "Oemo Jisangjuui" },
    altTitles: [{ en: "Lookism" }, { ko: "외모지상주의" }],
  };

  it("quem digitou 'Lookism' vê Lookism", () => {
    expect(melhorTitulo(lookism, "Lookism")).toBe("Lookism");
  });

  it("quem digitou metade também", () => {
    expect(melhorTitulo(lookism, "look")).toBe("Lookism");
  });

  it("sem termo, o inglês ganha do principal", () => {
    expect(melhorTitulo(lookism, "")).toBe("Lookism");
  });

  // `"berserk".startsWith("")` é verdadeiro: sem cair para o texto cru, todo
  // título em coreano pontuava como se fosse o que foi digitado.
  it("título em coreano não pontua contra um termo em latim", () => {
    const so = { title: { ko: "외모지상주의" }, altTitles: [{ en: "Lookism" }] };
    expect(melhorTitulo(so, "berserk")).toBe("Lookism");
  });

  it("quem digita no idioma original acha", () => {
    const so = { title: { ko: "외모지상주의" }, altTitles: [{ en: "Lookism" }] };
    expect(melhorTitulo(so, "외모지상주의")).toBe("외모지상주의");
  });

  it("sem título nenhum devolve vazio, e não estoura", () => {
    expect(melhorTitulo({}, "x")).toBe("");
  });
});

describe("a leitura do MangaDex", () => {
  const bruto = {
    id: "md-1",
    attributes: {
      title: { "ko-ro": "Na Honjaman" },
      altTitles: [{ en: "Solo Leveling" }],
      status: "hiatus",
      lastChapter: "179.5",
      contentRating: "suggestive",
      year: 2016,
      description: { "pt-br": "Em português.", en: "In English." },
      tags: [
        { attributes: { group: "genre", name: { en: "Action" } } },
        { attributes: { group: "theme", name: { en: "Ghosts" } } },
      ],
      links: { al: "105398", mu: "https://www.mangaupdates.com/series.html?id=abc" },
    },
    relationships: [{ type: "cover_art", attributes: { fileName: "capa.jpg" } }],
  };

  it("só o grupo `genre` vira gênero", () => {
    expect(doMangaDex(bruto, "solo").generos).toEqual(["Action"]);
  });

  it("a sinopse em português ganha da inglesa", () => {
    expect(doMangaDex(bruto, "solo").sinopse).toBe("Em português.");
  });

  it("o link do MangaUpdates vira id, e não URL", () => {
    expect(doMangaDex(bruto, "solo").ids).toMatchObject({ mangaupdates: "abc", anilist: "105398" });
  });

  it("suggestive não é adulto; erotica e pornographic são", () => {
    expect(doMangaDex(bruto, "").adulto).toBe(false);
    for (const rating of ["erotica", "pornographic"]) {
      const outra = { ...bruto, attributes: { ...bruto.attributes, contentRating: rating } };
      expect(doMangaDex(outra, "").adulto).toBe(true);
    }
  });

  it("capítulo com casa decimal vira número, e não texto", () => {
    expect(lerBuscaMangaDex({ data: [bruto] }, "solo")[0]?.total).toBe(179.5);
  });

  it("a capa nasce já filtrada pela origem", () => {
    expect(lerBuscaMangaDex({ data: [bruto] }, "solo")[0]?.capa).toBe(null);
  });

  it("hiatus vira pausada, que é um dos três que a coluna aceita", () => {
    expect(lerBuscaMangaDex({ data: [bruto] }, "solo")[0]?.pub).toBe("pausada");
  });

  it("resposta sem data não estoura", () => {
    expect(lerBuscaMangaDex({}, "x")).toEqual([]);
    expect(lerBuscaMangaDex(null, "x")).toEqual([]);
  });
});
