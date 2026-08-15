import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { analisarCss } from "./analisar-css";

const css = readFileSync(resolve(process.cwd(), "src/styles/index.css"), "utf8");
const REGRAS = analisarCss(css);
const regra = (sel, filtro = () => true) => REGRAS.filter((r) => r.sel === sel).find(filtro);
const noPC = (r) => r.contexto.includes("min-width: 1000px");

// ---------- a apresentação no PC ----------
// Medido no Chromium com o DOM real da tela, nos dois temas, a 1024,
// 1440 e 2000px: a apresentação inteira desenhava 648px de tinta no meio
// do monitor, com 380px de papel vazio de cada lado a 1440px e 660px a
// 2000px. Era a tela de entrada antiga de novo — o mesmo defeito que a
// vitrine (features/auth/VitrineEntrada.jsx) existe para resolver.
//
// A causa não era falta de regra: eram quatro `max-width` mortas na
// escada do `.container`, mortas por ordem de arquivo. O
// declaracao-morta.test.js é quem guarda ESSA classe. Este arquivo
// guarda o que sobrou de pé depois do conserto.
describe("a apresentação ocupa o monitor", () => {
  // ---------- o par que não pode se separar ----------
  // A apresentação tem escada de largura própria (ela abre em duas
  // regiões; o `.container` não), então o título não pode seguir a
  // escada geral aqui: medido a 1024px, "Estanty" ficava 64px à direita
  // da manchete. Uma variável só, lida pelos DOIS, é o que impede alguém
  // de mexer numa largura e esquecer a outra — a mesma lição do
  // `--rail-reserva` (ver rail-parado.test.js).
  it("a caixa e o título leem a MESMA largura", () => {
    const caixa = regra(".apresenta-wrap", (r) => r.contexto === "");
    const titulo = regra("#apresentacao-view .masthead-inner");
    expect(caixa, "a regra da caixa sumiu").toBeTruthy();
    expect(titulo, "o título voltou a seguir a escada do `.container`").toBeTruthy();
    expect(caixa.corpo).toContain("max-width: var(--apres-larg)");
    expect(titulo.corpo).toContain("max-width: var(--apres-larg)");
  });

  // ---------- a caixa cresce em degraus, e cada um é mais largo ----------
  // Esta parte já foi um TETO cravado em 980px. O motivo era real: a
  // caixa tinha seguido a escada do `.container` (1080 / 1320) e o dono
  // reprovou olhando a tela — a 1440px o card ia a 500px e o destaque a
  // 349px, com o texto ocupando metade e o resto virando ar.
  //
  // Depois ele fotografou um monitor largo e pediu o contrário: 310px de
  // papel vazio de cada lado a 1600px. A caixa voltou a crescer, e o teto
  // saiu daqui.
  //
  // O que NÃO mudou entre as duas decisões é o que o teste seguinte
  // guarda: o card não pode esticar junto. Era ELE o defeito, não a
  // largura da caixa — e confundir os dois foi o que fez esta asserção
  // prender o número errado.
  it("a largura cresce a cada degrau, e nenhum encolhe", () => {
    const degraus = REGRAS.filter(
      (r) => r.sel === "#apresentacao-view" && /--apres-larg:/.test(r.corpo)
    );
    expect(degraus.length, "a largura da apresentação sumiu").toBeGreaterThanOrEqual(2);
    const larguras = degraus.map((r) => Number(r.corpo.match(/--apres-larg:\s*(\d+)px/)[1]));
    expect(larguras[0], "a base deixou de ser a largura de celular").toBe(680);
    // uma escada que desce é um monitor grande recebendo menos app que um
    // pequeno
    for (let i = 1; i < larguras.length; i++)
      expect(larguras[i], `o degrau ${i} não cresce: ${larguras}`).toBeGreaterThan(larguras[i - 1]);
  });

  // ---------- o card é que não pode crescer ----------
  // O defeito que o dono reprovou não era a caixa larga: era o card
  // esticado dentro dela. Com `1fr 1fr` os dois cresciam juntos, e a
  // 1440px o card chegava aos 500px em que o texto ocupa metade.
  //
  // A coluna do card virou medida FIXA justamente para separar as duas
  // coisas: a caixa pode crescer o quanto o monitor der, e o espaço novo
  // vai todo para o texto. Medido a 1600px: caixa 980 → 1180, card
  // 450 → 466 (dentro da faixa boa), manchete 40.8 → 48px.
  //
  // Quem trocar isto de volta por `1fr` traz o "meio feio" junto.
  it("no monitor largo, a coluna do card não é fração", () => {
    // Localizado pelo CONTEÚDO, e não pelo número do `@media`: o piso já
    // mudou duas vezes (1600 → 1400) e um teste que crava a largura cai
    // por uma troca que não tem nada a ver com o que ele guarda.
    const largo = REGRAS.filter(
      (r) => r.sel === ".apresenta-wrap" && /grid-template-columns:[^;]*\d+px/.test(r.corpo)
    );
    expect(largo.length, "sumiu a repartição do monitor largo").toBeGreaterThan(0);
    for (const r of largo) {
      const cols = r.corpo.match(/grid-template-columns:\s*([^;]+)/)[1];
      expect(cols, "a segunda coluna voltou a ser fração: o card estica de novo").toMatch(
        /\d+px\s*;?\s*$/
      );
      // e a primeira precisa poder encolher, senão a manchete (que é
      // `display` e não quebra em qualquer ponto) empurra o card para
      // fora da medida fixa
      expect(cols, "sem `minmax(0, …)` a manchete rouba a coluna do card").toMatch(/minmax\(\s*0/);
    }
  });

  // ---------- o respiro que o PC tinha perdido ----------
  // No celular quem afasta do cabeçalho é o `padding: 40px 0 8px` do
  // hero. No PC o hero perde esse padding — ele vira coluna, e o padding
  // empurraria só metade da linha — e a caixa não devolvia nada: o
  // primeiro card nascia colado na faixa preta do cabeçalho. Foi o que o
  // dono apontou olhando a tela ("menos colado com o header").
  //
  // Medido: 0px antes, 56px depois, de 1000px para cima, nos dois temas.
  // Abaixo de 1000px nada muda (281px a 700px, como sempre foi).
  it("os cards não nascem colados no cabeçalho", () => {
    const wrap = regra(".apresenta-wrap", noPC);
    expect(wrap, "o bloco de PC da apresentação sumiu").toBeTruthy();
    const topo = wrap.corpo.match(/padding-top:\s*(\d+)px/);
    expect(topo, "o respiro do topo sumiu: o card volta a colar no cabeçalho").toBeTruthy();
    expect(Number(topo[1])).toBeGreaterThanOrEqual(32);
  });

  // ---------- as duas regiões ----------
  // Texto e portas de um lado, o produto do outro — o arranjo que a
  // vitrine do PC já provou. Sem o `grid`, tudo volta a empilhar numa
  // coluna só e o vazio lateral volta junto.
  it("no PC o texto e o produto ficam lado a lado", () => {
    const wrap = regra(".apresenta-wrap", noPC);
    expect(wrap, "o bloco de PC da apresentação sumiu").toBeTruthy();
    expect(wrap.corpo).toContain("display: grid");
    expect(wrap.corpo).toMatch(/grid-template-columns:\s*1fr 1fr/);

    const hero = regra(".apresenta-hero", noPC);
    const exemplo = regra(".apresenta-exemplo", noPC);
    expect(hero.corpo, "o texto saiu da primeira coluna").toContain("grid-column: 1");
    expect(exemplo.corpo, "o produto saiu da segunda coluna").toContain("grid-column: 2");
    // mesma linha: em linhas diferentes eles voltam a ser um empilhamento
    expect(hero.corpo).toContain("grid-row: 1");
    expect(exemplo.corpo).toContain("grid-row: 1");
  });

  // A faixa larga: seis cartões numa coluna de meia tela voltariam a ser
  // a lista estreita que o redesenho tirou.
  it("os destaques atravessam as duas colunas", () => {
    const dest = regra(".apresenta-destaques", noPC);
    expect(dest, "a faixa dos destaques sumiu").toBeTruthy();
    expect(dest.corpo).toContain("grid-column: 1 / -1");
  });

  // Empilhados na coluna da direita: lado a lado, dentro de meia tela,
  // cada card daria ~230px, e ele foi desenhado para bem mais.
  it("os cards de exemplo empilham na coluna da direita", () => {
    const ex = regra(".apresenta-exemplo", noPC);
    expect(ex.corpo).toMatch(/grid-template-columns:\s*1fr\s*;/);
  });

  // ---------- a segunda porta não é um erro ----------
  // Vermelho e sublinhado, sozinho embaixo do botão principal, lia como
  // aviso de erro para quem ainda nem tem conta. O escopo importa: o
  // `.link-btn` cru continua vermelho, e os dois usos do AuthScreen
  // continuam como estavam.
  it('"Já tenho conta" não usa a cor de erro', () => {
    const porta = regra(".apresenta-portas .link-btn");
    expect(porta, "a regra da segunda porta sumiu").toBeTruthy();
    expect(porta.corpo).toContain("color: var(--ink)");
    expect(porta.corpo, "a segunda porta voltou a ser vermelha").not.toContain("var(--red)");
  });
});

// ---------- no monitor largo: card, frase, card ----------
// Pedido do dono olhando a tela: os dois exemplos nas pontas, a frase com
// as duas portas centralizada entre eles, e o "como funciona" embaixo.
//
// Medido no Chromium, a 1600, 1920 e 2560px:
//
//   card 466px | frase 420px | card 466px, os três em `grid-row: 1`
//
// A 1440px o arranjo de DUAS colunas continua valendo, e não é
// esquecimento: três colunas têm piso. O card quebra os selos abaixo de
// ~450px, então dois cards mais os vãos já comem 1028px — na caixa de
// 980px do arranjo de duas colunas sobrariam 0px para a frase.
describe("os exemplos vão para as pontas no monitor largo", () => {
  // O bloco é achado pela regra de três colunas, e o resto do arranjo
  // pelo `@media` DELA — em vez de cada teste repetir o número do piso.
  // Ele já mudou de 1600 para 1400 (a largura em CSS de um notebook 1920
  // com escala de 125% é 1536, então o arranjo nunca chegava a valer), e
  // cravar a largura fazia cinco testes caírem por causa disso.
  const tresColunas = REGRAS.filter(
    (r) => r.sel === ".apresenta-wrap" && /grid-template-columns:[^;]*px[^;]*px/.test(r.corpo)
  )[0];
  const doLargo = (sel) =>
    REGRAS.filter((r) => r.sel === sel).find((r) => r.contexto === tresColunas?.contexto);

  it("a caixa tem três colunas, e as das pontas são fixas", () => {
    const wrap = tresColunas;
    expect(wrap, "sumiu o arranjo do monitor largo").toBeTruthy();
    const cols = wrap.corpo
      .match(/grid-template-columns:\s*([^;]+)/)[1]
      .trim()
      .split(/\s+(?![^(]*\))/);
    expect(cols.length, `esperava três colunas, veio ${cols.join(" | ")}`).toBe(3);
    expect(cols[0], "a coluna do card virou fração: ele estica").toMatch(/^\d+px$/);
    expect(cols[2], "a coluna do card virou fração: ele estica").toMatch(/^\d+px$/);
    expect(cols[1], "o meio precisa poder encolher").toMatch(/minmax\(\s*0/);
  });

  // ---------- o `display: contents` é o que torna isto possível ----------
  // Os dois cards nascem dentro de um invólucro. Sem `contents`, eles são
  // itens DELE, e o invólucro é que seria o item da grade — os dois
  // ficariam empilhados numa coluna só, como no arranjo de duas colunas.
  it("o invólucro dos cards some para eles virarem itens da grade", () => {
    const inv = doLargo(".apresenta-exemplo");
    expect(inv, "sumiu a regra do invólucro no monitor largo").toBeTruthy();
    expect(inv.corpo, "sem `contents` os dois cards voltam para a mesma coluna").toMatch(
      /display:\s*contents/
    );
  });

  it("um card em cada ponta, na mesma linha da frase", () => {
    const primeiro = doLargo(".apresenta-exemplo > *:first-child");
    const ultimo = doLargo(".apresenta-exemplo > *:last-child");
    const hero = doLargo(".apresenta-hero");
    expect(primeiro && ultimo, "os cards não foram para as pontas").toBeTruthy();
    expect(primeiro.corpo).toMatch(/grid-column:\s*1\b/);
    expect(ultimo.corpo).toMatch(/grid-column:\s*3\b/);
    expect(hero.corpo, "a frase saiu do meio").toMatch(/grid-column:\s*2\b/);
    // mesma linha: em linhas diferentes eles voltam a empilhar
    for (const r of [primeiro, ultimo, hero]) expect(r.corpo).toMatch(/grid-row:\s*1\b/);
  });

  // O `flex-start` do arranjo de duas colunas encostava as portas à
  // esquerda — certo quando a frase é coluna lateral, errado quando ela é
  // o miolo.
  it("as duas portas ficam centralizadas com a frase", () => {
    const hero = doLargo(".apresenta-hero");
    expect(hero.corpo).toMatch(/text-align:\s*center/);
    const portas = doLargo(".apresenta-portas");
    expect(portas, "as portas continuam alinhadas à esquerda").toBeTruthy();
    expect(portas.corpo).toMatch(/align-items:\s*center/);
  });
});
