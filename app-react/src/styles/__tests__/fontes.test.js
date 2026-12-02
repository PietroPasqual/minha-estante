import { describe, it, expect } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

const raiz = process.cwd();
const css = readFileSync(resolve(raiz, "src/styles/index.css"), "utf8");
const html = readFileSync(resolve(raiz, "index.html"), "utf8");
const headers = readFileSync(resolve(raiz, "public/_headers"), "utf8");
const pagina404 = readFileSync(resolve(raiz, "public/404.html"), "utf8");
const semComentarios = (texto) => texto.replace(/\/\*[\s\S]*?\*\//g, " ");

const faces = [...html.matchAll(/@font-face\s*{([^}]*)}/g)].map(([, corpo]) => ({
  familia: corpo.match(/font-family:\s*"([^"]+)"/)?.[1],
  pesos: (corpo.match(/font-weight:\s*([\d ]+);/)?.[1] || "").trim().split(/\s+/).map(Number),
  arquivo: corpo.match(/url\(([^)]+)\)/)?.[1],
  troca: /font-display:\s*swap/.test(corpo),
}));

describe("as fontes saem do próprio site", () => {
  it("nada aponta mais para o Google Fonts", () => {
    expect(html).not.toMatch(/fonts\.(googleapis|gstatic)\.com/);
    expect(semComentarios(css)).not.toMatch(/@import[^;]*fonts\.googleapis/);
    expect(headers).not.toMatch(/fonts\.(googleapis|gstatic)\.com/);
  });

  it("Anton e Archivo têm @font-face no index.html", () => {
    const familias = new Set(faces.map((f) => f.familia));
    expect(familias).toEqual(new Set(["Anton", "Archivo"]));
  });

  it("todo arquivo declarado existe em public/ e é woff2", () => {
    expect(faces.length).toBeGreaterThanOrEqual(2);
    for (const { arquivo } of faces) {
      expect(arquivo).toMatch(/^\/fonts\/[a-z0-9-]+\.woff2$/);
      expect(existsSync(resolve(raiz, `public${arquivo}`)), `${arquivo} não está em public/`).toBe(
        true
      );
    }
  });

  it("o texto não espera a fonte para aparecer", () => {
    for (const face of faces)
      expect(face.troca, `${face.arquivo} sem font-display: swap`).toBe(true);
  });

  it("o subconjunto latino das duas é pré-carregado", () => {
    const preloads = [...html.matchAll(/<link[^>]*rel="preload"[^>]*>/g)].map(([l]) => l);
    for (const nome of ["anton-latin-", "archivo-latin-"]) {
      const linha = preloads.find((l) => l.includes(`/fonts/${nome}v`));
      expect(linha, `sem preload de ${nome}`).toBeTruthy();
      expect(linha).toContain('as="font"');
      expect(linha).toContain('type="font/woff2"');
      expect(linha).toContain("crossorigin");
    }
  });

  it("a página 404 usa os mesmos arquivos", () => {
    for (const [, arquivo] of pagina404.matchAll(/url\((\/fonts\/[^)]+)\)/g))
      expect(faces.map((f) => f.arquivo)).toContain(arquivo);
    expect(pagina404).toMatch(/url\(\/fonts\/anton-latin-v\d+\.woff2\)/);
  });
});

describe("todo peso usado no CSS é um peso baixado", () => {
  it("nenhum font-weight fica sem fonte correspondente", () => {
    const faixas = faces.map(({ pesos: [de, ate = de] }) => [de, ate]);
    const usados = new Set(
      [...semComentarios(css).matchAll(/font-weight:\s*(\d+)/g)].map((m) => Number(m[1]))
    );
    expect(usados.size, "nenhum font-weight encontrado: a varredura quebrou").toBeGreaterThan(2);
    const semFonte = [...usados]
      .filter((p) => !faixas.some(([de, ate]) => p >= de && p <= ate))
      .sort();
    expect(semFonte, `pesos usados no CSS que ninguém baixa: ${semFonte.join(", ")}`).toEqual([]);
  });
});
