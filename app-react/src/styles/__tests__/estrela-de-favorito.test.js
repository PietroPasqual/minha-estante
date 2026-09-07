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
// Duas rodadas na mesma estrela: primeiro ela era um `★` dourado solto,
// depois virou uma plaquinha com borda e sombra — "tá feio o novo
// design". O defeito comum é o `★` ser TEXTO: o glifo não existe nas
// fontes do app, então cada sistema o desenha com a fonte de recurso que
// tiver (Segoe UI Symbol no Windows, Noto no Linux), com peso e linha de
// base próprios. Não há CSS que acerte um desenho que muda de máquina.
//
// Agora é o `IconEstrela`, o mesmo traçado dos outros ícones do app —
// a mesma troca que o cadeado do seletor de status já tinha feito.
describe("a ★ de favorito é desenhada, e não escrita", () => {
  const acesa = de(".fav-static .fav-ico").find((r) =>
    /fill:\s*var\(--gold\)/.test(semComentario(r.corpo))
  );

  it("acesa, é dourada por dentro e tinta por fora", () => {
    expect(acesa, "a estrela acesa perdeu o desenho").toBeTruthy();
    const corpo = semComentario(acesa.corpo);
    expect(corpo).toMatch(/stroke:\s*var\(--ink\)/);
  });

  // Sem isto metade do traço de 2.2 cresce para DENTRO e come um terço
  // do dourado de uma estrela de 21px.
  it("o contorno fica por fora do preenchimento", () => {
    expect(semComentario(acesa.corpo)).toMatch(/paint-order:\s*stroke fill/);
  });

  it("apagada é o contorno vazio, que é o convite para tocar", () => {
    const apagada = de(".fav-btn .fav-ico").find((r) => /fill:/.test(semComentario(r.corpo)));
    expect(semComentario(apagada.corpo)).toMatch(/fill:\s*none/);
  });

  // A acesa já é dourada; trocar o contorno dela por dourado no hover a
  // apagaria justamente ao ser apontada.
  it("o hover só pinta a apagada", () => {
    const hover = de(".fav-btn:hover .fav-ico");
    expect(hover, "o hover pegou a estrela acesa junto").toHaveLength(0);
    expect(de(".fav-btn:not(.on):hover .fav-ico")).toHaveLength(1);
  });

  // Sem caixa fixa, favoritar mudava a altura do topo do card.
  it("apagada e acesa ocupam a mesma caixa", () => {
    const base = de(".fav-static").find((r) => /width:/.test(semComentario(r.corpo)));
    const corpo = semComentario(base.corpo);
    expect(corpo).toMatch(/width:\s*28px/);
    expect(corpo).toMatch(/height:\s*28px/);
    // a mesma regra veste o botão: é uma declaração só para os dois
    expect(de(".fav-btn").some((r) => r.corpo === base.corpo)).toBe(true);
  });

  // A plaquinha era o desenho anterior, e ela some inteira: fundo, borda
  // e sombra dura num canto que não precisava de peso nenhum.
  it("e a plaquinha não voltou", () => {
    for (const sel of [".fav-static", ".fav-btn.on"]) {
      const pintada = de(sel).filter((r) =>
        /background:\s*var\(--gold\)|box-shadow/.test(semComentario(r.corpo))
      );
      expect(pintada, `${sel} voltou a ser plaquinha`).toHaveLength(0);
    }
  });
});

// ---------- o dedo cresce, o ícone não ----------
// O bloco de alvos de toque esticava o `.fav-btn` para 44px. A caixa de
// 28px é o que centra a estrela e o que mantém a altura do topo do card
// estável: esticá-la muda os dois.
describe("no celular o alvo tem 44px sem inchar o selo", () => {
  const ALVOS = "@media (max-width: 559px) and (pointer: coarse)";

  it("o alvo cresce por um expansor invisível, e não pelo tamanho do botão", () => {
    const exp = REGRAS.find((r) => r.sel === ".fav-btn::after" && r.contexto === ALVOS);
    expect(exp, "sumiu o expansor: o alvo do dedo voltou a ser 28px").toBeTruthy();
    // 28 da caixa + 8 de cada lado = 44
    expect(semComentario(exp.corpo)).toMatch(/inset:\s*-8px/);
    expect(semComentario(exp.corpo)).toMatch(/position:\s*absolute/);
  });

  it("o expansor precisa de um botão posicionado para se ancorar", () => {
    const base = de(".fav-btn").find((r) => /position:/.test(semComentario(r.corpo)));
    expect(semComentario(base.corpo)).toMatch(/position:\s*relative/);
  });

  it("e o botão não é mais esticado por medida mínima", () => {
    const esticado = de(".fav-btn").filter((r) => /min-(width|height)/.test(r.corpo));
    expect(esticado, "esticar o botão descentra a estrela e mexe na altura do card").toHaveLength(
      0
    );
  });
});
