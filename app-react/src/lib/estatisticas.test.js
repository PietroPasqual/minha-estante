import { describe, it, expect } from "vitest";
import {
  notasDe,
  histogramaDeNotas,
  mediaEDesvio,
  fraseDeNotas,
  contraAmigos,
  faltamParaDesvio,
  MINIMO_NOTAS,
} from "./estatisticas";

const com = (...notas) => notas.map((rating, i) => ({ id: String(i), name: `Obra ${i}`, rating }));

describe("o que conta como nota", () => {
  it("pega só as avaliadas", () => {
    expect(notasDe(com(8, 10, 6))).toEqual([8, 10, 6]);
  });

  // Zero não é "nota zero", é "não avaliei" — o app nunca grava zero
  // como avaliação. Contá-lo derrubaria a média de quem tem meia estante
  // sem nota.
  it("zero é ausência de nota, não nota baixa", () => {
    expect(notasDe(com(8, 0, 10))).toEqual([8, 10]);
    expect(mediaEDesvio(com(8, 0, 10)).media).toBe(9);
  });

  it("nulo, ausente e lixo não entram", () => {
    expect(notasDe([{ rating: null }, {}, { rating: "ótimo" }, { rating: 7 }])).toEqual([7]);
  });

  it("nota acima da escala é aparada, não descartada", () => {
    expect(notasDe(com(99))).toEqual([10]);
  });

  it("lista vazia ou ausente não quebra", () => {
    expect(notasDe([])).toEqual([]);
    expect(notasDe(null)).toEqual([]);
  });
});

describe("o histograma", () => {
  it("são dez faixas, de 1 a 10, mesmo as vazias", () => {
    const h = histogramaDeNotas(com(9));
    expect(h.barras).toHaveLength(10);
    expect(h.barras.map((b) => b.nota)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(h.barras[8].n).toBe(1);
  });

  // O gráfico existe para mostrar o formato, e um buraco no meio faz
  // parte do formato. Devolver só as faixas usadas esconderia justamente
  // isso.
  it("faixa sem nota nenhuma continua na lista, com zero", () => {
    const h = histogramaDeNotas(com(10, 10));
    expect(h.barras[0].n).toBe(0);
    expect(h.barras[9].n).toBe(2);
  });

  // A importação do AniList traz decimal (9.5 na escala de 0-10). Sem
  // arredondar, essas obras cairiam fora de todas as faixas e sumiriam
  // do gráfico sem deixar rastro.
  it("nota quebrada cai na faixa mais próxima, e não some", () => {
    // 9.5 sobe para 10; 7.4 desce e 6.6 sobe — as duas para 7.
    const h = histogramaDeNotas(com(9.5, 7.4, 6.6));
    expect(h.total).toBe(3);
    expect(h.barras[9].n).toBe(1);
    expect(h.barras[6].n).toBe(2);
    // e nenhuma sumiu pelo caminho
    expect(h.barras.reduce((s, b) => s + b.n, 0)).toBe(3);
  });

  // Quem desenha a barra precisa da escala. Calcular no componente seria
  // a regra vazando para a tela.
  it("devolve o maior valor, para a barra saber a altura", () => {
    const h = histogramaDeNotas(com(10, 10, 10, 8));
    expect(h.maximo).toBe(3);
    expect(h.total).toBe(4);
  });

  it("estante sem nota nenhuma devolve tudo zerado, sem NaN", () => {
    const h = histogramaDeNotas(com(0, 0));
    expect(h.total).toBe(0);
    expect(h.maximo).toBe(0);
    expect(h.barras.every((b) => b.n === 0)).toBe(true);
  });
});

describe("média e desvio", () => {
  it("a média é a média", () => {
    expect(mediaEDesvio(com(6, 8, 10)).media).toBe(8);
  });

  // Populacional (divide por n), não amostral (n-1). Estas SÃO todas as
  // notas que a pessoa deu — descrever o conjunto inteiro é o caso do
  // divisor n. Com n-1 este mesmo caso daria 2.0.
  it("o desvio é populacional", () => {
    expect(mediaEDesvio(com(6, 8, 10)).desvio).toBe(1.6);
  });

  it("todas iguais dá desvio zero, não NaN", () => {
    expect(mediaEDesvio(com(8, 8, 8)).desvio).toBe(0);
  });

  it("sem nota nenhuma devolve nulo, não zero", () => {
    const r = mediaEDesvio(com(0, 0));
    expect(r.media).toBe(null);
    expect(r.desvio).toBe(null);
    expect(r.n).toBe(0);
  });

  // Com três notas, uma obra que você odiou muda o número inteiro:
  // desvio padrão aí é ruído com aparência de precisão.
  it("abaixo do mínimo, marca como insuficiente — mas ainda calcula a média", () => {
    const r = mediaEDesvio(com(8, 9, 10));
    expect(r.suficiente).toBe(false);
    expect(r.media).toBe(9);
  });

  it("no mínimo exato já é suficiente", () => {
    const r = mediaEDesvio(com(...Array(MINIMO_NOTAS).fill(8)));
    expect(r.n).toBe(MINIMO_NOTAS);
    expect(r.suficiente).toBe(true);
  });

  it("diz quantas faltam, em vez de só 'insuficiente'", () => {
    expect(faltamParaDesvio(3)).toBe(MINIMO_NOTAS - 3);
    expect(faltamParaDesvio(MINIMO_NOTAS)).toBe(0);
    expect(faltamParaDesvio(99)).toBe(0);
  });
});

describe("a frase", () => {
  const frase = (...notas) => fraseDeNotas(mediaEDesvio(com(...notas)));

  // Afirmar pouco com pouca certeza é pior do que não afirmar.
  it("sem nota suficiente não inventa interpretação", () => {
    expect(frase(9, 10)).toBe(null);
    expect(fraseDeNotas({ n: 0, media: null, desvio: null, suficiente: false })).toBe(null);
  });

  it("quem só dá nota alta ouve isso", () => {
    const f = frase(9, 9, 10, 10, 9, 10);
    expect(f).toMatch(/nota alta para quase tudo/);
  });

  it("notas espalhadas são ditas como espalhadas", () => {
    const f = frase(2, 10, 3, 9, 5, 10);
    expect(f).toMatch(/de um extremo ao outro/);
  });

  it("régua estável e média mediana", () => {
    const f = frase(6, 6, 7, 6, 7, 6);
    expect(f).toMatch(/régua estável/);
  });

  it("exigente com nota", () => {
    const f = frase(4, 6, 5, 7, 4, 8);
    expect(f).toMatch(/exigente/);
  });

  it("a frase sempre traz o número, não só o adjetivo", () => {
    expect(frase(8, 9, 7, 8, 9, 8)).toMatch(/\d/);
  });
});

describe("contra a média dos amigos", () => {
  it("acima", () => {
    expect(contraAmigos(9, 7.5).texto).toMatch(/1\.5 acima/);
  });

  it("abaixo, sem sinal negativo no texto", () => {
    const r = contraAmigos(6, 8);
    expect(r.texto).toMatch(/^2 abaixo/);
    expect(r.diff).toBe(-2);
  });

  // Chamar de "acima" uma diferença de 0.1 seria dar significado a
  // ruído: meia estrela na escala de 10 é o menor passo que o app
  // oferece.
  it("diferença menor que meia estrela é empate", () => {
    expect(contraAmigos(8, 8.3).texto).toMatch(/Na média dos seus amigos/);
    expect(contraAmigos(8, 7.6).texto).toMatch(/Na média dos seus amigos/);
  });

  // Amigo nenhum, ou amigos que não avaliam. "0.0 acima da média"
  // soaria como um fato.
  it("sem dado dos amigos não diz nada", () => {
    expect(contraAmigos(8, null)).toBe(null);
    expect(contraAmigos(8, undefined)).toBe(null);
    expect(contraAmigos(8, 0)).toBe(null);
    expect(contraAmigos(null, 8)).toBe(null);
  });
});
