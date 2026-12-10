import { TAMANHO_MAXIMO, TIPOS_DE_CAPA, caminhoDoEnvio, problemaNaImagem } from "@/nucleo/imagem";

describe("imagem", () => {
  it("aceita JPG, PNG e WebP até 5 MB; recusa SVG e GIF no perfil", () => {
    expect(problemaNaImagem("image/jpeg", 100)).toBeNull();
    expect(problemaNaImagem("IMAGE/PNG", null)).toBeNull();
    expect(problemaNaImagem("image/svg+xml", 100)).toContain("JPG, PNG ou WebP");
    expect(problemaNaImagem("image/gif", 100)).toContain("JPG, PNG ou WebP");
    expect(problemaNaImagem("image/jpeg", TAMANHO_MAXIMO + 1)).toContain("5 MB");
    expect(problemaNaImagem("image/jpeg", TAMANHO_MAXIMO)).toBeNull();
  });
  it("a capa aceita GIF também", () => {
    expect(problemaNaImagem("image/gif", 1, TIPOS_DE_CAPA)).toBeNull();
    expect(problemaNaImagem("image/svg+xml", 1, TIPOS_DE_CAPA)).toContain("GIF");
  });
  it("o caminho fica na pasta do dono, com a extensão do tipo", () => {
    expect(caminhoDoEnvio("u1", "image/png", 5, "abc")).toBe("u1/5-abc.png");
    expect(caminhoDoEnvio("u1", "image/jpeg", 5, "abc")).toBe("u1/5-abc.jpg");
    expect(caminhoDoEnvio("u1", "image/webp", 5, "abc")).toBe("u1/5-abc.webp");
  });
});
