import { SITE } from "@/nucleo/compartilhar";
import { AVISO_DO_TMDB, DOCUMENTOS, FONTES_DO_CATALOGO, urlDe, versaoDoApp } from "@/nucleo/sobre";

// ---------- o "Sobre" (Passo 12k, ADR 0047) ----------
describe("os documentos", () => {
  it("os três que o revisor da loja procura, no site", () => {
    expect(DOCUMENTOS.map((d) => [d.titulo, d.url])).toEqual([
      ["Termos de uso", "https://estanty.com.br/termos.html"],
      ["Política de privacidade", "https://estanty.com.br/privacidade.html"],
      ["Suporte", "https://estanty.com.br/suporte.html"],
    ]);
    expect(SITE).toBe("https://estanty.com.br");
  });

  it("cada endereço pela chave", () => {
    expect(urlDe("termos")).toBe("https://estanty.com.br/termos.html");
    expect(urlDe("privacidade")).toBe("https://estanty.com.br/privacidade.html");
    expect(urlDe("suporte")).toBe("https://estanty.com.br/suporte.html");
  });
});

describe("as fontes do catálogo", () => {
  it("as cinco de onde vêm capas, títulos e capítulos, e o aviso que o TMDB pede", () => {
    expect([...FONTES_DO_CATALOGO]).toEqual([
      "AniList",
      "MangaDex",
      "MangaUpdates",
      "TMDB",
      "Open Library",
    ]);
    expect(AVISO_DO_TMDB).toBe(
      "Este produto usa a API do TMDB, mas não é endossado nem certificado pelo TMDB."
    );
  });
});

describe("a versão", () => {
  it.each<[unknown, string]>([
    [{ version: "1.0.0" }, "1.0.0"],
    [{ version: " 1.2.3 " }, "1.2.3"],
    [{ version: "" }, "desconhecida"],
    [{ version: 3 }, "desconhecida"],
    [{}, "desconhecida"],
    [null, "desconhecida"],
    [undefined, "desconhecida"],
  ])("%j → %s", (config, esperado) => {
    expect(versaoDoApp(config as { version?: unknown })).toBe(esperado);
  });
});
