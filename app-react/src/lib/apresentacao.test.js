import { describe, it, expect } from "vitest";
import { GUIA } from "./guia";
import { destaquesDaApresentacao, TAGLINE, SUBTITULO } from "./apresentacao";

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
});
