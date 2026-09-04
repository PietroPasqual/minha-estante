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
  // ---------- este bloco mudou de forma, e o porquê está aqui ----------
  // Ele conferia QUATRO NÚMEROS: que `.container, .masthead-inner`
  // ganhavam 760px a partir de 700, 820 a partir de 900, 1080 a partir de
  // 1200 e 1320 a partir de 1600. Era uma escada de `@media` escrita duas
  // vezes na mesma linha, e o teste existia para que ninguém mexesse numa
  // metade e esquecesse a outra.
  //
  // A escada saiu. Os dois passaram a ler `--max-conteudo`, um `clamp`
  // de curva contínua — o que apaga o pior degrau dela: a 1199px a coluna
  // era 820 e a 1200px virava 1080, 260px num pixel de janela. A curva foi
  // escolhida para não ficar abaixo da escada em largura nenhuma (a tabela
  // está no comentário do token).
  //
  // Com uma variável só, não HÁ como mexer num e esquecer o outro. Então
  // o teste passou a guardar o MECANISMO em vez dos números — que é o
  // que o próprio comentário abaixo já dizia querer guardar. Nada
  // afrouxou: a asserção nova é mais forte, porque proíbe qualquer
  // largura própria em vez de exigir quatro valores específicos.
  it("os dois leem a mesma variável de largura", () => {
    for (const sel of [".container", ".masthead-inner"]) {
      const base = REGRAS.filter((r) => r.sel === sel && !r.contexto).filter((r) =>
        /max-width/.test(r.corpo)
      );
      expect(base.length, `${sel} perdeu a largura`).toBe(1);
      expect(base[0].corpo, `${sel} voltou a ter largura própria`).toMatch(
        /max-width:\s*var\(--max-conteudo\)/
      );
    }
  });

  it("a variável é definida num lugar só", () => {
    const definem = REGRAS.filter((r) => /--max-conteudo:/.test(r.corpo)).map((r) => r.sel);
    expect(definem.length, "a varredura não achou o token").toBeGreaterThan(0);
    expect(definem, "duas definições divergem na primeira edição").toEqual([":root"]);
  });

  // ---------- a escada não pode voltar por uma porta lateral ----------
  // Nem como par (que era o defeito antigo) nem separada (que seria o
  // defeito original: o `.masthead-inner` preso enquanto o `.container`
  // cresce, com o título 70px à direita da primeira coluna de cards).
  it("nenhum dos dois ganha largura em pixel dentro de @media", () => {
    const escada = REGRAS.filter(
      (r) =>
        (r.sel === ".container" || r.sel === ".masthead-inner") &&
        /max-width:\s*\d+px/.test(r.corpo)
    ).map((r) => `linha ${r.linha}: ${r.sel} [${r.contexto || "base"}]`);
    expect(escada, "a escada de larguras voltou").toEqual([]);
  });

  // A única largura em pixel que sobra é a do monitor grande, e ela é de
  // OUTRO seletor (`#app-view.com-rail > …`), mais específico, que
  // encosta o conteúdo no rail. O bloco seguinte deste arquivo é quem a
  // guarda.
  it("no monitor grande quem manda é o encosto no rail, e ele é mais específico", () => {
    const com = REGRAS.filter(
      (r) => /#app-view\.com-rail\s*>\s*\.container/.test(r.sel) && /max-width/.test(r.corpo)
    );
    expect(com.length, "sumiu o teto do monitor grande").toBeGreaterThan(0);
    for (const r of com) expect(r.contexto).toMatch(/min-width/);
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
