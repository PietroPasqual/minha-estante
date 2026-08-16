import { describe, it, expect } from "vitest";
import { cssDaEstante, blocosDe } from "./folhas.js";
import { analisarCss } from "./analisar-css";

// A estante mora em duas folhas; ver `folhas.js`.
const css = cssDaEstante();

// ---------- o dropdown do <select> era o do sistema ----------
// Fotografado pelo usuário no PC e no celular: "o dropdown de ⋯Mais está
// diferente dos outros". Estava — o menu do ⋯Mais é um `div` nosso, e os
// cinco `<select>` do app abriam uma lista desenhada pelo SISTEMA, que
// nenhum CSS alcançava: azul do Windows no PC, folha do Android com
// bolinhas de rádio no celular.
//
// `appearance: base-select` entrega essa lista ao CSS mantendo o
// `<select>` nativo (teclado, leitor de tela, busca por digitação).

// O guarda-chuva existe nas duas folhas: a regra do `.select-wrap` é só
// do formulário da obra e foi para a `estante.css`, as do `::picker` e
// do `.status-select` ficaram na base. Ver `blocosDe` no `folhas.js`.
const ABRE = "@supports (appearance: base-select) {";
const partes = blocosDe(css, ABRE);
const bloco = partes.map((p) => p.texto).join("\n");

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
    expect(partes.length, "o @supports do base-select sumiu").toBeGreaterThan(0);
    for (const p of partes) expect(p.fim).toBeGreaterThan(p.inicio);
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
    // Por REGEX, e não por texto exato: as duas regras são listas de
    // seletores, e a lista cresce. O `.titulo-select` entrou na do
    // `.field select` e a busca literal por "  .field select {" parou de
    // achar — o teste caiu por uma mudança que não tinha nada a ver com
    // a ordem que ele guarda.
    for (const antes of [/\n\s*\.status-select[^{,]*[,{]/, /\n\s*\.field select[^{]*\{/]) {
      const achado = css.match(antes);
      expect(achado, `${antes} sumiu`).toBeTruthy();
      // O primeiro bloco basta: se o mais adiantado já vem depois, os
      // outros vêm também.
      expect(partes[0].inicio, `${antes} vem depois do @supports e ganha dele`).toBeGreaterThan(
        achado.index
      );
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

  // ---------- e o `.select-wrap` também ganhava duas ----------
  // Mesmo caso do chip de status, e passou despercebido quando o
  // `base-select` entrou: o wrap existe para pendurar um `▾` no
  // `::after`, e o `appearance: base-select` devolveu a seta do
  // navegador ao lado dela. Apareceu ao medir o título do Perfil contra
  // os selects vizinhos — mas quem usa o wrap hoje é só a situação de
  // publicação no formulário da obra: o título do Perfil acabou com
  // `.titulo-select`, sem wrap. É por isso que esta regra pôde ir para a
  // `estante.css` e a do `.status-select` não.
  //
  // Some a do NAVEGADOR: a nossa é a única que existe em Safari e
  // Firefox, onde este bloco inteiro é ignorado.
  it("quem tem seta própria não ganha a do navegador", () => {
    expect(bloco).toMatch(/\.select-wrap select::picker-icon\s*\{\s*display:\s*none/);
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
        expect(
          partes.some((p) => de > p.inicio && de < p.fim),
          `${alvo} aparece fora de todo @supports (posição ${de})`
        ).toBe(true);
    }
  });
});

// ---------- o select do Título anda junto com os de formulário ----------
// Ele nasceu com uma classe própria e NENHUMA regra: 94x28 e
// transparente, contra 356x46 dos vizinhos. Medido no Chromium, e foi o
// que o dono fotografou no celular — "esse dropdown está diferente dos
// outros".
//
// O conserto não foi dar regra própria a ele: foi pôr a classe nas
// mesmas listas que os campos de formulário já usam. Este teste guarda
// essa decisão de forma que sobrevive a mudanças de valor — ele não
// olha número nenhum, só se os dois seletores continuam saindo da MESMA
// regra.
describe("o select do Título usa a caixa dos outros campos", () => {
  const regras = analisarCss(css);

  // Mesma linha = mesma regra: o `analisarCss` devolve uma entrada por
  // seletor, então é a linha que diz que os dois estavam na mesma lista.
  const linhasDe = (sel) => new Set(regras.filter((r) => r.sel === sel).map((r) => r.linha));

  it("toda regra de `.field select` alcança o `.titulo-select`", () => {
    const doCampo = linhasDe(".field select");
    const doTitulo = linhasDe(".titulo-select");
    expect(doCampo.size, "sumiram as regras dos selects de formulário").toBeGreaterThan(2);
    const sozinhas = [...doCampo].filter((l) => !doTitulo.has(l));
    expect(
      sozinhas,
      `o \`.titulo-select\` ficou de fora da(s) regra(s) da(s) linha(s) ${sozinhas.join(", ")} — ` +
        "é assim que ele volta a destoar dos vizinhos"
    ).toEqual([]);
  });

  // A que mais importa das cinco, e a que menos parece importar: dentro
  // do `@supports`, classe ganha de elemento. Sem o nome dele ali, o
  // `.titulo-select` fica com `appearance: none` e abre a lista NATIVA
  // enquanto todos os outros abrem a estilizada — o defeito de novo, só
  // que na lista aberta em vez da caixa fechada.
  it("e a lista aberta dele é a estilizada, não a do sistema", () => {
    const base = regras.filter((r) => r.sel === ".titulo-select" && /base-select/.test(r.corpo));
    expect(base.length, "o `.titulo-select` não pede `appearance: base-select`").toBeGreaterThan(0);
    expect(base[0].contexto).toMatch(/@supports/);
  });
});
