import { describe, it, expect } from "vitest";
import { lerBuscaOpenLibrary } from "./openlibrary";

// Uma resposta como a documentação da Open Library descreve. Ela NÃO foi
// observada contra a API de verdade — o ambiente onde isto foi escrito
// bloqueia `openlibrary.org` —, e é por isso que os testes abaixo são
// tão insistentes com campo faltando: a hipótese mais provável de erro
// não é a lógica, é um nome de campo diferente do que está aqui.
const doc = (extra = {}) => ({
  key: "/works/OL45804W",
  title: "Duna",
  author_name: ["Frank Herbert"],
  first_publish_year: 1965,
  cover_i: 8231990,
  number_of_pages_median: 604,
  subject: ["Science fiction", "Fiction", "Accessible book", "Protected DAISY"],
  ...extra,
});

const resposta = (docs) => ({ numFound: docs.length, docs });

describe("uma linha da busca vira uma sugestão", () => {
  it("os campos que o app usa", () => {
    const [s] = lerBuscaOpenLibrary(resposta([doc()]));
    expect(s.id).toBe("OL45804W");
    expect(s.titulo).toBe("Duna");
    expect(s.ano).toBe(1965);
    expect(s.capa).toBe("https://covers.openlibrary.org/b/id/8231990-M.jpg");
    expect(s.ids).toEqual({ openlibrary: "OL45804W" });
  });

  // ---------- a contagem é a PÁGINA ----------
  // Ela entrava zerada enquanto `livro` contava capítulo: converter
  // página em capítulo seria inventar número. Com a unidade do tipo
  // trocada para página (TIPOS.livro), o campo que a Open Library já
  // mandava virou exatamente o que o app quer.
  it("a contagem de páginas vira o total", () => {
    const [s] = lerBuscaOpenLibrary(resposta([doc({ number_of_pages_median: 604 })]));
    expect(s.total).toBe(604);
  });

  // Zero é o que a tela já entende como "sem contagem" — o mesmo caminho
  // de uma obra em lançamento. Livro sem paginação conhecida cai nele.
  it("sem paginação conhecida, o total é 0 e não NaN", () => {
    for (const v of [undefined, null, 0, -3, "muitas"]) {
      const [s] = lerBuscaOpenLibrary(resposta([doc({ number_of_pages_median: v })]));
      expect(s.total, `falhou com ${JSON.stringify(v)}`).toBe(0);
    }
  });

  // ---------- os assuntos não viram tag em bloco ----------
  // `subject` é lista aberta e enorme; despejá-la é o mesmo defeito que
  // deixou o `tags { … }` do AniList fora do importador. O filtro é a
  // lista FECHADA do lib/generos.js, que já devolve em português.
  it("só o assunto que o app reconhece como gênero vira gênero", () => {
    const [s] = lerBuscaOpenLibrary(resposta([doc()]));
    expect(s.generos).toEqual(["Ficção científica"]);
    expect(s.generos).not.toContain("Accessible book");
    expect(s.generos).not.toContain("Protected DAISY");
  });

  it("gêneros repetidos por sinônimo não entram duas vezes", () => {
    const [s] = lerBuscaOpenLibrary(
      resposta([doc({ subject: ["Sci-fi", "Science fiction", "Horror"] })])
    );
    expect(s.generos).toEqual(["Ficção científica", "Terror"]);
  });

  it("livro sem assunto nenhum não quebra", () => {
    expect(lerBuscaOpenLibrary(resposta([doc({ subject: undefined })]))[0].generos).toEqual([]);
  });
});

// ---------- o pior caso é o app continuar como está ----------
// O formato veio da documentação, não de uma resposta observada. Se um
// nome de campo estiver errado, o valor vira ausência — e uma lista
// vazia faz o `buscarSugestoes` cair no AniList, que é o comportamento
// de hoje. Nada quebra; a fonte apenas não ajuda.
describe("resposta estranha não derruba nada", () => {
  it("resposta vazia, nula ou sem `docs`", () => {
    expect(lerBuscaOpenLibrary(null)).toEqual([]);
    expect(lerBuscaOpenLibrary({})).toEqual([]);
    expect(lerBuscaOpenLibrary({ docs: null })).toEqual([]);
    expect(lerBuscaOpenLibrary(resposta([]))).toEqual([]);
  });

  it("linha sem título é descartada, sem levar as outras", () => {
    const r = lerBuscaOpenLibrary(resposta([doc({ title: "" }), null, doc({ title: "Duna" })]));
    expect(r.map((x) => x.titulo)).toEqual(["Duna"]);
  });

  // Sem id externo a função do banco recusa o registro: catalogar seria
  // uma requisição que já se sabe que vai falhar.
  it("linha sem chave utilizável é descartada", () => {
    expect(lerBuscaOpenLibrary(resposta([doc({ key: "/works/sem-id" })]))).toEqual([]);
    expect(lerBuscaOpenLibrary(resposta([doc({ key: undefined })]))).toEqual([]);
  });

  it("capa ausente ou estragada vira nulo, e não uma URL quebrada", () => {
    expect(lerBuscaOpenLibrary(resposta([doc({ cover_i: undefined })]))[0].capa).toBeNull();
    expect(lerBuscaOpenLibrary(resposta([doc({ cover_i: 0 })]))[0].capa).toBeNull();
    expect(lerBuscaOpenLibrary(resposta([doc({ cover_i: "abc" })]))[0].capa).toBeNull();
  });

  it("ano ausente ou estragado vira nulo, e não NaN na tela", () => {
    expect(
      lerBuscaOpenLibrary(resposta([doc({ first_publish_year: undefined })]))[0].ano
    ).toBeNull();
    expect(lerBuscaOpenLibrary(resposta([doc({ first_publish_year: "mil" })]))[0].ano).toBeNull();
  });

  it("respeita o limite pedido", () => {
    const muitos = Array.from({ length: 20 }, (_, i) =>
      doc({ key: `/works/OL${i}W`, title: `Livro ${i}` })
    );
    expect(lerBuscaOpenLibrary(resposta(muitos), 5)).toHaveLength(5);
  });
});
