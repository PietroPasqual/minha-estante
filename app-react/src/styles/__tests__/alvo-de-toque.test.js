import { describe, it, expect } from "vitest";
import { cssDaEstante, blocosDe } from "./folhas.js";
import { analisarCss } from "./analisar-css";

// A estante mora em duas folhas; ver `folhas.js`.
const css = cssDaEstante();

// ---------- alvo de toque tem DUAS medidas ----------
// O bloco de alvos confortáveis sempre cuidou só da ALTURA. Por isso o
// "⋯ Mais" passava batido: no celular o rótulo é escondido, sobra o
// glifo, e o padding do bloco de telas estreitas é de 3px de cada lado.
//
// Medido no Chromium a 360px, com o DOM real da barra:
//
//   ▦ Grade          62,6 x 44
//   ⋯ Mais           24,0 x 44   <- uma lasca alta e fina
//   Todos os tipos   91,0 x 44
//   Recentes         73,7 x 44
//
// Depois do `min-width`: 44 x 44 no ⋯, os vizinhos se redistribuindo
// (54,6 / 79 / 73,7) e a barra continuando a caber — `barraCabe: true`,
// `menorLargura: 44`.

// O bloco de alvos de toque existe nas duas folhas desde que a estante
// ganhou a sua — `blocosDe` explica por quê. Aqui as duas metades valem
// como uma: o navegador as aplica juntas.
const ALVOS = "@media (max-width: 559px) and (pointer: coarse)";
const partes = blocosDe(css, ALVOS);
const bloco = partes.map((p) => p.texto).join("\n");

describe("botão que vira só ícone continua alcançável com o dedo", () => {
  it("o bloco de alvos de toque existe", () => {
    expect(bloco, "o @media de alvos de toque sumiu").not.toBe("");
  });

  // O `.stats-btn` é o botão que perde o rótulo no celular — tanto o de
  // visualização quanto o "⋯ Mais". Sem largura mínima ele encolhe até o
  // tamanho do glifo.
  it("o .stats-btn tem largura mínima, não só altura", () => {
    expect(bloco).toMatch(/\.stats-btn\s*\{[^}]*min-width:\s*44px/);
  });

  it("e continua com altura mínima", () => {
    expect(bloco).toMatch(/min-height:\s*44px/);
  });

  // ---------- o que este teste NÃO consegue ver ----------
  // Largura mínima não garante alvo confortável se o padding lateral for
  // negativo ou o botão for empurrado para fora. Isso é geometria, e
  // geometria se mede no navegador — foi o que os números do cabeçalho
  // deste arquivo fizeram. Aqui fica o que dá para travar em texto: que
  // a regra existe e continua no bloco certo.
  it("as duas medidas moram no bloco de toque, e não soltas", () => {
    let restante = css;
    for (const p of partes) restante = restante.replace(p.texto, "");
    const solta = restante.match(/^\s*\.stats-btn\s*\{[^}]*min-width:\s*44px/m);
    expect(solta, "a largura mínima escapou do bloco de toque e vale no PC também").toBe(null);
  });
});

// ---------- e o que some no celular não pode levar o NOME junto ----------
// O C1 do rail achou o padrão: rótulo escondido com `display: none` ao
// lado de um ícone que não conta como texto. `display: none` some do
// leitor de tela também, então o controle fica sem nome nenhum.
//
// Varrido o resto do app atrás do mesmo caso, a barra da estante tinha
// TRÊS, todos abaixo de 560px:
//
//   `<select id="sort">`  o `<label for=sort>` é a única fonte de nome
//                         dele (sem `aria-label`, sem `title`, ao
//                         contrário do select de tipo logo acima) — e o
//                         rótulo levava `display: none`
//   botão de vista        `▦`/`≡`/`▤` são CARACTERES, não SVG: contam
//                         como texto, e o nome virava o glifo
//   botão "⋯ Mais"        o mesmo, com `⋯`
//
// Os dois botões já tinham `title` bom; o que faltava era o glifo dizer
// que é decoração, para o nome cair nele.
//
// ---------- por que o guarda é daqui, e não de um teste de componente ----------
// Em jsdom não há folha de estilo aplicada: o rótulo do `sort` está
// "visível" lá em qualquer largura, e o teste do Toolbar não teria como
// cair. Só a leitura do CSS pega.
describe("o que some no celular não leva o nome do controle junto", () => {
  // `analisarCss` e não regex: ele diz em QUAL `@media` cada regra mora.
  // Uma busca por texto acha primeiro a regra base do rótulo (a que dá
  // cor e peso, fora de qualquer media) e conclui a coisa errada — foi o
  // que aconteceu na primeira versão deste teste.
  const regras = analisarCss(css).filter((r) => r.sel === '.subbar label[for="sort"]');

  it("a regra base e a do celular existem", () => {
    expect(regras.length, "sumiu a regra do rótulo de ordenação").toBeGreaterThanOrEqual(2);
    expect(
      regras.some((r) => !r.contexto),
      "sumiu o estilo visual do rótulo"
    ).toBe(true);
    expect(
      regras.some((r) => /max-width/.test(r.contexto)),
      "sumiu a regra do celular"
    ).toBe(true);
  });

  it("no celular ele sai da tela, e não some", () => {
    const noCelular = regras.filter((r) => /max-width/.test(r.contexto));
    expect(noCelular.length).toBeGreaterThan(0);
    for (const r of noCelular) {
      const corpo = r.corpo.replace(/\/\*[\s\S]*?\*\//g, " ");
      expect(
        corpo,
        "`display: none` tira o rótulo do leitor de tela: o select fica sem nome"
      ).not.toMatch(/display:\s*none/);
      expect(corpo).toMatch(/position:\s*absolute/);
      expect(corpo).toMatch(/clip:\s*rect\(0, 0, 0, 0\)/);
    }
  });
});

// ---------- a contagem estava espremendo os controles ----------
// Fotografado no celular: a barra da estante com "Todos os tipos"
// quebrando em duas linhas dentro de uma caixa de altura fixa — e a
// segunda linha SAINDO cortada. O rótulo do filtro de tipo ficava
// ilegível na largura de celular mais comum que existe.
//
// A causa não era o select: era o vizinho. O "38 obras" é TEXTO numa
// linha de botões, sem `flex`, então fica com a largura natural (65px a
// 390) e tira esse espaço de quem divide o resto. Medido no Chromium a
// 390px: o select ficava com 95px e o texto precisa de 129.
//
// Numa linha só, ele vai a 138 e cabe. Custa 21px de altura — e a
// contagem lê igual em cima, enquanto o rótulo cortado não lia de jeito
// nenhum.
describe("na barra da estante, a contagem não disputa espaço com os controles", () => {
  const daContagem = () => analisarCss(css).filter((r) => r.sel === ".subbar > .mono");

  it("ela ocupa a linha inteira, e só no celular", () => {
    const rs = daContagem();
    expect(rs.length, "a contagem voltou para a fila dos controles").toBeGreaterThan(0);
    for (const r of rs) {
      expect(r.corpo, "sem a linha inteira ela volta a espremer o filtro de tipo").toMatch(
        /flex:[^;]*100%|flex-basis:\s*100%/
      );
      // no PC a barra tem largura de sobra e o `.spacer` já separa os
      // dois lados: forçar a quebra lá seria uma linha a mais sem motivo
      expect(r.contexto, "a quebra escapou para o PC").toMatch(/max-width/);
    }
  });

  // Sem isto o `flex-basis: 100%` manda a contagem para DEPOIS dos
  // controles — ela aparecia em cima, e passaria a aparecer embaixo.
  it("e continua acima dos controles, onde já estava", () => {
    expect(daContagem()[0].corpo).toMatch(/order:\s*-1/);
  });
});
