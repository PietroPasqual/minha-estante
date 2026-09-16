// @vitest-environment node
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { conferir, emKb, lerTeto, medirEntrada, medirPasta, relatorio } from "./orcamento.js";

// ---------- o que este teste guarda ----------
// A trava só tem valor se ela SOMAR e se ela RECUSAR. As duas coisas
// falham em silêncio: uma soma que esquece um arquivo dá um número menor
// e o CI fica verde; uma comparação com o sinal trocado deixa passar
// exatamente o que ela existe para barrar.

let pasta;
// Um build de mentira com a forma do de verdade: `index.html` na raiz,
// `assets/` dentro. A medição da entrada lê a PÁGINA, então ela precisa
// das duas coisas — medir só a pasta não a exercitaria.
let dist;

beforeAll(() => {
  pasta = mkdtempSync(join(tmpdir(), "orcamento-"));
  // Conteúdo repetitivo de propósito: comprime muito, e a soma dos três
  // fica bem longe da soma dos tamanhos crus — que é o ponto de medir
  // depois do gzip, e não antes.
  writeFileSync(join(pasta, "a.js"), "console.log('ola');".repeat(400));
  writeFileSync(join(pasta, "b.js"), "console.log('ola');".repeat(100));
  writeFileSync(join(pasta, "c.css"), ".x{color:red}".repeat(50));

  dist = mkdtempSync(join(tmpdir(), "orcamento-dist-"));
  mkdirSync(join(dist, "assets"));
  writeFileSync(join(dist, "assets", "entrada.js"), "console.log('ola');".repeat(300));
  writeFileSync(join(dist, "assets", "preload.js"), "console.log('ola');".repeat(200));
  writeFileSync(join(dist, "assets", "folha.css"), ".x{color:red}".repeat(80));
  // O adiado existe no disco e NÃO é referenciado pela página: é ele
  // que faz a diferença entre os dois números aparecer no teste.
  writeFileSync(join(dist, "assets", "adiado.js"), "console.log('ola');".repeat(900));
  writeFileSync(
    join(dist, "index.html"),
    [
      "<!doctype html><html><head>",
      '<link rel="stylesheet" href="/assets/folha.css">',
      '<link rel="modulepreload" href="/assets/preload.js">',
      '<script type="module" src="/assets/entrada.js"></script>',
      // Referência repetida de propósito: o mesmo módulo aparece como
      // preload e como script em builds de verdade.
      '<link rel="modulepreload" href="/assets/entrada.js">',
      "</head><body></body></html>",
    ].join("\n")
  );
});

afterAll(() => {
  rmSync(pasta, { recursive: true, force: true });
  rmSync(dist, { recursive: true, force: true });
});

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
    writeFileSync(ruim, JSON.stringify({ teto_entrada_gzip_bytes: 0 }));
    expect(() => lerTeto(ruim)).toThrow(/teto/);

    writeFileSync(ruim, JSON.stringify({ teto_entrada_gzip_bytes: "muito" }));
    expect(() => lerTeto(ruim)).toThrow(/teto/);

    writeFileSync(ruim, JSON.stringify({ outra_coisa: 1 }));
    expect(() => lerTeto(ruim)).toThrow(/teto/);
  });

  // ---------- o caso que motivou trocar o NOME do campo ----------
  // O teto da pasta é ~40% maior que o da entrada. Um orcamento.json de
  // antes de 16/09/2026, lido por este código, afrouxaria a trava em
  // quase 100 kB — e passaria, porque o número é válido. Estourar é o
  // comportamento certo: o campo velho descreve outra coisa.
  it("o campo antigo não vale como teto de entrada", () => {
    const velho = join(pasta, "velho.json");
    writeFileSync(velho, JSON.stringify({ teto_gzip_bytes: 348000 }));
    expect(() => lerTeto(velho)).toThrow(/teto/);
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

// ---------- o segundo número ----------
// Ele NÃO reprova nada, e é justamente por isso que precisa de teste: um
// número que não trava é um número que ninguém percebe quando quebra.
// Se a extração parar de achar os arquivos, ele vira 0 e o relatório
// passa a dizer que o app não baixa nada — verde, e mentindo.
describe("medir o que o navegador baixa ao abrir", () => {
  it("soma só o que a página referencia, e não a pasta inteira", () => {
    const entrada = medirEntrada(dist);
    const { total } = medirPasta(join(dist, "assets"));
    expect(entrada.arquivos.sort()).toEqual(["entrada.js", "folha.css", "preload.js"]);
    expect(entrada.total).toBeLessThan(total);
  });

  // O `adiado.js` é o maior arquivo do build de mentira. Se ele entrar
  // na conta, os dois números colam e a medição perde o sentido.
  it("o pedaço adiado fica de fora", () => {
    expect(medirEntrada(dist).arquivos).not.toContain("adiado.js");
  });

  // `entrada.js` aparece duas vezes no HTML (script e modulepreload).
  // Contá-lo duas vezes inventaria peso que ninguém baixa duas vezes.
  it("arquivo referenciado duas vezes conta uma", () => {
    const entrada = medirEntrada(dist);
    expect(entrada.arquivos.filter((n) => n === "entrada.js")).toHaveLength(1);
  });

  it("a soma é gzip, e não o tamanho cru", () => {
    const entrada = medirEntrada(dist);
    // O conteúdo é repetitivo: comprimido tem de ser MUITO menor.
    expect(entrada.total).toBeLessThan(300 * "console.log('ola');".length);
  });

  // Sem `index.html` não há o que medir — e isso não pode derrubar a
  // trava, que cobra outra coisa e continua sabendo cobrá-la.
  it("sem index.html devolve nulo em vez de estourar", () => {
    expect(medirEntrada(pasta)).toBeNull();
  });
});

describe("o relatório com os dois números", () => {
  // ---------- quem é cobrado e quem é contexto ----------
  // A troca de 16/09/2026 inverteu os papéis: o veredito passou a ser
  // sobre a ENTRADA, e a soma da pasta virou a linha de baixo. Este
  // teste guarda a inversão, e não só a presença dos dois números — com
  // um teto entre os dois valores, só uma das leituras passa.
  it("o veredito é sobre a entrada, e a pasta é contexto", () => {
    const { arquivos, total } = medirPasta(pasta);
    const entrada = medirEntrada(dist);
    // Entre os dois de propósito: passa como entrada, reprovaria como pasta.
    const teto = Math.floor((entrada.total + total) / 2);
    const texto = relatorio({ arquivos, total, teto, entrada });
    expect(texto, "o veredito não é sobre a entrada").toMatch(/sobram/);
    expect(texto).not.toMatch(/passou o teto/);
    expect(texto, "a soma da pasta sumiu do relatório").toMatch(/A pasta inteira soma/);
  });

  // ---------- sem entrada não há veredito ----------
  // O `medirEntrada` devolve nulo quando não há `index.html`. Cair no
  // total nesse caso seria conferir a coisa errada contra um teto que
  // não é dela; ficar calado seria pior ainda. O relatório diz, e o
  // comando sai 1 (ver o rodapé do orcamento.js).
  it("sem a medição da entrada, diz que não conferiu", () => {
    const { arquivos, total } = medirPasta(pasta);
    const texto = relatorio({ arquivos, total, teto: total + 1000 });
    expect(texto).toMatch(/não foi conferido/);
    expect(texto).not.toMatch(/sobram/);
    expect(texto).toMatch(/Os 5 maiores da pasta:/);
  });
});
