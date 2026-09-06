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
    Object.fromEntries(
      [...m[1].matchAll(/(\w[\w-]*)="([^"]*)"/g)].map((a) => [a[1], a[2]]),
    ),
  )
  .filter((r) => r.width !== "100");

describe("o ícone é uma pilha de três livros", () => {
  it("tem exatamente três barras além do fundo", () => {
    expect(barras.length).toBe(3);
  });

  it("as três começam na mesma vertical", () => {
    const xs = new Set(barras.map((b) => b.x));
    expect(
      [...xs],
      "a curta encolhe pela direita, como numa pilha real",
    ).toHaveLength(1);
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

describe("a assinatura horizontal mantém a identidade e a altura do cabeçalho", () => {
  const marca = ler("src/components/Marca.jsx");
  const bloco = (seletor) => {
    const inicio = css.indexOf(`${seletor} {`);
    expect(inicio, `${seletor} não existe`).toBeGreaterThan(-1);
    return css.slice(inicio, css.indexOf("}", inicio));
  };

  it("a pilha decorativa fica dentro da lombada junto do nome", () => {
    expect(marca).toMatch(
      /className="lombada"[\s\S]*className="marca-pilha" aria-hidden="true"/,
    );
    expect(
      marca.match(/className="marca-livro(?: marca-livro-meio)?"/g),
    ).toHaveLength(3);
    expect(marca.match(/className="tarja"/g)).toHaveLength(1);
    expect(marca.match(/Estanty/g)).toHaveLength(1);
    expect(marca).not.toMatch(/className="bar /);
  });

  it("a barra vermelha tem a mesma proporção do ícone existente", () => {
    const largura = Number(
      bloco(".masthead h1 .marca-livro-meio").match(/width:\s*([\d.]+)%/)[1],
    );
    expect(largura).toBeCloseTo(
      (Number(barras[1].width) / Number(barras[0].width)) * 100,
      2,
    );
    expect(bloco(".masthead h1 .marca-livro")).toMatch(
      /background:\s*var\(--mast-ink\)/,
    );
    expect(bloco(".masthead h1 .marca-livro-meio")).toMatch(
      /background:\s*var\(--red\)/,
    );
  });

  it("o símbolo não herda a antiga regra que escondia a pilha no app", () => {
    expect(bloco(".masthead h1 .marca-pilha")).toMatch(/display:\s*grid/);
    expect(css).not.toContain("#app-view .masthead h1 .bar");
    expect(css).not.toMatch(
      /[^{}]*marca-(?:pilha|livro)[^{]*\{[^}]*display:\s*none/,
    );
  });

  it("o multiplicador da altura da marca é a soma do que o h1 declara", () => {
    const mult = Number(
      css.match(
        /--marca-altura:\s*calc\(var\(--txt-marca\)\s*\*\s*([\d.]+)\)/,
      )?.[1],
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
});
