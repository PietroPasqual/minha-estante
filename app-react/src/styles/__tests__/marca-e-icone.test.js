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

  it("a barra curta do topo tem a mesma proporção da curta do ícone", () => {
    const proporcao = Number(barras[1].width) / Number(barras[0].width);
    const m = bloco(".masthead h1 .bar-curta").match(/width:\s*([\d.]+)%/);
    expect(m, "a `.bar-curta` precisa de uma largura em %").toBeTruthy();
    // Uma casa de tolerância: 50/64 é 78,125%, e escrever 78% é a mesma
    // decisão. Trocar por 60% no ícone e esquecer daqui, não.
    expect(Number(m[1]) / 100).toBeCloseTo(proporcao, 2);
  });

  it("a curta é a vermelha aqui também, e as cheias são as claras", () => {
    expect(bloco(".masthead h1 .bar-curta")).toMatch(/background:\s*var\(--red\)/);
    expect(bloco(".masthead h1 .bar")).toMatch(/background:\s*var\(--mast-ink\)/);
  });

  // ---------- a armadilha que este arquivo existe para pegar ----------
  // A pilha só fica alinhada porque a coluna estica as barras até a
  // largura da lombada. Margem automática no eixo cruzado CANCELA o
  // esticão — a barra colapsa para largura zero e some, sem erro nenhum
  // no console. Era exatamente o que a regra do `#auth-view` fazia, e
  // ela passava despercebida porque só valia numa tela.
  it("a coluna estica as barras, e ninguém as centraliza por margem", () => {
    expect(bloco(".masthead h1")).toMatch(/align-items:\s*stretch/);
    const auto = css.match(/\.masthead h1 \.bar[^{]*\{[^}]*margin-(left|right):\s*auto/);
    expect(auto, "margem automática aqui zera a largura da barra").toBeNull();
  });
});
