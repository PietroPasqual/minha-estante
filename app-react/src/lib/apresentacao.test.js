import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { GUIA } from "./guia";
import { CONQUISTAS } from "./conquistas";
import {
  destaquesDaApresentacao,
  TAGLINE,
  SUBTITULO,
  BORDAO,
  LEGENDA_EXEMPLO,
  TITULO_DESTAQUES,
} from "./apresentacao";

// ---------- a garantia central deste arquivo ----------
// A curadoria filtra GUIA por nome. Se alguém renomear ou apagar um
// verbete lá (ou digitar o nome errado aqui), `.find` devolve `undefined`
// e o `.filter(Boolean)` engole o item em silêncio — a apresentação
// ficaria com cinco destaques em vez de seis, sem erro nenhum. Este teste
// existe para essa divergência aparecer como falha, não como sumiço mudo.
describe("os destaques vêm de GUIA, não de texto solto", () => {
  it("todo destaque bate com um verbete real do Guia", () => {
    const destaques = destaquesDaApresentacao();
    for (const d of destaques) {
      const original = GUIA.find((g) => g.nome === d.nome);
      expect(original, `"${d.nome}" não existe (mais) em GUIA`).toBeTruthy();
      // o texto é o MESMO objeto de referência do Guia — não uma cópia
      // reescrita à mão que poderia divergir da fonte com o tempo
      expect(d).toBe(original);
    }
  });

  it("não perde item em silêncio: seis nomes pedidos, seis devolvidos", () => {
    // Prova que o `.filter(Boolean)` não está escondendo uma busca que
    // falhou. Se este número cair sem a curadoria mudar de propósito, é
    // sinal de que um `nome` parou de bater com o Guia.
    expect(destaquesDaApresentacao()).toHaveLength(6);
  });

  it("renomear um verbete no Guia faz o destaque sumir — não fica preso ao texto antigo", () => {
    const semDorama = GUIA.filter((g) => g.nome !== "Amigos");
    const emGuiaAlternativo = (nomes) =>
      nomes.map((nome) => semDorama.find((g) => g.nome === nome)).filter(Boolean);

    // simula o que aconteceria se "Amigos" fosse renomeado no guia.js:
    // a curadoria original pede o nome antigo e não acha mais nada
    const destaquesComGuiaMudado = emGuiaAlternativo([
      "Tipos de mídia",
      "Funciona offline",
      "Amigos",
      "Meta semanal",
      "Conquistas",
      "Estante pública",
    ]);
    expect(destaquesComGuiaMudado.some((d) => d.nome === "Amigos")).toBe(false);
    expect(destaquesComGuiaMudado).toHaveLength(5);
  });

  it("nenhum destaque repete, e a ordem é a da curadoria", () => {
    const destaques = destaquesDaApresentacao();
    const nomes = destaques.map((d) => d.nome);
    expect(new Set(nomes).size).toBe(nomes.length);
    expect(nomes).toEqual([
      "Tipos de mídia",
      "Funciona offline",
      "Amigos",
      "Meta semanal",
      "Conquistas",
      "Estante pública",
    ]);
  });

  it("cada destaque tem emo, nome e desc — o que o componente precisa desenhar", () => {
    for (const d of destaquesDaApresentacao()) {
      expect(typeof d.emo).toBe("string");
      expect(d.emo.length).toBeGreaterThan(0);
      expect(typeof d.nome).toBe("string");
      expect(typeof d.desc).toBe("string");
      expect(d.desc.length).toBeGreaterThan(0);
    }
  });
});

describe("o texto de cabeçalho existe e não está vazio", () => {
  it("TAGLINE e SUBTITULO são frases de verdade, não placeholder", () => {
    expect(TAGLINE.length).toBeGreaterThan(10);
    expect(SUBTITULO.length).toBeGreaterThan(10);
    // nem uma nem outra terminam sem pontuação — texto de vitrine, não rascunho
    expect(TAGLINE.trim().endsWith(".")).toBe(true);
  });

  // ---------- o bordão é a frase principal, e a caixa alta é do CSS ----------
  // Ele é o `h2` da recepção, em maiúsculas na tela. Digitado em
  // maiúsculas, o leitor de tela soletraria e os acentos ficariam por
  // conta de quem digitou; guardado em caixa normal, quem transforma é
  // o `text-transform` do navegador, sobre a frase acentuada.
  it("BORDAO existe, não está vazio e não está em maiúsculas", () => {
    expect(BORDAO).toBe("Você esquece, Estanty não.");
    expect(BORDAO.length).toBeGreaterThan(10);
    expect(BORDAO.trim().endsWith(".")).toBe(true);
    expect(BORDAO, "a caixa alta é trabalho do CSS, não do texto").not.toBe(BORDAO.toUpperCase());
    // e tem acento para transformar — é o caso que a caixa alta digitada
    // à mão erraria
    expect(BORDAO).toMatch(/[êã]/);
  });

  it("a legenda dos cards e o título dos destaques são frases, e não sobras", () => {
    expect(LEGENDA_EXEMPLO.length).toBeGreaterThan(10);
    expect(TITULO_DESTAQUES.length).toBeGreaterThan(5);
  });

  // ---------- a frase aparece em duas telas e mora num lugar só ----------
  // A apresentação (celular e PC) e a vitrine do PC mostram a mesma
  // frase. Escrita à mão em cada uma, as duas divergiriam no primeiro
  // ajuste — e a divergência não quebra nada: só faz o site dizer duas
  // coisas diferentes para o mesmo visitante, dependendo da largura da
  // janela.
  it("nenhuma tela reescreve a frase à mão", () => {
    const telas = ["src/features/auth/Apresentacao.jsx", "src/features/auth/VitrineEntrada.jsx"];
    const trecho = TAGLINE.slice(0, 24);
    for (const t of telas) {
      const src = readFileSync(resolve(process.cwd(), t), "utf8");
      expect(src, `${t} não usa a frase compartilhada`).toContain("TAGLINE");
      expect(src, `${t} tem a frase escrita à mão`).not.toContain(trecho);
    }
  });

  // O bordão aparece em TRÊS telas (recepção, faixa do meio do login e
  // vitrine do PC) e no `<noscript>`; a mesma regra da tagline vale para
  // ele, e com mais razão.
  it("nem o bordão", () => {
    const telas = [
      "src/features/auth/Apresentacao.jsx",
      "src/features/auth/AuthScreen.jsx",
      "src/features/auth/VitrineEntrada.jsx",
      "plugins/apresentacao-no-html.js",
    ];
    const trecho = BORDAO.slice(0, 14);
    for (const t of telas) {
      const src = readFileSync(resolve(process.cwd(), t), "utf8");
      expect(src, `${t} não usa o bordão compartilhado`).toContain("BORDAO");
      expect(src, `${t} tem o bordão escrito à mão`).not.toContain(trecho);
    }
  });
});

// ---------- o número de medalhas é uma promessa, e ela vence ----------
// O verbete "Conquistas" do Guia diz quantas medalhas existem, e esse
// texto é um dos seis destaques da apresentação: é a primeira coisa que
// alguém sem conta lê sobre o app.
//
// Ele ficou desatualizado assim que uma conquista saiu da lista — a
// "Retrospectiva", quando o dono pediu para tirar a função. Nada acusou:
// o número está escrito à mão numa string, e string não confere com
// nada.
//
// O teste não obriga o texto a ter um formato; ele só cobra que o número
// que estiver ali seja o número que existe.
describe("o Guia não promete medalha que não existe", () => {
  it("o número no verbete bate com a lista de conquistas", () => {
    const verbete = GUIA.find((g) => g.nome === "Conquistas");
    expect(verbete, "o verbete das conquistas sumiu do Guia").toBeTruthy();
    const dito = verbete.desc.match(/\d+/);
    expect(dito, `o verbete parou de dizer um número: "${verbete.desc}"`).toBeTruthy();
    expect(
      Number(dito[0]),
      "a apresentação promete um número de medalhas diferente do que o app tem"
    ).toBe(CONQUISTAS.length);
  });
});

// ---------- a promessa do app é escrita uma vez ----------
// O `SUBTITULO` existe aqui e a tela de entrada escrevia a MESMA frase à
// mão, no `<p className="sub">`. Duas cópias de um texto são duas cópias
// que vão divergir — e o `Marca.jsx` nasceu exatamente disso, com cinco
// cópias do nome espalhadas por cinco telas.
//
// O teste não olha para a entrada em particular: ele cobra que nenhum
// arquivo de produção repita a frase. Se ela reaparecer em qualquer
// lugar, é uma cópia nova.
describe("o subtítulo não está escrito à mão em componente nenhum", () => {
  it("só o `lib/apresentacao.js` contém a frase", async () => {
    const { readFileSync } = await import("node:fs");
    const { resolve, join, relative } = await import("node:path");
    const { arquivosDeCodigo } = await import("../styles/__tests__/classes-usadas.js");

    const raiz = resolve(process.cwd(), "src");
    const donos = arquivosDeCodigo(raiz).filter(
      (a) =>
        readFileSync(a, "utf8").includes(SUBTITULO) && !a.endsWith(join("lib", "apresentacao.js"))
    );
    expect(
      donos.map((a) => relative(raiz, a)),
      "a frase foi copiada para dentro de um componente"
    ).toEqual([]);
  });
});
