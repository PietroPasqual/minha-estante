// @vitest-environment node
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { conferir, emKb, lerTeto, medirPasta, relatorio } from "./orcamento.js";

// ---------- o que este teste guarda ----------
// A trava só tem valor se ela SOMAR e se ela RECUSAR. As duas coisas
// falham em silêncio: uma soma que esquece um arquivo dá um número menor
// e o CI fica verde; uma comparação com o sinal trocado deixa passar
// exatamente o que ela existe para barrar.

let pasta;

beforeAll(() => {
  pasta = mkdtempSync(join(tmpdir(), "orcamento-"));
  // Conteúdo repetitivo de propósito: comprime muito, e a soma dos três
  // fica bem longe da soma dos tamanhos crus — que é o ponto de medir
  // depois do gzip, e não antes.
  writeFileSync(join(pasta, "a.js"), "console.log('ola');".repeat(400));
  writeFileSync(join(pasta, "b.js"), "console.log('ola');".repeat(100));
  writeFileSync(join(pasta, "c.css"), ".x{color:red}".repeat(50));
});

afterAll(() => rmSync(pasta, { recursive: true, force: true }));

describe("medir a pasta", () => {
  it("mede todos os arquivos, e não só o maior", () => {
    const { arquivos } = medirPasta(pasta);
    expect(arquivos.map((a) => a.nome).sort()).toEqual(["a.js", "b.js", "c.css"]);
  });

  it("o total é a soma dos pedaços", () => {
    const { arquivos, total } = medirPasta(pasta);
    expect(total).toBe(arquivos.reduce((s, a) => s + a.gzip, 0));
  });

  // A régua é o tamanho COMPRIMIDO: é o que viaja pela rede, e um
  // arquivo repetitivo de 8 kB não custa 8 kB para ninguém.
  it("mede comprimido, e não o arquivo cru", () => {
    const { arquivos } = medirPasta(pasta);
    const a = arquivos.find((x) => x.nome === "a.js");
    expect(a.gzip).toBeLessThan("console.log('ola');".repeat(400).length / 10);
  });

  // O relatório mostra os maiores primeiro porque quem abre o log
  // vermelho quer saber DE ONDE veio o peso.
  it("entrega os arquivos do maior para o menor", () => {
    const { arquivos } = medirPasta(pasta);
    expect(arquivos[0].nome).toBe("a.js");
    expect(arquivos[0].gzip).toBeGreaterThanOrEqual(arquivos.at(-1).gzip);
  });
});

describe("conferir contra o teto", () => {
  it("passa com folga", () => {
    const r = conferir({ total: 100, teto: 150 });
    expect(r.ok).toBe(true);
    expect(r.folga).toBe(50);
  });

  it("recusa quando passa do teto", () => {
    const r = conferir({ total: 200, teto: 150 });
    expect(r.ok).toBe(false);
    expect(r.texto).toMatch(/passou o teto/);
  });

  // O limite exato é o caso em que um `>` no lugar de um `>=` deixaria o
  // CI vermelho sem ninguém ter estourado nada.
  it("bater o teto na trave ainda passa", () => {
    expect(conferir({ total: 150, teto: 150 }).ok).toBe(true);
  });

  it("um byte além já não passa", () => {
    expect(conferir({ total: 151, teto: 150 }).ok).toBe(false);
  });

  // Quem vê o vermelho precisa saber de quanto passou sem abrir mais nada.
  it("a mensagem diz de quanto passou", () => {
    expect(conferir({ total: 160 * 1024, teto: 150 * 1024 }).texto).toContain("10,0 kB");
  });
});

describe("o teto vem do arquivo próprio", () => {
  it("lê o número do orcamento.json de verdade", () => {
    const teto = lerTeto(new URL("../orcamento.json", import.meta.url));
    expect(teto).toBeGreaterThan(0);
  });

  // Teto zerado, apagado ou virado texto passaria tudo em silêncio — que
  // é pior que não ter trava, porque parece que tem.
  it("recusa um orçamento sem teto utilizável", () => {
    const ruim = join(pasta, "vazio.json");
    writeFileSync(ruim, JSON.stringify({ teto_gzip_bytes: 0 }));
    expect(() => lerTeto(ruim)).toThrow(/teto/);

    writeFileSync(ruim, JSON.stringify({ teto_gzip_bytes: "muito" }));
    expect(() => lerTeto(ruim)).toThrow(/teto/);

    writeFileSync(ruim, JSON.stringify({ outra_coisa: 1 }));
    expect(() => lerTeto(ruim)).toThrow(/teto/);
  });
});

describe("os números lidos por gente", () => {
  it("saem em kB, com vírgula, como os do README", () => {
    expect(emKb(1024)).toBe("1,0 kB");
    expect(emKb(282136)).toBe("275,5 kB");
  });

  it("o relatório nomeia os maiores", () => {
    const { arquivos, total } = medirPasta(pasta);
    const texto = relatorio({ arquivos, total, teto: total * 2, quantos: 2 });
    expect(texto).toContain("a.js");
    expect(texto).toContain("b.js");
    expect(texto).not.toContain("c.css");
  });
});
