import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const ler = (p) => readFileSync(resolve(process.cwd(), p), "utf8");
const css = ler("src/styles/index.css");
const svg = ler("public/icone.svg");

// ---------- o ícone e o cabeçalho são o mesmo objeto ----------
// Eram duas marcas. O ícone da tela inicial era um "E" de retângulos; o
// topo do app era o nome com uma régua vermelha de 108px embaixo. Nada
// no repositório dizia que as duas coisas tinham a ver uma com a outra,
// e o resultado aparecia na aba do navegador: o favicon ao lado do
// título, sem parentesco nenhum.
//
// Agora as duas desenham a mesma pilha — três livros deitados, o do meio
// mais curto e vermelho. Este arquivo é o que impede de voltarem a
// divergir, e ele confere a RELAÇÃO, não os números: mexer no ícone sem
// mexer no cabeçalho (ou o contrário) derruba o teste, e mudar os dois
// juntos passa.
//
// É a mesma lição que `--rail-reserva`, `--apres-larg` e `--vao-topo` já
// deixaram: medida que descreve outro elemento envelhece calada.

// As barras do ícone, na ordem em que aparecem no arquivo. O primeiro
// `rect` é o fundo (100x100) e fica de fora.
const barras = [...svg.matchAll(/<rect\s+([^>]*?)\/>/g)]
  .map((m) =>
    Object.fromEntries([...m[1].matchAll(/(\w[\w-]*)="([^"]*)"/g)].map((a) => [a[1], a[2]]))
  )
  .filter((r) => r.width !== "100");

describe("o ícone é uma pilha de três livros", () => {
  it("tem exatamente três barras além do fundo", () => {
    expect(barras.length).toBe(3);
  });

  it("as três começam na mesma vertical", () => {
    const xs = new Set(barras.map((b) => b.x));
    expect([...xs], "a curta encolhe pela direita, como numa pilha real").toHaveLength(1);
  });

  it("a do meio é a curta, e é a única vermelha", () => {
    const larg = barras.map((b) => Number(b.width));
    expect(larg[1]).toBeLessThan(larg[0]);
    expect(larg[1]).toBeLessThan(larg[2]);
    expect(larg[0]).toBe(larg[2]);
    const vermelhas = barras.filter((b) => b.fill.toUpperCase() === "#E23B2E");
    expect(vermelhas).toHaveLength(1);
    expect(barras.indexOf(vermelhas[0])).toBe(1);
  });
});

describe("o cabeçalho repete a mesma pilha", () => {
  const bloco = (seletor) => {
    const m = css.match(new RegExp(`\\${seletor}\\s*\\{([^}]*)\\}`));
    expect(m, `${seletor} não existe mais no index.css`).toBeTruthy();
    return m[1];
  };
  const largura = (seletor) => {
    const m = bloco(seletor).match(/width:\s*([\d.]+)%/);
    expect(m, `${seletor} precisa de uma largura em %`).toBeTruthy();
    return Number(m[1]);
  };
  const recuo = (seletor) => {
    const m = bloco(seletor).match(/margin-left:\s*([\d.]+)em/);
    expect(m, `${seletor} precisa de um recuo em em`).toBeTruthy();
    return Number(m[1]);
  };

  it("são três, e as cores vêm do ícone na mesma ordem", () => {
    // A lombada é a primeira barra: ela carrega o nome, então o creme é
    // o contorno em vez do preenchimento.
    expect(bloco(".masthead h1 .lombada")).toMatch(/border:[^;]*var\(--mast-ink\)/);
    expect(bloco(".masthead h1 .bar-meio")).toMatch(/background:\s*var\(--red\)/);
    expect(bloco(".masthead h1 .bar")).toMatch(/background:\s*var\(--mast-ink\)/);
    // E o vermelho é o do MEIO nos dois, que é o que impede a marca de
    // virar um bloco vermelho.
    expect(barras.findIndex((b) => b.fill.toUpperCase() === "#E23B2E")).toBe(1);
  });

  // ---------- o que o cabeçalho NÃO copia do ícone ----------
  // No ícone as três barras começam na mesma vertical. Aqui elas
  // afunilam — cada uma mais estreita e mais recuada que a de cima —
  // porque uma pilha de mesa não fica alinhada pela esquerda, e porque
  // alinhado lia como três réguas empilhadas. A troca foi olhada na
  // tela e é deliberada; este teste passou a guardar o funil no lugar
  // do alinhamento, e não a afrouxar a regra antiga.
  it("afunila: cada livro é mais estreito que o de cima", () => {
    expect(largura(".masthead h1 .bar-meio")).toBeLessThan(100);
    expect(largura(".masthead h1 .bar-fim")).toBeLessThan(largura(".masthead h1 .bar-meio"));
  });

  it("e mais recuado, senão vira um triângulo encostado na margem", () => {
    expect(recuo(".masthead h1 .bar-fim")).toBeGreaterThan(recuo(".masthead h1 .bar-meio"));
  });

  // ---------- dentro do app, a marca é só a lombada ----------
  // As barras somem no `#app-view` em QUALQUER largura, e a regra tem de
  // viver fora de `@media`. Ela nasceu dentro de dois breakpoints de
  // celular, e o defeito que isso produziu apareceu numa foto do monitor:
  // a pilha inteira empurrava a primeira obra da estante para fora da
  // primeira dobra, e só no PC, porque só ali a regra não valia.
  it("as barras somem no app, em largura nenhuma sobra", () => {
    const alvo = "#app-view .masthead h1 .bar";
    const i = css.indexOf(alvo);
    expect(i, `${alvo} não existe mais`).toBeGreaterThan(-1);
    expect(css.slice(i, i + 200)).toMatch(/display:\s*none/);
    // Uma regra, um lugar: três cópias em três breakpoints é como ela
    // divergiu da primeira vez.
    expect(css.split(alvo).length - 1).toBe(1);
  });

  it("e a regra não mora dentro de nenhum `@media`", () => {
    // Profundidade de chaves até o seletor: se for maior que zero, ela
    // está aninhada em algum bloco — e um bloco, aqui, é sempre uma faixa
    // de largura. Aí ela volta a valer só numa tela.
    //
    // Os comentários saem antes da contagem: este arquivo tem chaves
    // dentro de comentário (trechos de código citados), e sem tirá-las a
    // conta erra e o teste passa a acusar o que não existe.
    const semComentarios = css.replace(/\/\*[\s\S]*?\*\//g, "");
    const antes = semComentarios.slice(0, semComentarios.indexOf("#app-view .masthead h1 .bar"));
    const profundidade = (antes.match(/\{/g) || []).length - (antes.match(/\}/g) || []).length;
    expect(profundidade, "a regra está dentro de um bloco `@media`").toBe(0);
  });

  // ---------- o corte do cabeçalho preso conhece a altura da marca ----------
  // `--mast-acima` diz quanto do cabeçalho sobe e sai ao rolar. Ele já
  // esteve em 122px e em 110px, sempre escrito à mão, e envelheceu as
  // duas vezes — a última delas deixando 8px da caixa do título espiando
  // no alto da janela, que foi o que o dono viu na tela.
  //
  // Hoje ele é derivado da altura da marca, e essa altura é o tamanho da
  // fonte vezes `1.42`. O multiplicador não pode ser um número solto: ele
  // é a soma do que a própria `.masthead h1` declara, em `em`. Este teste
  // refaz a soma a partir do CSS e compara — mexer no `line-height`, no
  // respiro ou na borda da lombada sem refazer a conta derruba aqui.
  //
  // (Em `em` de verdade não dá: fora do `h1`, `em` resolveria contra a
  // fonte do `:root`, que é outra.)
  it("o multiplicador da altura da marca é a soma do que o h1 declara", () => {
    const mult = Number(
      css.match(/--marca-altura:\s*calc\(var\(--txt-marca\)\s*\*\s*([\d.]+)\)/)?.[1]
    );
    expect(mult, "sumiu o `--marca-altura` derivado").toBeGreaterThan(0);

    const h1 = bloco(".masthead h1");
    const lomb = bloco(".masthead h1 .lombada");
    const linha = Number(h1.match(/line-height:\s*([\d.]+)/)[1]);
    // `padding: cima lados baixo`
    const pad = lomb.match(/padding:\s*([\d.]+)em\s+[\d.]+em\s+([\d.]+)em/);
    const borda = Number(lomb.match(/border:\s*([\d.]+)em/)[1]);
    const soma = linha + Number(pad[1]) + Number(pad[2]) + borda * 2;

    expect(mult).toBeCloseTo(soma, 2);
  });

  // ---------- a armadilha que este arquivo existe para pegar ----------
  // Margem automática aqui centralizaria as barras e apagaria o funil —
  // e antes das larguras explícitas ela fazia pior: no eixo cruzado de
  // um `stretch`, `margin: auto` cancela o esticão e a barra colapsa
  // para largura zero, sem erro nenhum no console. Era exatamente o que
  // a regra do `#auth-view` fazia, e passava despercebida porque só
  // valia numa tela.
  it("ninguém centraliza as barras por margem", () => {
    const auto = css.match(/\.masthead h1 \.bar[^{]*\{[^}]*margin-(left|right):\s*auto/);
    expect(auto, "margem automática aqui apaga o funil").toBeNull();
  });
});
