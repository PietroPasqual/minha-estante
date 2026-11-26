import {
  chaveDeStatus,
  chavesDaEntrada,
  entradaDoAniList,
  entradasDoAniList,
  obraDeEntrada,
  prepararImportacao,
  resumoDaImportacao,
  statusDe,
  type Entrada,
  type ObraImportada,
} from "@/nucleo/importar";
import vetores from "@/nucleo/vetores/importar.json";

// ---------- a importação contra a web (ADR 0035) ----------
// O vetor fala os nomes de coluna da web; o app, os da estante.
const daWeb = (o: Record<string, unknown> | null): ObraImportada | null => {
  if (!o) return null;
  const obra: ObraImportada = {
    name: o.name as string,
    tipo: o.tipo as ObraImportada["tipo"],
    chapter: o.chapter as number,
    status: o.status as ObraImportada["status"],
    lastChapter: o.last_chapter as number | null,
    tags: o.tags as string[],
  };
  if (o.rating !== undefined) obra.rating = o.rating as number;
  if (o.cover_url !== undefined) obra.coverUrl = o.cover_url as string;
  if (o.pub_status !== undefined) obra.pubStatus = o.pub_status as ObraImportada["pubStatus"];
  if (o.notes !== undefined) obra.nota = o.notes as string;
  return obra;
};

describe("o status de qualquer fonte", () => {
  it.each(vetores.brutos.map((c) => [String(c.bruto), c] as const))("%s", (_b, caso) => {
    expect(chaveDeStatus(caso.bruto)).toBe(caso.chave);
    expect(statusDe(caso.bruto)).toBe(caso.status);
  });
});

describe("uma entrada vira uma obra, como na web", () => {
  it.each(vetores.entradas.map((c) => [c.nome, c] as const))("%s", (_n, caso) => {
    const entrada = caso.entrada as Entrada | null;
    expect(obraDeEntrada(entrada)).toEqual(daWeb(caso.obra as Record<string, unknown> | null));
    if (entrada) expect(chavesDaEntrada(entrada)).toEqual(caso.chaves);
  });
});

describe("a prévia", () => {
  const p = vetores.previas;
  const previa = prepararImportacao(p.lista as (Entrada | null)[], p.estante);

  it("o nome alternativo acha a obra já salva; inválidas são contadas", () => {
    expect(previa.duplicadas.find((d) => d.entrada.titulo === "Demon Slayer")?.existente).toEqual({
      id: "a",
      name: "Kimetsu no Yaiba",
    });
    expect(previa.duplicadas.find((d) => d.entrada.titulo === "re zero")?.existente).toEqual({
      id: "b",
      name: "Re:Zero",
    });
    expect(previa.invalidas.length).toBe(p.invalidas);
  });

  // ---------- a única diferença: o nome vale junto do tipo ----------
  it("o anime de mesmo nome do mangá é OUTRA obra (a web o junta)", () => {
    const naWeb = p.duplicadas.find((d) => d.titulo === "Sousou no Frieren");
    expect(naWeb).toEqual({ titulo: "Sousou no Frieren", existente: null });
    expect(previa.novas.map((n) => n.entrada.titulo)).toEqual([
      ...p.novas.map((n) => n.titulo).slice(0, 1),
      "Sousou no Frieren",
      ...p.novas.map((n) => n.titulo).slice(1),
    ]);
  });

  it("fora do tipo, o resto é igual à web: novas, duplicadas e na mesma ordem", () => {
    const semFrieren = (lista: { titulo: string }[]) =>
      lista.map((x) => x.titulo).filter((t) => t !== "Sousou no Frieren");
    expect(semFrieren(previa.novas.map((n) => ({ titulo: n.entrada.titulo })))).toEqual(
      semFrieren(p.novas)
    );
    expect(semFrieren(previa.duplicadas.map((d) => ({ titulo: d.entrada.titulo })))).toEqual(
      semFrieren(p.duplicadas)
    );
    for (const nova of p.novas) {
      expect(previa.novas.find((n) => n.entrada.titulo === nova.titulo)?.obra).toEqual(
        daWeb(nova.obra as Record<string, unknown>)
      );
    }
  });

  it("na estante, o mesmo nome em OUTRO tipo não é repetição", () => {
    const entrada = {
      ...(p.lista[0] as Entrada),
      titulo: "Vinland Saga",
      titulos: [],
      tipo: "anime",
    };
    const r = prepararImportacao([entrada], [{ name: "Vinland Saga", tipo: "manga" }]);
    expect(r.novas).toHaveLength(1);
    const r2 = prepararImportacao([entrada], [{ name: "vinland saga!", tipo: "anime" }]);
    expect(r2.duplicadas).toHaveLength(1);
  });

  it("a estante com a mesma obra duas vezes: vale a primeira, como na web", () => {
    const r = prepararImportacao(
      [{ ...(p.lista[0] as Entrada), titulo: "Berserk", titulos: [] }],
      [
        { id: "x", name: "Berserk" },
        { id: "y", name: "berserk!" },
      ]
    );
    expect(r.duplicadas.map((d) => d.existente?.id)).toEqual(p.repetidaNaEstante);
  });

  it("vazia e nula", () => {
    expect(prepararImportacao([], [])).toEqual({ novas: [], duplicadas: [], invalidas: [] });
    expect(prepararImportacao(null, null)).toEqual(p.nula);
    expect(p.vazia).toEqual({ novas: [], duplicadas: [], invalidas: [] });
  });
});

describe("o resumo do fim", () => {
  it.each(vetores.resumos.map((c, i) => [i, c] as const))("%i", (_i, caso) => {
    expect(resumoDaImportacao(caso.contas ?? undefined)).toBe(caso.frase);
  });
});

// ---------- o leitor do AniList (o `entradaDe` da web) ----------
describe("o AniList vira o contrato do meio", () => {
  const bruta = {
    status: "CURRENT",
    progress: 120,
    score: 9.5,
    notes: "li no ônibus",
    media: {
      id: 30002,
      type: "MANGA",
      chapters: null,
      episodes: null,
      status: "HIATUS",
      title: { english: "Berserk", romaji: "Berserk", native: "ベルセルク" },
      coverImage: { large: "https://s4.anilist.co/b.jpg" },
      genres: ["Action", null, "Drama"],
    },
  };

  it("mangá: o total é o de capítulos, e a situação vem traduzida", () => {
    expect(entradaDoAniList(bruta)).toEqual({
      fonte: "anilist",
      idExterno: "30002",
      titulo: "Berserk",
      titulos: ["Berserk", "Berserk", "ベルセルク"],
      tipo: "manga",
      statusExterno: "CURRENT",
      progresso: 120,
      total: null,
      nota: 9.5,
      pub: "pausada",
      capa: "https://s4.anilist.co/b.jpg",
      notas: "li no ônibus",
      generos: ["Action", "Drama"],
    });
  });

  it("anime: o total é o de episódios; sem inglês, o romaji; sem nada, nada", () => {
    const anime = entradaDoAniList({
      status: "COMPLETED",
      media: { id: 1, type: "ANIME", episodes: 24, title: { romaji: "Mob" } },
    });
    expect(anime).toMatchObject({ titulo: "Mob", tipo: "anime", total: 24, pub: null, capa: null });
    expect(anime?.notas).toBe("");
    expect(anime?.generos).toEqual([]);
    expect(entradaDoAniList({ media: { title: {} } })).toBeNull();
    expect(entradaDoAniList(null)).toBeNull();
  });

  it("as duas coleções juntas, sem repetir o id", () => {
    const outra = { ...bruta, media: { ...bruta.media, id: 2, title: { english: "Monster" } } };
    const semId = { ...bruta, media: { ...bruta.media, id: undefined, title: { english: "X" } } };
    expect(
      entradasDoAniList([
        [bruta, outra],
        [bruta, semId, semId, { media: {} }],
      ]).map((e) => e.titulo)
    ).toEqual(["Berserk", "Monster", "X"]);
  });
});
