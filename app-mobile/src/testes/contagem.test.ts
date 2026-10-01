import {
  contagemDoAniList,
  contagemDoMangaDex,
  escolherContagem,
  estadoDoStatus,
  lerSerieMangaUpdates,
  linhaDoCatalogoConfere,
  resultadoDeMidia,
  termoDeBusca,
  totalDoFeed,
  totalDoStatus,
  tituloConfiavel,
  type Contagem,
} from "@/nucleo/catalogo/contagem";
import vetores from "@/nucleo/vetores/novidades.json";

// ---------- a contagem contra a web (ADR 0032) ----------
describe("o título que voltou é a obra que se procurou?", () => {
  it.each(vetores.pares.map((c) => [`${c.buscado} × ${c.encontrado}`, c] as const))(
    "%s",
    (_n, c) => {
      expect(tituloConfiavel(c.buscado, c.encontrado)).toBe(c.confia);
    }
  );
  it.each(vetores.linhas.map((c, i) => [i, c] as const))("linha do catálogo %i", (_i, c) => {
    expect(linhaDoCatalogoConfere(c.buscado, c.linha as Record<string, unknown> | null)).toBe(
      c.confere
    );
  });
  it.each(vetores.termos.map((c) => [JSON.stringify(c.nome), c] as const))("termo %s", (_n, c) => {
    expect(termoDeBusca(c.nome)).toBe(c.termo);
  });
  it.each(vetores.midias.map((c, i) => [i, c] as const))("linha de midias %i", (_i, c) => {
    expect(resultadoDeMidia(c.linha as Record<string, unknown> | null)).toEqual(c.resultado);
  });
});

describe("o MangaUpdates", () => {
  it.each(vetores.series.map((c, i) => [i, c] as const))("série %i", (_i, c) => {
    expect(lerSerieMangaUpdates(c.detalhe as Record<string, unknown> | null)).toEqual(c.serie);
  });
  it.each(vetores.status.map((c) => [JSON.stringify(c.texto), c] as const))(
    "status %s",
    (_n, c) => {
      expect(totalDoStatus(c.texto)).toBe(c.total);
      expect(estadoDoStatus(c.texto, c.completo)).toBe(c.estado);
    }
  );
});

// ---------- os leitores que na web moram dentro do serviço ----------
describe("o MangaDex", () => {
  const resposta = (atributos: Record<string, unknown>) => ({
    data: [{ id: "md-1", attributes: atributos }],
  });

  it("a primeira da busca: título em inglês, lastChapter e a situação", () => {
    expect(
      contagemDoMangaDex(
        resposta({
          title: { en: "Berserk", ja: "ベルセルク" },
          lastChapter: "374",
          status: "hiatus",
        }),
        "berserk"
      )
    ).toEqual({ id: "md-1", titulo: "Berserk", total: 374, aprox: false, pub: "pausada" });
  });

  it("sem inglês, o primeiro título; sem título, o nome procurado; sem número, zero", () => {
    expect(contagemDoMangaDex(resposta({ title: { ja: "ベルセルク" } }), "x")?.titulo).toBe(
      "ベルセルク"
    );
    expect(contagemDoMangaDex(resposta({ title: {} }), "Procurado")).toMatchObject({
      titulo: "Procurado",
      total: 0,
      pub: "lancamento",
    });
    expect(
      contagemDoMangaDex(resposta({ title: { en: "X" }, lastChapter: "abc" }), "x")?.total
    ).toBe(0);
    expect(
      contagemDoMangaDex(resposta({ title: { en: "X" }, status: "completed" }), "x")?.pub
    ).toBe("finalizada");
  });

  it("busca vazia não é obra", () => {
    expect(contagemDoMangaDex({ data: [] }, "x")).toBeNull();
    expect(contagemDoMangaDex(null, "x")).toBeNull();
  });

  it("o feed dá o capítulo mais alto", () => {
    expect(totalDoFeed({ data: [{ attributes: { chapter: "112.5" } }] })).toBe(112.5);
    expect(totalDoFeed({ data: [] })).toBe(0);
    expect(totalDoFeed({ data: [{ attributes: { chapter: "extra" } }] })).toBe(0);
  });
});

describe("o AniList", () => {
  it("o campo do tipo, o título em inglês ou romaji, e a situação", () => {
    expect(
      contagemDoAniList(
        { title: { english: null, romaji: "Sousou no Frieren" }, episodes: 28, status: "FINISHED" },
        "episodes",
        "frieren"
      )
    ).toEqual({ titulo: "Sousou no Frieren", total: 28, aprox: false, pub: "finalizada" });
  });

  it("com os dois títulos, o inglês primeiro", () => {
    expect(
      contagemDoAniList(
        { title: { english: "Attack on Titan", romaji: "Shingeki no Kyojin" }, chapters: 139 },
        "chapters",
        "x"
      )?.titulo
    ).toBe("Attack on Titan");
  });

  it("sem número, zero; sem título, o procurado; situação estranha é lançamento", () => {
    expect(contagemDoAniList({ title: {}, status: "X" }, "chapters", "Nome")).toEqual({
      titulo: "Nome",
      total: 0,
      aprox: false,
      pub: "lancamento",
    });
    expect(contagemDoAniList(null, "chapters", "x")).toBeNull();
  });
});

describe("quem ganha quando as três respondem", () => {
  const c = (titulo: string, total: number, extra: Partial<Contagem> = {}): Contagem => ({
    titulo,
    total,
    aprox: false,
    pub: "lancamento",
    ...extra,
  });

  it("o MangaUpdates ganha quando acha a obra certa", () => {
    const mu = c("Berserk", 374);
    expect(escolherContagem("Berserk", c("Berserk", 380), c("Berserk", 0), mu)).toBe(mu);
  });

  it("o MangaUpdates da obra errada não vale", () => {
    const md = c("Berserk", 374);
    expect(escolherContagem("Berserk", md, null, c("Berserk of Gluttony", 50))).toBe(md);
  });

  it("só uma confere: é ela; nenhuma: nada", () => {
    const al = c("Berserk", 0);
    expect(escolherContagem("Berserk", c("Kingdom", 700), al, null)).toBe(al);
    expect(escolherContagem("Berserk", null, null, null)).toBeNull();
    expect(escolherContagem("Berserk", c("Outra", 1), c("Mais outra", 2), null)).toBeNull();
  });

  it("as duas conferem e discordam: incerto, sem total", () => {
    expect(escolherContagem("Berserk", c("Berserk", 374), c("Berserk", 364), null)).toMatchObject({
      total: 0,
      incerto: true,
      opcoes: [374, 364],
    });
  });

  it("concordam, ou uma sem número: a de maior total; empate fica com o MangaDex", () => {
    const md = c("Berserk", 374);
    const al = c("Berserk", 0);
    expect(escolherContagem("Berserk", md, al, null)).toBe(md);
    expect(escolherContagem("Berserk", c("Berserk", 0), c("Berserk", 10), null)?.total).toBe(10);
    const igual = c("Berserk", 374);
    expect(escolherContagem("Berserk", md, igual, null)).toBe(md);
  });
});
