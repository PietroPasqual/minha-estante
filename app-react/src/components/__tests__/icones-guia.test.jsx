import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ICONE_GUIA } from "../IconesGuia";
import { GUIA } from "../../lib/guia";

// ---------- mesma disciplina do ICONES_CONQUISTA ----------
// A chave é o NOME do verbete do Guia, não a posição na lista. Um
// verbete renomeado sem trazer o ícone junto vira `undefined` na tela —
// React não erra, só não desenha nada, e ninguém nota até olhar o
// aparelho. Os dois testes de cobertura abaixo pegam os dois lados: o
// verbete sem ícone, e o ícone que sobrou de um nome que já mudou.
describe("todo verbete do Guia tem ícone", () => {
  it("nenhum verbete ficou sem ícone", () => {
    const sem = GUIA.filter((g) => !ICONE_GUIA[g.nome]).map((g) => g.nome);
    expect(sem, "verbete sem ícone: a apresentação e o Guia saem com o espaço vazio").toEqual([]);
  });

  it("nenhum ícone sobrou sem dono", () => {
    const nomes = new Set(GUIA.map((g) => g.nome));
    const orfaos = Object.keys(ICONE_GUIA).filter((k) => !nomes.has(k));
    expect(orfaos, "ícone sem verbete correspondente — quase sempre um nome renomeado").toEqual([]);
  });

  it("são tantos quantos os verbetes do Guia", () => {
    expect(Object.keys(ICONE_GUIA)).toHaveLength(GUIA.length);
  });
});

// ---------- e falam a mesma língua dos outros ícones do app ----------
// Mesmo padrão de components/Icons.jsx: 24x24, currentColor, 2.2 de
// espessura. Sem isso o ícone não herda a cor do texto e trava num tom
// só, errado num dos dois temas.
describe("o traçado é o mesmo dos demais ícones do app", () => {
  const todos = Object.entries(ICONE_GUIA);

  it("desenha algo de verdade", () => {
    for (const [nome, Ic] of todos) {
      const svg = renderToStaticMarkup(<Ic />);
      expect(svg.length, `${nome} veio vazio`).toBeGreaterThan(60);
    }
  });

  it("todos herdam a cor do texto, nenhuma cor escrita à mão", () => {
    for (const [nome, Ic] of todos) {
      const svg = renderToStaticMarkup(<Ic />);
      expect(svg, `${nome} não herda a cor`).toContain('stroke="currentColor"');
      // fill="currentColor" é permitido (o mesmo truque do IconDado, já
      // usado em Icons.jsx); só a cor FIXA em hexadecimal é o defeito.
      expect(svg, `${nome} tem cor escrita à mão`).not.toMatch(/(stroke|fill)="#[0-9a-f]/i);
    }
  });

  it("todos usam a mesma espessura e o mesmo quadro", () => {
    for (const [nome, Ic] of todos) {
      const svg = renderToStaticMarkup(<Ic />);
      expect(svg, `${nome} fora do padrão`).toContain('viewBox="0 0 24 24"');
      expect(svg, `${nome} com espessura diferente`).toContain('stroke-width="2.2"');
    }
  });
});
