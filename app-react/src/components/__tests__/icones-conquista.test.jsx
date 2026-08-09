import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ICONES_CONQUISTA, IconTrancada } from "../IconesConquista";
import { CONQUISTAS } from "../../lib/conquistas";

// ---------- os emoji viraram traçado ----------
// O problema não era o tamanho, era a MISTURA: 📖 é chapado, 🏆 é
// lustroso, 🐉 é 3D — três famílias de desenho lado a lado, cada uma
// renderizada de um jeito diferente em cada aparelho. Esta casa já tinha
// decidido isso uma vez, no cadeado do seletor de status.
//
// A chave do mapa é o NOME da conquista. Renomear uma sem trazer o
// desenho junto é o jeito silencioso de quebrar isto — daí os dois
// testes de cobertura abaixo, um para cada lado da conta.
describe("todas as conquistas têm desenho", () => {
  it("nenhuma ficou sem ícone", () => {
    const sem = CONQUISTAS.filter((c) => !ICONES_CONQUISTA[c.nome]).map((c) => c.nome);
    expect(sem, "conquista sem ícone: o cartão sairia vazio").toEqual([]);
  });

  // O outro lado: um ícone órfão é desenho que ninguém vê, e quase
  // sempre significa que uma conquista foi renomeada.
  it("nenhum ícone sobrou sem dono", () => {
    const nomes = new Set(CONQUISTAS.map((c) => c.nome));
    const orfaos = Object.keys(ICONES_CONQUISTA).filter((k) => !nomes.has(k));
    expect(orfaos, "ícone sem conquista correspondente").toEqual([]);
  });

  it("são 44, como as conquistas", () => {
    expect(Object.keys(ICONES_CONQUISTA)).toHaveLength(CONQUISTAS.length);
  });
});

// ---------- e todos falam a mesma língua ----------
// Herdar a cor do texto é o que faz um ícone só servir aos dois temas e
// ao estado travado sem regra de cor nenhuma. Um `fill` fixo ou uma cor
// escrita à mão quebraria isso — e só apareceria no tema que ninguém
// testou.
describe("o traçado é o mesmo em todos", () => {
  const todos = [...Object.entries(ICONES_CONQUISTA), ["trancada", IconTrancada]];

  it("desenha algo de verdade", () => {
    expect(todos.length, "a varredura não achou ícone nenhum").toBeGreaterThan(40);
    for (const [nome, Ic] of todos) {
      const svg = renderToStaticMarkup(<Ic />);
      expect(svg.length, `${nome} veio vazio`).toBeGreaterThan(80);
    }
  });

  it("todos herdam a cor do texto", () => {
    for (const [nome, Ic] of todos) {
      const svg = renderToStaticMarkup(<Ic />);
      expect(svg, `${nome} não herda a cor`).toContain('stroke="currentColor"');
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
