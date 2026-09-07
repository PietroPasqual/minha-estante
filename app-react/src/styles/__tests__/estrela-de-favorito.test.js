import { describe, it, expect } from "vitest";
import { cssBase } from "./folhas.js";
import { analisarCss } from "./analisar-css";

const css = cssBase();
const REGRAS = analisarCss(css);
const semComentario = (c) => c.replace(/\/\*[\s\S]*?\*\//g, " ");
const de = (sel) => REGRAS.filter((r) => r.sel === sel);

// ---------- "tá quebrado as estrelas" ----------
// Foto da estante de um amigo, com a ★ no MEIO do topo do card — entre o
// selo de status, à esquerda, e o "⋯", à direita.
//
// O `.card-top` é `space-between`. Com dois itens isso põe um em cada
// ponta; com três, o do meio vai para o centro, e a ★ é o do meio. A
// social.css já tirava a margem automática do ⋯ para que ele e a ★
// ficassem juntos, mas ninguém dava essa margem para a ★ — e sem alguém
// empurrando, `space-between` faz o que sempre fez.
//
// Medido no Chromium, com o `.card-top` real de 70 a 698px:
//
//                         antes        depois
//   ★ com ⋯ ao lado     406→428      637→665
//   ★ sozinha           676→698      670→698
describe("a ★ de favorito fica na direita do topo do card", () => {
  const comMargem = (sel) =>
    de(sel).find((r) => /margin-left:\s*auto/.test(semComentario(r.corpo)));

  it("é a ★ que carrega a margem automática, e não só o ⋯", () => {
    expect(
      comMargem(".card-top .fav-static"),
      "sem isto a ★ volta para o meio quando o card tem ⋯"
    ).toBeTruthy();
  });

  it("e o botão da própria estante segue a mesma regra", () => {
    expect(comMargem(".card-top .fav-btn")).toBeTruthy();
  });
});

// ---------- "pode melhorar essa estrela de favorito" ----------
// Ela era um `★` de 24px em dourado com uma sombrinha de 1px: o único
// elemento do card que não é uma peça. Tudo em volta — selo de status,
// `.badge`, chips — tem borda de tinta e sombra dura.
describe("a ★ de favorito é uma peça do app, e não tipografia solta", () => {
  const aceso = de(".fav-static").find((r) =>
    /background:\s*var\(--gold\)/.test(semComentario(r.corpo))
  );

  it("acesa, ela é plaquinha: fundo dourado, borda de tinta e sombra dura", () => {
    const corpo = semComentario(aceso.corpo);
    expect(corpo).toMatch(/background:\s*var\(--gold\)/);
    expect(corpo).toMatch(/border-color:\s*var\(--ink\)/);
    expect(corpo).toMatch(/box-shadow:\s*2px 2px 0 var\(--ink\)/);
  });

  // `--ink` é creme no tema escuro: usá-lo aqui daria estrela clara
  // sobre dourado. O `--sobre-gold` existe justamente para isto, e é
  // escuro nos dois temas — é o mesmo que a aba "Favoritos" ativa usa.
  it("a ★ dentro dela usa o token que é escuro nos dois temas", () => {
    expect(semComentario(aceso.corpo)).toMatch(/color:\s*var\(--sobre-gold\)/);
  });

  // Sem caixa fixa, favoritar mudava a altura do topo do card: o vazio
  // media o glifo e o aceso media o glifo mais a borda.
  it("apagada e acesa ocupam a mesma caixa", () => {
    const base = de(".fav-static").find((r) => /width:/.test(semComentario(r.corpo)));
    expect(base.sel).toBe(".fav-static");
    const corpo = semComentario(base.corpo);
    expect(corpo).toMatch(/width:\s*28px/);
    expect(corpo).toMatch(/height:\s*28px/);
    expect(corpo, "sem border-box a borda de 2px estica a plaquinha").toMatch(
      /box-sizing:\s*border-box/
    );
    // a mesma regra veste o botão: é uma declaração só para os dois
    expect(de(".fav-btn").some((r) => r.corpo === base.corpo)).toBe(true);
    expect(corpo, "a plaquinha ganharia 4px com a borda por fora").toMatch(/border:\s*2px solid/);
  });
});

// ---------- o dedo cresce, a plaquinha não ----------
// O bloco de alvos de toque esticava o `.fav-btn` para 44px. Isso servia
// quando ele era um glifo transparente; com fundo e borda, esticá-lo
// vira um quadrado dourado de 44px no canto de todo card favorito.
describe("no celular o alvo tem 44px sem inchar o selo", () => {
  const ALVOS = "@media (max-width: 559px) and (pointer: coarse)";

  it("o alvo cresce por um expansor invisível, e não pelo tamanho do botão", () => {
    const exp = REGRAS.find((r) => r.sel === ".fav-btn::after" && r.contexto === ALVOS);
    expect(exp, "sumiu o expansor: o alvo do dedo voltou a ser 28px").toBeTruthy();
    // 28 do selo + 8 de cada lado = 44
    expect(semComentario(exp.corpo)).toMatch(/inset:\s*-8px/);
    expect(semComentario(exp.corpo)).toMatch(/position:\s*absolute/);
  });

  it("o expansor precisa de um botão posicionado para se ancorar", () => {
    const base = de(".fav-btn").find((r) => /position:/.test(semComentario(r.corpo)));
    expect(semComentario(base.corpo)).toMatch(/position:\s*relative/);
  });

  it("e o botão não é mais esticado por medida mínima", () => {
    const esticado = de(".fav-btn").filter((r) => /min-(width|height)/.test(r.corpo));
    expect(esticado, "esticar o botão estica a plaquinha dourada junto").toHaveLength(0);
  });
});
