import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const css = readFileSync(resolve(process.cwd(), "src/styles/index.css"), "utf8");

// ---------- o dropdown do <select> era o do sistema ----------
// Fotografado pelo usuário no PC e no celular: "o dropdown de ⋯Mais está
// diferente dos outros". Estava — o menu do ⋯Mais é um `div` nosso, e os
// cinco `<select>` do app abriam uma lista desenhada pelo SISTEMA, que
// nenhum CSS alcançava: azul do Windows no PC, folha do Android com
// bolinhas de rádio no celular.
//
// `appearance: base-select` entrega essa lista ao CSS mantendo o
// `<select>` nativo (teclado, leitor de tela, busca por digitação).

const ABRE = "@supports (appearance: base-select) {";
const inicio = css.indexOf(ABRE);
// varredura de chaves: `[^}]*` pararia na primeira `}` de dentro
const fim = (() => {
  let d = 0;
  for (let i = inicio + ABRE.length - 1; i < css.length; i++) {
    if (css[i] === "{") d++;
    else if (css[i] === "}" && --d === 0) return i;
  }
  return -1;
})();
const bloco = css.slice(inicio, fim);

const declaracoes = (corpo) =>
  Object.fromEntries(
    corpo
      .split(";")
      .map((l) => l.trim().split(/:(.+)/))
      .filter((p) => p.length > 1 && !p[0].includes("{"))
      .map(([k, v]) => [k.trim(), v.trim()])
  );

// Junta TODAS as regras do seletor, e não só a primeira: `::picker(select)`
// aparece duas vezes de propósito — uma na lista que liga o `base-select`,
// outra com o desenho. Pegar só a primeira lia o corpo errado (foi o que
// este teste fez na primeira versão, e acusou `background: undefined`).
const regra = (fonte, seletor) => {
  let i = -1;
  const tudo = {};
  while ((i = fonte.indexOf(seletor, i + 1)) !== -1)
    Object.assign(tudo, declaracoes(fonte.slice(i + seletor.length, fonte.indexOf("}", i))));
  expect(Object.keys(tudo).length, `${seletor} sumiu`).toBeGreaterThan(0);
  return tudo;
};

// Comentário citando um seletor não é regra. Sem tirar os comentários, a
// varredura de vazamento acusava a própria explicação escrita no CSS.
const semComentarios = css.replace(/\/\*[\s\S]*?\*\//g, (c) => " ".repeat(c.length));

describe("a lista do <select> imita o menu do app", () => {
  it("o bloco existe e é guardado por @supports", () => {
    expect(inicio, "o @supports do base-select sumiu").toBeGreaterThan(-1);
    expect(fim).toBeGreaterThan(inicio);
  });

  // As duas classes já pediam `appearance: none`. Elemento perde de
  // classe, então sem citá-las nominalmente elas ficariam de fora — e o
  // chip de status do card é justamente um dos dois que a foto pegou.
  it("as classes que já pediam appearance: none entram junto", () => {
    for (const alvo of ["select,", ".status-select,", ".field select,", "::picker(select) {"])
      expect(bloco, `${alvo} ficou de fora do base-select`).toContain(alvo);
  });

  // ---------- o defeito que a medição pegou ----------
  // Na primeira versão o bloco ficava lá em cima, junto do `.menu-lista`.
  // `.status-select { appearance: none }` mora mais abaixo, mesma
  // especificidade — e em empate quem vence é o de baixo. Resultado
  // medido no Chromium: `appearance: "none"`, o chip de status seguia com
  // a lista do sistema, exatamente onde a foto o pegou.
  it("o bloco vem DEPOIS das regras que precisa vencer", () => {
    for (const antes of [".status-select {", "  .field select {"]) {
      const i = css.indexOf(antes);
      expect(i, `${antes} sumiu`).toBeGreaterThan(-1);
      expect(inicio, `${antes} vem depois do @supports e ganha dele`).toBeGreaterThan(i);
    }
  });

  // O ponto do conserto é PARECER com o menu. Se um dos dois mudar de
  // desenho sozinho, a queixa volta — então os números são comparados,
  // não copiados de olho.
  it("o picker usa os mesmos números do .menu-lista", () => {
    const menu = regra(css, ".menu-lista {");
    const picker = regra(bloco, "::picker(select) {");
    for (const chave of ["background", "border", "border-radius", "box-shadow", "padding"])
      expect(picker[chave], `${chave} do picker saiu de sincronia com o .menu-lista`).toBe(
        menu[chave]
      );
  });

  // Sem isto a lista abre sem dizer qual é o valor de agora — e num filtro
  // de sete tipos, ou num status de quatro, isso é o principal que ela
  // tem a informar. Marcado como o `.tagchip.on` da barra: bloco cheio de
  // tinta. Um mutante que apagava a regra inteira passava por todos os
  // outros testes deste arquivo.
  it("a lista marca o valor escolhido", () => {
    const marcada = regra(bloco, "option:checked {");
    expect(marcada.background, "o valor de agora deixou de ser marcado").toBe("var(--ink)");
    expect(marcada.color).toBe("var(--paper)");
  });

  // O chip de status desenha a seta dele no `.status-wrap::after` (branca,
  // sobre a cor cheia do status). Sem esconder a do navegador, seriam duas.
  it("o chip de status não ganha uma segunda seta", () => {
    expect(bloco).toMatch(/\.status-select::picker-icon\s*\{\s*display:\s*none/);
  });

  // ---------- nada disso pode vazar do @supports ----------
  // Onde não há suporte (Safari e Firefox, hoje) a lista nativa continua.
  // Uma regra de `option` solta do lado de fora não seria ignorada por
  // eles — `padding` e `display: flex` numa `<option>` nativa estragam a
  // lista do sistema em vez de estilizá-la. O guarda-chuva é o que separa
  // "fica bonito onde dá" de "quebra onde não dá".
  it("as regras do picker moram todas dentro do @supports", () => {
    for (const alvo of ["::picker(select)", "::picker-icon", "::checkmark", "option:checked"]) {
      let de = -1;
      while ((de = semComentarios.indexOf(alvo, de + 1)) !== -1)
        expect(de > inicio && de < fim, `${alvo} aparece fora do @supports (posição ${de})`).toBe(
          true
        );
    }
  });
});
