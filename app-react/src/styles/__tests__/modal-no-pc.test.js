import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const css = readFileSync(resolve(process.cwd(), "src/styles/index.css"), "utf8");

// ---------- o que os testes de componente NÃO conseguem ver ----------
// A gaveta "Mais detalhes" deixou de ser um `{mais && …}` no JSX: os
// campos ficam sempre no DOM e quem os esconde é o CSS. Isso tem um
// preço — em jsdom não existe layout, então TODO teste de componente
// enxerga os dezessete campos, com a gaveta aberta ou fechada. Os
// testes de `sugestoes-form`, `volumes-form` e `tag-arquivo` passariam
// verdes mesmo que a gaveta parasse de fechar no celular.
//
// Quem responde por isso é este arquivo, lendo o CSS como texto. Ele é
// grosseiro de propósito: o que precisa ficar preso não é a aparência,
// é o MECANISMO — que a regra que abre tudo tenha piso de largura, e
// que a regra base (a que o celular usa) continue fechando.
//
// Medido no Chromium, com o DOM real do ObraForm:
//
//   390px  gaveta fechada   6 de 15 campos   botão "Mais detalhes" visível
//   390px  gaveta aberta   15 de 15 campos   botão visível
//   800px  gaveta fechada   6 de 15 campos   botão visível
//  1024px  (sempre aberta) 15 de 15 campos   botão escondido, modal 706px
//  1440px  (sempre aberta) 15 de 15 campos   botão escondido, modal 706px

// Percorre as chaves de verdade e devolve uma entrada por SELETOR (a
// lista `a, b { }` vira duas), com o `@media` que estava aberto ali.
// Uma regex com `[^}]*` leria o contexto errado — é o mesmo motivo que
// está explicado no declaracao-morta.test.js.
const analisar = () => {
  const fora = [];
  const pilha = [];
  const semComentario = (s) => s.replace(/\/\*[\s\S]*?\*\//g, " ").trim();
  let i = 0;
  let inicio = 0;

  while (i < css.length) {
    if (css.startsWith("/*", i)) {
      const f = css.indexOf("*/", i);
      i = f === -1 ? css.length : f + 2;
      continue;
    }
    const c = css[i];
    if (c === "{") {
      const cabeca = semComentario(css.slice(inicio, i));
      if (cabeca.startsWith("@")) pilha.push(cabeca);
      else {
        // corpo da regra: até a chave que a fecha
        let prof = 1;
        let j = i + 1;
        for (; j < css.length && prof > 0; j++) {
          if (css[j] === "{") prof++;
          else if (css[j] === "}") prof--;
        }
        const corpo = css.slice(i + 1, j - 1);
        const contexto = pilha.filter((p) => p.startsWith("@")).join(" > ");
        for (const bruto of cabeca.split(",")) {
          const sel = bruto.replace(/\s+/g, " ").trim();
          if (sel) fora.push({ sel, contexto, corpo });
        }
        pilha.push("\0regra");
      }
      inicio = i + 1;
    } else if (c === "}") {
      pilha.pop();
      inicio = i + 1;
    } else if (c === ";") {
      inicio = i + 1;
    }
    i++;
  }
  return fora;
};

const regras = analisar();
const de = (seletor) => regras.filter((r) => r.sel === seletor);

describe("o parser deste arquivo enxerga o CSS", () => {
  it("acha regra", () => {
    expect(regras.length).toBeGreaterThan(500);
  });
});

describe("a gaveta 'Mais detalhes' continua fechando no celular", () => {
  it("a regra base esconde a gaveta", () => {
    const base = de(".mais-campos").filter((r) => !r.contexto);
    expect(base.length, "sumiu a regra que fecha a gaveta").toBe(1);
    expect(base[0].corpo).toMatch(/display:\s*none/);
  });

  it("aberta, ela some como caixa (`display: contents`)", () => {
    // `block` colocaria os campos dentro de UM item de grade no PC, e as
    // duas colunas do formulário virariam uma coluna só.
    const abertas = de(".mais-campos.aberto");
    expect(abertas.length).toBeGreaterThan(0);
    for (const r of abertas) expect(r.corpo).toMatch(/display:\s*contents/);
  });

  it("a regra que abre a gaveta sozinha tem piso de largura", () => {
    // Sem o piso, ela alcançaria o celular — e lá a gaveta é o que faz
    // dezessete campos caberem numa folha.
    const abre = de(".mais-campos").filter((r) => /display:\s*contents/.test(r.corpo));
    expect(abre.length, "a regra que abre a gaveta no PC sumiu").toBeGreaterThan(0);
    for (const r of abre) expect(r.contexto).toMatch(/min-width/);
  });

  it("o botão só é escondido acima de um piso de largura", () => {
    const esconde = de(".modal.form-obra > .btn-more");
    expect(esconde.length, "sumiu a regra que tira o botão no PC").toBeGreaterThan(0);
    for (const r of esconde) expect(r.contexto).toMatch(/min-width/);
  });
});

// ---------- e o tamanho do modal também não alcança o celular ----------
// Lá o `.modal` já é `max-width: 100%` (bloco de 559px). Se uma classe
// de tamanho escapasse para a regra base, ela passaria a disputar com
// aquilo — e a folha do celular deixaria de ocupar a largura da tela.
describe("as classes de tamanho de modal são só do PC", () => {
  for (const classe of [".modal.medio", ".modal.largo"]) {
    it(`${classe} só existe dentro de um piso de largura`, () => {
      const achadas = de(classe);
      expect(achadas.length, `${classe} não existe mais`).toBeGreaterThan(0);
      for (const r of achadas) expect(r.contexto).toMatch(/min-width/);
    });
  }

  // A grade de duas colunas do formulário é a mesma história: no
  // celular ele é (e continua sendo) uma coluna só.
  it("a grade de duas colunas do formulário também", () => {
    const grade = de(".modal.form-obra").filter((r) => /display:\s*grid/.test(r.corpo));
    expect(grade.length).toBeGreaterThan(0);
    for (const r of grade) expect(r.contexto).toMatch(/min-width/);
  });

  it("o modal padrão continua sendo 460px, sem classe nenhuma", () => {
    const base = de(".modal").filter((r) => !r.contexto && /max-width/.test(r.corpo));
    expect(base).toHaveLength(1);
    expect(base[0].corpo).toContain("460px");
  });
});
