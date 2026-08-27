import { describe, expect, it } from "vitest";
import { caminhoPermitido } from "./mangadex";

// ---------- repassar não pode virar "buscar qualquer coisa" ----------
// A função recebe um `path` de quem chama. Sem conferência ela é um
// proxy aberto: qualquer pessoa logada manda o servidor buscar o que
// quiser, com o IP e o nome do projeto.

const BUSCA =
  "/manga?limit=5&order[relevance]=desc" +
  "&contentRating[]=safe&contentRating[]=suggestive&contentRating[]=erotica" +
  "&includes[]=cover_art&title=Frieren";
const ID = "a1b2c3d4-1111-2222-3333-444455556666";

describe("as consultas que o app faz de verdade", () => {
  it("a busca por título passa", () => {
    expect(caminhoPermitido(BUSCA)).toContain("/manga?");
    expect(caminhoPermitido(BUSCA)).toContain("title=Frieren");
  });

  it("o aggregate de uma obra passa", () => {
    expect(caminhoPermitido(`/manga/${ID}/aggregate`)).toBe(`/manga/${ID}/aggregate`);
  });

  it("o feed do último capítulo passa", () => {
    const p =
      `/manga/${ID}/feed?limit=1&order[chapter]=desc` +
      "&translatedLanguage[]=pt-br&translatedLanguage[]=en" +
      "&contentRating[]=safe";
    expect(caminhoPermitido(p)).toContain(`/manga/${ID}/feed?`);
  });
});

describe("o que não pode sair da api.mangadex.org", () => {
  it.each([
    ["//evil.example/roubar", "barra dupla troca o host"],
    ["/../../etc/passwd", "subir de diretório"],
    ["/manga/../../admin", "subir no meio do caminho"],
    ["https://evil.example/x", "endereço absoluto"],
    ["/auth/login", "outra rota da própria API"],
    ["/manga/x/y/z", "rota que não existe"],
    ["", "vazio"],
    ["manga", "sem a barra"],
  ])("recusa %s (%s)", (path) => {
    expect(caminhoPermitido(path)).toBeNull();
  });

  it.each([null, undefined, 42, {}, []])("recusa %p, que nem é texto", (v) => {
    expect(caminhoPermitido(v)).toBeNull();
  });

  it("recusa caminho absurdamente longo", () => {
    expect(caminhoPermitido("/manga?title=" + "a".repeat(2000))).toBeNull();
  });
});

describe("o id da obra é UUID", () => {
  it("um id de verdade passa", () => {
    expect(caminhoPermitido(`/manga/${ID}/feed`)).toBeTruthy();
  });

  it.each(["qualquer-coisa", "1", "..", "%2e%2e"])("recusa o id %p", (id) => {
    expect(caminhoPermitido(`/manga/${id}/feed`)).toBeNull();
  });
});

describe("os parâmetros", () => {
  it("um parâmetro que o app não usa derruba a consulta inteira", () => {
    expect(caminhoPermitido("/manga?limit=5&group=x")).toBeNull();
  });

  // Um `limit` grande transforma cada consulta numa página inteira do
  // catálogo, e a função paga por isso.
  it.each(["0", "-1", "999", "abc", "5.5"])("recusa limit=%s", (v) => {
    expect(caminhoPermitido(`/manga?limit=${v}`)).toBeNull();
  });

  it("aceita os limites que o app usa", () => {
    for (const v of ["1", "5", "20"]) expect(caminhoPermitido(`/manga?limit=${v}`)).toBeTruthy();
  });

  it("título longo é cortado, não recusado", () => {
    const r = caminhoPermitido("/manga?title=" + "a".repeat(300));
    expect(r).toBeTruthy();
    expect(new URLSearchParams(r!.split("?")[1]).get("title")).toHaveLength(120);
  });

  // O que vai para a `fetch` é reconstruído do que passou, e não o texto
  // que chegou: assim não sobra nada entre a conferência e o uso.
  it("a saída é reconstruída, não repetida", () => {
    const r = caminhoPermitido("/manga?limit=05");
    expect(r).toBe("/manga?limit=5");
  });
});
