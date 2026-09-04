import { describe, it, expect } from "vitest";
import { cssDaEstante } from "./folhas.js";
import { analisarCss } from "./analisar-css";

const css = cssDaEstante();
const REGRAS = analisarCss(css);
const semComentario = (c) => c.replace(/\/\*[\s\S]*?\*\//g, " ");

// ---------- a varredura de 320 a 2560 ----------
// A faixa de 560 a 1199px era a sobra do app: a `.bottom-nav` para em
// 559, a `.rail` só começa em 1200, e no meio ficavam quatro botões de
// 12px numa linha de cabeçalho. Tecnicamente havia caminho; visualmente
// não havia navegação.
//
// Um teste que perguntasse "a faixa do meio está certa?" olharia
// justamente a largura que alguém lembrou de olhar. Este pergunta outra
// coisa: em TODA largura de 320 a 2560, de 20 em 20, existe exatamente
// uma navegação completa? Nem zero (faixa órfã) nem duas (o defeito
// oposto, e o mais fácil de criar consertando o primeiro).
//
// ---------- como ele sabe, sem navegador ----------
// Lendo do CSS a condição em que cada uma das três aparece, e avaliando
// essa condição para cada largura. Se alguém mudar um piso, o teste
// acompanha sozinho — ele não guarda os números, guarda a REGRA.

// Avalia um contexto de `@media` feito só de largura para uma janela.
// Devolve `null` para qualquer consulta com outra condição
// (`hover`, `pointer`, `prefers-*`): elas não se decidem por largura, e
// chutar ali daria alarme falso.
const valeEm = (contexto, largura) => {
  const consultas = (contexto || "").split(" > ").filter(Boolean);
  if (!consultas.length) return true; // regra base: vale sempre
  for (const c of consultas) {
    const condicoes = [...c.matchAll(/\((min|max)-width:\s*(\d+)px\)/g)];
    const sobra = c
      .replace(/@media\s*/, "")
      .replace(/\((min|max)-width:\s*\d+px\)\s*(and)?\s*/g, "")
      .trim();
    if (!condicoes.length || sobra) return null;
    for (const [, lado, px] of condicoes) {
      if (lado === "min" && largura < Number(px)) return false;
      if (lado === "max" && largura > Number(px)) return false;
    }
  }
  return true;
};

// "Esta peça está na tela nesta largura?" — percorre as regras do
// seletor na ORDEM DO ARQUIVO, aplicando as que valem, e fica com o
// último `display` declarado. É a cascata de verdade para este caso:
// mesma especificidade em todas, `@media` não acrescenta nenhuma, quem
// vem por último vence.
//
// Nenhum `display` declarado quer dizer VISÍVEL, e não o contrário: os
// botões do cabeçalho são o caso — eles não têm regra que os mostre,
// têm duas que os escondem (uma no celular, outra no PC), e no meio
// existem porque nada os apaga. Ler a ausência como "escondido" faria o
// teste acusar 32 larguras órfãs que não são.
const visivelEm = (seletores, largura) => {
  let display = null;
  for (const r of REGRAS) {
    if (!seletores.includes(r.sel)) continue;
    if (valeEm(r.contexto, largura) !== true) continue;
    const m = semComentario(r.corpo).match(/display:\s*([a-z-]+)/);
    if (m) display = m[1];
  }
  return display !== "none";
};

// As três navegações do app, cada uma pelo seletor que decide se ela
// existe. `.desktop-only` entra junto com a regra do cabeçalho porque
// são as duas que somem os botões: a primeira no celular (com
// `!important`), a segunda no PC.
const NAVEGACOES = {
  "barra de baixo": [".bottom-nav"],
  cabeçalho: [".desktop-only", ".masthead .logout-btn.desktop-only"],
  rail: [".rail"],
};

const LARGURAS = [];
for (let w = 320; w <= 2560; w += 20) LARGURAS.push(w);

describe("toda largura tem exatamente uma navegação completa", () => {
  it("a varredura enxerga as três", () => {
    // Sem isto, um seletor renomeado faria o teste passar vazio — que é
    // o defeito que ele existe para pegar.
    for (const [nome, sels] of Object.entries(NAVEGACOES)) {
      const achadas = REGRAS.filter((r) => sels.includes(r.sel));
      expect(achadas.length, `sumiu a navegação "${nome}"`).toBeGreaterThan(0);
    }
  });

  it("nenhuma largura fica órfã, e nenhuma tem duas", () => {
    const problemas = [];
    for (const w of LARGURAS) {
      const presentes = Object.entries(NAVEGACOES)
        .filter(([, sels]) => visivelEm(sels, w))
        .map(([nome]) => nome);
      if (presentes.length !== 1)
        problemas.push(
          `${w}px: ${presentes.length === 0 ? "nenhuma navegação" : `duas ou mais (${presentes.join(", ")})`}`
        );
    }
    expect(problemas).toEqual([]);
  });

  // As três se sucedem sem sobrepor e sem vão. Esta asserção nomeia as
  // fronteiras para o erro dizer ONDE, em vez de listar 112 larguras.
  it("a troca é limpa nas duas fronteiras", () => {
    const quem = (w) => Object.entries(NAVEGACOES).find(([, sels]) => visivelEm(sels, w))?.[0];
    expect(quem(540)).toBe("barra de baixo");
    expect(quem(560)).toBe("cabeçalho");
    expect(quem(1180)).toBe("cabeçalho");
    expect(quem(1200)).toBe("rail");
  });
});

// ---------- nada na faixa do meio depende de passar o mouse ----------
// Entre 560 e 1200 estão os tablets, e um tablet com teclado ou trackpad
// (Surface, iPad com Magic Keyboard, Chromebook conversível) responde
// `hover: hover`. As ferramentas do card ficavam invisíveis ali até um
// ponteiro que a pessoa não está usando passar por cima.
describe("hover é reforço, e só a partir do piso do rail", () => {
  it("o que some por hover só some no PC", () => {
    const porHover = REGRAS.filter(
      (r) => /hover:\s*hover/.test(r.contexto || "") && /opacity:\s*0\b/.test(r.corpo)
    );
    expect(porHover.length, "a varredura não achou nada escondido por hover").toBeGreaterThan(0);
    for (const r of porHover) {
      const piso = (r.contexto.match(/min-width:\s*(\d+)px/) || [])[1];
      expect(piso, `${r.sel} some por hover em qualquer largura`).toBeTruthy();
      expect(
        Number(piso),
        `${r.sel} some por hover a partir de ${piso}px, dentro da faixa do tablet`
      ).toBeGreaterThanOrEqual(1200);
    }
  });
});

// ---------- e o alvo continua sendo de dedo ----------
// A faixa do meio é a única em que o aparelho pode ser as duas coisas.
// Os quatro caminhos são a navegação inteira ali: se eles ficarem com o
// alvo de 12px do cabeçalho do PC, a navegação do tablet fica menor que
// o mínimo de qualquer recomendação.
describe("na faixa do meio, a navegação tem alvo de dedo", () => {
  it("os botões do cabeçalho têm os 44px", () => {
    const naFaixa = REGRAS.filter(
      (r) =>
        r.sel === ".user-actions .logout-btn" &&
        /min-width:\s*560px/.test(r.contexto || "") &&
        /max-width:\s*1199px/.test(r.contexto || "")
    );
    expect(naFaixa.length, "sumiu o alvo da navegação do tablet").toBeGreaterThan(0);
    const alto = Number(semComentario(naFaixa[0].corpo).match(/min-height:\s*(\d+)px/)[1]);
    expect(alto).toBeGreaterThanOrEqual(44);
  });
});
