import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { ICONES_CONQUISTA, IconTrancada } from "../IconesConquista";
import { CONQUISTAS } from "../../lib/conquistas";

const css = readFileSync(resolve(process.cwd(), "src/styles/index.css"), "utf8");
const todos = [...Object.entries(ICONES_CONQUISTA), ["trancada", IconTrancada]];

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

// ---------- a lavagem por baixo do traço ----------
// Contorno puro fica seco: 44 desenhos vazios numa lista longa lêem como
// rascunho. Esta casa já resolveu isto uma vez, na chama do selo de
// sequência — ela tem um `.chama-corpo` preenchido por baixo do contorno,
// e é o que a faz parecer desenhada em vez de esboçada.
describe("a silhueta preenchida", () => {
  const comCorpo = Object.entries(ICONES_CONQUISTA).filter(([, Ic]) =>
    renderToStaticMarkup(<Ic />).includes('class="corpo"')
  );

  it("quase todo ícone tem uma silhueta marcada", () => {
    // "quase": um punhado é linha aberta — o elo de "Tudo à mão" são
    // dois arcos que não fecham — onde preencher inventaria um contorno
    // que não existe. O número alto é o que impede a marcação de sumir
    // dos outros sem ninguém notar.
    expect(comCorpo.length, "a marcação `corpo` sumiu dos ícones").toBeGreaterThanOrEqual(40);
  });

  // O preenchimento vem da PRÓPRIA cor do ícone. Uma cor escrita à mão
  // aqui só apareceria errada no tema que ninguém abriu — e no estado
  // travado, onde o ícone inteiro fica cinza.
  it("o preenchimento sai da cor do texto, não de uma cor fixa", () => {
    const regra = css.match(/\.achv-grid \.achv \.emo \.corpo \{([^}]*)\}/);
    expect(regra, "a regra que preenche a silhueta sumiu").not.toBeNull();
    expect(regra[1]).toContain("currentColor");
    expect(regra[1], "cor escrita à mão na lavagem").not.toMatch(/#[0-9a-f]{3}/i);
  });

  // Nenhum `fill` no próprio SVG: se o desenho trouxesse preenchimento
  // sólido, a lavagem viraria um borrão sólido e o traço sumiria dentro
  // dele.
  it("o desenho não traz preenchimento próprio", () => {
    for (const [nome, Ic] of todos) {
      const svg = renderToStaticMarkup(<Ic />);
      expect(svg, `${nome} preenche sozinho`).not.toMatch(/fill="(?!none")[^"]+"/);
    }
  });
});
