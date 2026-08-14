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

  // ---------- a caixa cresce uma vez, e PARA ----------
  // Ela seguiu a escada do `.container` (1080 / 1320) por uma versão, e o
  // dono reprovou olhando a tela. Alargar não adensou o conteúdo: a
  // 1440px o card ia a 500px e o destaque a 349px, com o texto ocupando
  // metade e o resto virando ar dentro da borda. Em 980px fixos o card
  // fica em 466px e o destaque em 316px — as medidas em que o texto
  // preenche a caixa.
  //
  // O teto é a parte que importa guardar: quem for "recuperar o vazio"
  // de um monitor grande vai querer subir esse número de novo, e é isso
  // que traz a tela esticada de volta.
  it("a largura cresce uma vez e para em 980px", () => {
    const degraus = REGRAS.filter(
      (r) => r.sel === "#apresentacao-view" && /--apres-larg:/.test(r.corpo)
    );
    expect(degraus.length, "a largura da apresentação sumiu").toBeGreaterThanOrEqual(2);
    const larguras = degraus.map((r) => Number(r.corpo.match(/--apres-larg:\s*(\d+)px/)[1]));
    expect(larguras[0], "a base deixou de ser a largura de celular").toBe(680);
    // cada degrau é mais largo que o anterior: uma escada que desce é
    // um monitor grande recebendo menos app que um pequeno
    for (let i = 1; i < larguras.length; i++)
      expect(larguras[i], `o degrau ${i} não cresce: ${larguras}`).toBeGreaterThan(larguras[i - 1]);
    expect(Math.max(...larguras), "a apresentação voltou a esticar num monitor grande").toBe(980);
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
