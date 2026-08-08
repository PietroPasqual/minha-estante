import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const css = readFileSync(resolve(process.cwd(), "src/styles/index.css"), "utf8");

// ---------- O cabeçalho e a matéria são a MESMA coluna ----------
// `.masthead-inner` ficou preso em 680px enquanto `.container` crescia
// para 760 e 820 nos pontos de quebra. Resultado: em qualquer desktop o
// título "Estanty" começava 70px à direita da primeira coluna de cards.
// Medido a 1024, 1440 e 2000px — o mesmo desalinhamento nos três, e
// gritante no monitor de 27" de onde veio o relato.
//
// Este teste é grosseiro de propósito: lê o CSS como texto e exige que
// os dois seletores apareçam JUNTOS. Qualquer coisa mais esperta
// deixaria passar exatamente o caso que criou o defeito — mexer no
// `.container` e esquecer o cabeçalho, que é a mesma coluna.
describe("o cabeçalho segue a coluna de conteúdo", () => {
  const larguras = [
    { ponto: "700px", largura: "760px" },
    { ponto: "900px", largura: "820px" },
  ];

  for (const { ponto, largura } of larguras) {
    it(`a partir de ${ponto} os dois vão para ${largura}`, () => {
      const regra = new RegExp(
        `\\.container,\\s*\\.masthead-inner\\s*\\{[^}]*max-width:\\s*${largura}`
      );
      expect(css).toMatch(regra);
    });
  }

  // E o `.container` não pode ganhar uma largura própria por fora: seria
  // voltar ao defeito por outra porta.
  it("nenhum `.container` sozinho muda de largura", () => {
    const sozinhos = css.match(/\.container\s*\{[^}]*max-width:[^}]*\}/g) || [];
    // o único legítimo é a declaração base, de 680px
    expect(sozinhos).toHaveLength(1);
    expect(sozinhos[0]).toContain("680px");
  });
});
