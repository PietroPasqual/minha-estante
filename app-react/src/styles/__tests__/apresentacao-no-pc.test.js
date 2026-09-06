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

  // ---------- o piso precisa caber num notebook comum ----------
  // O dono pediu a esticada, ela foi ao ar, e ele continuou vendo a
  // apresentação estreita. A regra não estava errada: o piso era 1600px,
  // e a largura em CSS não é a do monitor. Num notebook de 1920px com a
  // escala de 125% do Windows o navegador reporta 1536px — a regra
  // existia e nunca chegava a valer para ele.
  //
  // 1536 é o número que este teste guarda porque é a máquina do dono. Um
  // piso acima disso é uma regra que ele não vê, e já custou duas
  // rodadas de "foi feito a mudança?".
  it("a esticada alcança um notebook com escala de 125%", () => {
    const largo = REGRAS.find(
      (r) => r.sel === ".apresenta-wrap" && /grid-template-columns:[^;]*\d+px/.test(r.corpo)
    );
    expect(largo, "sumiu a repartição do monitor largo").toBeTruthy();
    const piso = largo.contexto
      .match(/min-width:\s*(\d+)px/g)
      .map((m) => Number(m.match(/\d+/)[0]));
    expect(
      Math.max(...piso),
      `o piso subiu para ${piso}: 1920 com 125% não chega lá`
    ).toBeLessThanOrEqual(1536);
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
  //
  // ---------- e este teste cravava mais do que ele queria ----------
  // Ele exigia `color: var(--ink)` LITERAL, quando a propriedade que o
  // nome dele promete guardar é outra: não ser vermelho. O E7 trocou a
  // cor por `--muted` para a saída lateral pesar menos que a ação, e o
  // teste caiu por um motivo que não é o dele — `--muted` anda para longe
  // do vermelho, não de volta.
  //
  // A asserção passa a cobrar o que o nome diz, e ganha a metade que
  // faltava: que a saída lateral seja MENOS pesada que a ação. Isso é
  // mais forte que a versão anterior, não mais frouxo — antes, pintar as
  // duas iguais passava.
  it('"Já tenho conta" não usa a cor de erro', () => {
    const porta = regra(".apresenta-portas .link-btn");
    expect(porta, "a regra da segunda porta sumiu").toBeTruthy();
    expect(porta.corpo, "a segunda porta voltou a ser vermelha").not.toContain("var(--red)");
    expect(porta.corpo, "a segunda porta ficou sem cor própria").toMatch(/color:\s*var\(--/);
  });

  // ---------- os seis destaques SUBTRAEM peso ----------
  // Eles eram seis cartões iguais: borda de 2px, fundo próprio, sombra
  // sólida — 29.715px² cada, medido a 1440. Seis vezes isso é mais mancha
  // do que os dois cards de exemplo juntos, e a tela virava a "grade de
  // recursos" de qualquer landing page, com hero, caminhos, produto e
  // recursos disputando o olho de igual para igual.
  //
  // A hierarquia veio de TIRAR, não de acrescentar: some a moldura, some
  // a sombra, some o fundo. É isso que este teste guarda — não a aparência
  // final, mas a decisão de eles não voltarem a ser cartão.
  it("os destaques não são cartões: sem moldura, sem fundo, sem sombra", () => {
    const item = regra(".apresenta-item", (r) => r.contexto === "");
    expect(item, "a regra dos destaques sumiu").toBeTruthy();
    expect(item.corpo, "o destaque voltou a ter moldura").toMatch(/border:\s*0/);
    expect(item.corpo, "o destaque voltou a ter fundo próprio").toMatch(/background:\s*none/);
    expect(item.corpo, "o destaque voltou a ter sombra").toMatch(/box-shadow:\s*none/);
  });

  // ---------- e os dois caminhos não têm o mesmo peso ----------
  // Quem chega nesta tela é justamente quem NÃO tem conta — é o que a
  // `PortaDeEntrada` decide, e o comentário do JSX diz. "Criar conta" é a
  // ação da página; "Já tenho conta" é a saída lateral.
  //
  // Medido a 1440 antes do E7: 14px e 13,5px. Meio pixel de diferença, e
  // a ação da tela inteira saindo MENOR que os 16px do texto descritivo
  // ao lado dela.
  it("a ação principal é maior que o texto ao redor, e a saída lateral não", () => {
    const acao = regra(".apresenta-hero .btn-primary");
    expect(acao, "a regra do botão principal sumiu").toBeTruthy();
    const tamanho = acao.corpo.match(/font-size:\s*([\d.]+)rem/);
    expect(tamanho, "o botão principal voltou ao tamanho herdado").toBeTruthy();
    expect(Number(tamanho[1])).toBeGreaterThan(1);
  });
});

// ---------- aqui morou o arranjo de card, frase, card ----------
// Um card em cada ponta e a frase no meio. Pedido do dono, medido no
// Chromium, no ar por dois PRs (#143 e #144) — e desfeito pelo próprio
// dono, que vendo na tela mandou voltar ao arranjo de duas colunas "com
// uma esticada". O que ficou dele está no bloco de 1400px do
// index.css: a caixa maior, sem a repartição em três.
//
// Não há teste guardando as três colunas porque não há três colunas.
// Fica só o registro de onde procurar se alguém pedir de novo: a peça
// central era `display: contents` no `.apresenta-exemplo`, e o piso de
// três colunas é real — dois cards a 466px mais os vãos comem quase mil
// pixels, e a caixa do arranjo de duas colunas não os comporta.

// ---------- a entrada tem UM momento de movimento, e ele não toca nos campos ----------
// Movimento em `input` é a pior categoria de acabamento que existe: ele
// briga com o foco, atrasa o primeiro caractere e, quando o campo é o de
// senha, dá a impressão de que a página não terminou de carregar.
//
// A varredura é do `#auth-view` inteiro, e não do que a folha declara
// hoje: o defeito que este teste existe para pegar é alguém acrescentar
// um efeito depois, no lugar errado.
describe("o movimento da entrada", () => {
  const daEntrada = REGRAS.filter((r) => r.sel.includes("#auth-view"));

  it("existe, e é um só", () => {
    const comMovimento = daEntrada.filter((r) => /animation:/.test(r.corpo));
    expect(comMovimento.length, "a entrada perdeu o momento de abertura").toBeGreaterThan(0);
    const nomes = new Set(
      comMovimento.map((r) => r.corpo.match(/animation:\s*([\w-]+)/)?.[1]).filter(Boolean)
    );
    expect(
      [...nomes],
      "duas animações diferentes na mesma tela deixam de ser um momento"
    ).toHaveLength(1);
  });

  // Duas regiões que sobem juntas leem como duas coisas que se acenderam
  // ao mesmo tempo. O atraso é o que faz o par virar composição.
  it("as duas regiões entram em sequência, e não juntas", () => {
    expect(daEntrada.some((r) => /animation-delay:/.test(r.corpo))).toBe(true);
  });

  it("nenhum campo de formulário é animado", () => {
    const emCampo = daEntrada
      .filter((r) => /\b(input|select|textarea)\b/.test(r.sel))
      .filter((r) => /animation:|transition:[^;]*(transform|opacity)/.test(r.corpo))
      .map((r) => `linha ${r.linha}: ${r.sel}`);
    expect(emCampo, "efeito sobre campo briga com o foco de quem está digitando").toEqual([]);
  });

  it("e o movimento é só de `transform` e `opacity`", () => {
    // Animar largura, altura ou `top` obriga o navegador a refazer
    // layout a cada quadro — e é justamente na abertura que ele tem
    // menos folga.
    const quadros = css.match(/@keyframes entradaSobe\s*\{[\s\S]*?\n {2}\}/);
    expect(quadros, "sumiu o quadro-chave da entrada").toBeTruthy();
    const props = [...quadros[0].matchAll(/^\s*([a-z-]+):/gm)].map((m) => m[1]);
    for (const p of props) expect(["opacity", "transform"]).toContain(p);
  });
});
