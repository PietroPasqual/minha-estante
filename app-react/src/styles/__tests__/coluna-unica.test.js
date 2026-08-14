import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { analisarCss } from "./analisar-css";

const css = readFileSync(resolve(process.cwd(), "src/styles/index.css"), "utf8");
// Este arquivo nasceu lendo o CSS como TEXTO puro. O bloco do fim
// precisa saber em qual `@media` cada regra mora, e para isso texto não
// serve — é o mesmo parser que os vizinhos usam.
const REGRAS = analisarCss(css);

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
    // Acima de 900px o app parava de crescer: num monitor de 1920px
    // sobravam ~550px de papel vazio de cada lado. Os dois degraus novos
    // entram na mesma trava dos antigos — é aqui que o cabeçalho é
    // impedido de ficar para trás de novo.
    { ponto: "1200px", largura: "1080px" },
    { ponto: "1600px", largura: "1320px" },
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

  // ---------- o que os testes acima NÃO pegavam ----------
  // Igualar `max-width` alinha as CAIXAS, não o que se vê. O
  // `.container` tem respiro lateral POR DENTRO (`--pad-lat`), então
  // durante um PR inteiro o primeiro card começou 16px à direita do
  // título — e este arquivo passava verde, porque só conferia números de
  // largura. Eu tinha medido as caixas em vez do texto contra o card.
  //
  // Nenhum teste de texto prova alinhamento; quem prova é a régua no
  // navegador (título e card em 606/606 a 2000px, 36/36 a 800px, 12/12 a
  // 520px). O que dá para prender aqui é o MECANISMO: os dois usam o
  // mesmo respiro, e o `.masthead` não tem respiro lateral próprio para
  // desempatar.
  it("o cabeçalho usa o mesmo respiro lateral do conteúdo", () => {
    const inner = css.match(/\.masthead-inner\s*\{[^}]*\}/)[0];
    expect(inner).toMatch(/padding:[^;]*--pad-lat/);
  });

  it("o `.masthead` não tem respiro lateral próprio", () => {
    // qualquer `padding: A B C` com B diferente de 0 desalinha de novo
    for (const regra of css.match(/\.masthead\s*\{[^}]*\}/g) || []) {
      const p = regra.match(/padding:\s*([^;]+);/);
      if (!p) continue;
      const partes = p[1].trim().split(/\s+/);
      if (partes.length >= 2) expect(partes[1]).toBe("0");
    }
  });
});

// ---------- a faixa morta ao lado do rail ----------
// Com o rail na tela, o conteúdo se centralizava no que SOBRA depois
// dele, e metade dessa sobra virava uma tira vazia colada na navegação.
// O dono circulou ela numa foto.
//
// Medida no Chromium, com rail, antes → depois:
//
//   1200px    0 →   0        1440px   80 →  80 (abaixo do piso)
//   1600px   40 →   0        1920px  200 →   0        2560px  520 → 0
//
// E o desalinho título/cards, que é o que este arquivo existe para
// guardar: 0 em todas as larguras, antes e depois.
describe("o conteúdo encosta no rail em vez de deixar tira vazia", () => {
  const doPar = () =>
    REGRAS.filter(
      (r) =>
        /#app-view\.com-rail\s*>\s*\.(container|masthead)/.test(r.sel) &&
        /margin-left:\s*0/.test(r.corpo)
    );

  it("a regra existe, e só no monitor grande", () => {
    const rs = doPar();
    expect(rs.length, "sumiu o encosto do conteúdo no rail").toBeGreaterThan(0);
    for (const r of rs)
      expect(r.contexto).toMatch(/min-width:\s*1[6-9]\d\d|min-width:\s*[2-9]\d\d\d/);
  });

  // ---------- o par não pode se separar ----------
  // O `.masthead-inner` divide a escada de largura com o `.container`
  // porque o título precisa nascer na mesma vertical que a primeira
  // coluna de cards. Movendo só o container, o "Estanty" ficava 215px à
  // direita dos cards a 1920px — apareceu na primeira renderização.
  it("o título anda junto com os cards", () => {
    const alvos = doPar().map((r) => r.sel);
    expect(
      alvos.some((s) => /\.container/.test(s)),
      "o conteúdo não encosta: a tira volta"
    ).toBe(true);
    expect(
      alvos.some((s) => /masthead/.test(s)),
      "o título ficou para trás: ele desalinha dos cards"
    ).toBe(true);
  });

  // Sem subir o teto, a folga inteira migra para a direita: a 1920px
  // seriam 400px de um lado só, o que troca uma tira por outra maior.
  it("a largura sobe junto, para a folga não migrar inteira", () => {
    for (const r of doPar()) expect(r.corpo).toMatch(/max-width:\s*\d+px/);
  });
});
