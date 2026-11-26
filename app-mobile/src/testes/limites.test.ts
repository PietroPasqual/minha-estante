import { NOTA_MAXIMA } from "@/componentes/Estrelas";
import {
  LIMITES,
  conferirCapitulo,
  conferirNome,
  conferirNota,
  conferirPasta,
  conferirTags,
  lerTags,
} from "@/nucleo/limites";
import { ORDEM_DOS_STATUS, NOMES_DE_TIPO } from "@/nucleo/tipos";
import { faixaDe, restricoesDoSql } from "./sql-do-repo";

const restricoes = restricoesDoSql();

// ---------- o número da tela é o número do banco ----------
// Um valor que fere um CHECK volta 23514, que a fila classifica como
// permanente: a operação morre na quarentena e a pessoa nunca vê por quê.
describe("os limites batem com os CHECK do SQL", () => {
  it("o parser acha as restrições que interessam — senão ele aprovaria tudo", () => {
    const faltando = [
      "obras_name_check",
      "obras_chapter_check",
      "obras_rating_check",
      "obras_tags_check",
      "obras_status_check",
      "obras_tipo_check",
      "obras_textos_check",
      "obras_temporada_check",
      "obras_volumes_forma_check",
      "obras_capitulos_externos_check",
      "leituras_delta_check",
    ].filter((nome) => !restricoes[nome]);
    expect(faltando).toEqual([]);
  });

  it("o nome vai de 1 a 300", () => {
    expect(faixaDe(restricoes.obras_name_check ?? "")).toEqual(LIMITES.nome);
  });

  it("o capítulo vai de 0 a 999999", () => {
    expect(faixaDe(restricoes.obras_chapter_check ?? "")).toEqual(LIMITES.capitulo);
  });

  // ---------- a escala da nota é 1–10 ----------
  // Cinco estrelas, cada metade valendo um ponto. Este teste existe porque
  // a primeira versão do componente gravava 0,5 a 5,0: quem desse 4
  // estrelas no app veria 2 na web, e 4 na web viraria 5 cheias no app.
  it("a nota vai de 0 a 10, e o componente usa a mesma escala", () => {
    expect(faixaDe(restricoes.obras_rating_check ?? "")).toEqual(LIMITES.nota);
    expect(NOTA_MAXIMA).toBe(LIMITES.nota.maximo);
  });

  it("as tags são no máximo 30, de 60 caracteres", () => {
    const texto = restricoes.obras_tags_check ?? "";
    expect(texto).toContain(`<= ${LIMITES.tags.quantidade}`);
    expect(texto).toContain(`<= ${LIMITES.tags.tamanho}`);
  });

  // O mesmo CHECK aparece com duas escritas no repositório: `status in
  // ('lendo', …)` no arquivo da migração e `status = ANY (ARRAY['lendo'::text,
  // …])` no retrato gerado do catálogo. São a mesma regra escrita pelo autor
  // e pelo Postgres, então o teste lê as duas formas em vez de escolher uma.
  const valoresDe = (texto: string): string[] =>
    [...texto.matchAll(/'([a-z_]+)'(?:::text)?/g)].map((m) => m[1] as string).sort();

  it("os status do app são os que o banco aceita", () => {
    expect(valoresDe(restricoes.obras_status_check ?? "")).toEqual([...ORDEM_DOS_STATUS].sort());
  });

  it("os seis tipos do app são os seis que o banco aceita", () => {
    expect(valoresDe(restricoes.obras_tipo_check ?? "")).toEqual([...NOMES_DE_TIPO].sort());
  });

  it("o nome da pasta cabe em 200", () => {
    expect(restricoes.obras_textos_check).toContain(
      `serie is null or char_length(serie) <= ${LIMITES.pasta.maximo})`
    );
  });

  // ---------- os campos do editor (Passo 9h, ADR 0034) ----------
  it("link e capa cabem em 2000, como o banco", () => {
    expect(restricoes.obras_textos_check).toContain(
      `link is null or char_length(link) <= ${LIMITES.link.maximo})`
    );
    expect(restricoes.obras_textos_check).toContain(
      `cover_url is null or char_length(cover_url) <= ${LIMITES.capa.maximo})`
    );
  });

  it("a temporada vai de 1 a 99, e o mapa cabe em 500 faixas", () => {
    expect(restricoes.obras_temporada_check).toContain(`temporada >= ${LIMITES.temporada.minimo}`);
    expect(restricoes.obras_temporada_check).toContain(`temporada <= ${LIMITES.temporada.maximo}`);
    expect(restricoes.obras_volumes_forma_check).toContain(
      `jsonb_array_length(volumes) <= ${LIMITES.volumes.maximo}`
    );
  });

  it("o capítulo inicial tem o mesmo teto do capítulo", () => {
    expect(restricoes.obras_capitulos_externos_check).toContain(
      `first_chapter <= ${LIMITES.capitulo.maximo}`
    );
  });

  it("a leitura tem de ser positiva — a razão de a devolução não subir", () => {
    expect(restricoes.leituras_delta_check).toContain("delta > 0");
  });
});

describe("o que a tela recusa antes de enfileirar", () => {
  it("nome vazio ou só espaço é recusado", () => {
    expect(conferirNome("")?.campo).toBe("nome");
    expect(conferirNome("   ")?.campo).toBe("nome");
  });

  it("nome de 300 passa, de 301 não", () => {
    expect(conferirNome("a".repeat(300))).toBe(null);
    expect(conferirNome("a".repeat(301))?.campo).toBe("nome");
  });

  it("o nome é medido já aparado — espaço em volta não gasta cota", () => {
    expect(conferirNome(`  ${"a".repeat(300)}  `)).toBe(null);
  });

  it.each([
    [0, true],
    [999_999, true],
    [-1, false],
    [1_000_000, false],
    [NaN, false],
    [Infinity, false],
  ])("capítulo %s é aceito: %s", (valor, aceito) => {
    expect(conferirCapitulo(valor as number) === null).toBe(aceito);
  });

  it("o capítulo final recusa pelo próprio nome de campo", () => {
    expect(conferirCapitulo(-1, "capituloFinal")?.campo).toBe("capituloFinal");
  });

  it.each([
    [null, true],
    [0, true],
    [10, true],
    [8, true],
    [11, false],
    [-1, false],
  ])("nota %s é aceita: %s", (valor, aceito) => {
    expect(conferirNota(valor as number | null) === null).toBe(aceito);
  });

  it("30 tags passam, 31 não", () => {
    const trinta = Array.from({ length: 30 }, (_, i) => `t${i}`);
    expect(conferirTags(trinta)).toBe(null);
    expect(conferirTags([...trinta, "t30"])?.campo).toBe("tags");
  });

  it("tag de 61 caracteres é recusada", () => {
    expect(conferirTags(["a".repeat(60)])).toBe(null);
    expect(conferirTags(["a".repeat(61)])?.campo).toBe("tags");
  });

  it("pasta de 200 passa, de 201 não; vazia é 'sem pasta', e o espaço em volta não conta", () => {
    expect(conferirPasta("")).toBe(null);
    expect(conferirPasta("a".repeat(200))).toBe(null);
    expect(conferirPasta(`  ${"a".repeat(200)}  `)).toBe(null);
    expect(conferirPasta("a".repeat(201))?.campo).toBe("pasta");
  });

  it("toda recusa traz um motivo escrito, e não só um campo", () => {
    const recusas = [
      conferirNome(""),
      conferirCapitulo(-1),
      conferirNota(99),
      conferirTags(["a".repeat(61)]),
      conferirPasta("a".repeat(201)),
    ];
    expect(recusas.map((r) => (r?.motivo ?? "").length > 10)).toEqual([
      true,
      true,
      true,
      true,
      true,
    ]);
  });
});

describe("as tags digitadas", () => {
  it("separa por vírgula e apara", () => {
    expect(lerTags(" shounen , ação ")).toEqual(["shounen", "ação"]);
  });

  it("vírgula sobrando não vira tag vazia", () => {
    expect(lerTags("a,,b,")).toEqual(["a", "b"]);
  });

  it("repetida não entra duas vezes, nem com caixa diferente", () => {
    expect(lerTags("Ação, ação, AÇÃO")).toEqual(["Ação"]);
  });

  it("texto vazio dá lista vazia, e não [''] ", () => {
    expect(lerTags("")).toEqual([]);
    expect(lerTags("   ")).toEqual([]);
  });
});
