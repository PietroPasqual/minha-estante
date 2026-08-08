import { describe, it, expect } from "vitest";
import {
  notasDe,
  histogramaDeNotas,
  mediaEDesvio,
  fraseDeNotas,
  contraAmigos,
  faltamParaDesvio,
  MINIMO_NOTAS,
  generosDaObra,
  porGenero,
  generosMaisLidos,
  generosMelhorAvaliados,
  semGenero,
  MINIMO_POR_GENERO,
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

// ---------- Gêneros ----------
// A procedência é a TAG, filtrada pelo que o lib/generos.js reconhece
// como gênero. Ver o comentário longo no estatisticas.js para o porquê:
// `midias.generos[]` só existe para obra vinculada por escolha de
// sugestão, e o cliente nunca lê essa coluna de volta.
const obra = (tags, rating) => ({ id: String(Math.random()), tags, rating });

describe("os gêneros de uma obra", () => {
  it("só as tags que são gênero, no nome que o app escreve", () => {
    expect(generosDaObra(obra(["ação", "reler depois", "horror"], 8))).toEqual(["Ação", "Terror"]);
  });

  // Quem tem "ação" digitada e "Ação" aceita da sugestão contaria a
  // mesma obra duas vezes no gráfico.
  it("a mesma tag escrita de dois jeitos conta uma vez", () => {
    expect(generosDaObra(obra(["ação", "Ação", "AÇÃO"], 8))).toEqual(["Ação"]);
  });

  it("obra sem tag, ou só com rótulo pessoal, não tem gênero", () => {
    expect(generosDaObra(obra([], 8))).toEqual([]);
    expect(generosDaObra(obra(["reler depois", "_arquivada"], 8))).toEqual([]);
    expect(generosDaObra({})).toEqual([]);
  });
});

describe("a tabela por gênero", () => {
  const estante = [
    obra(["Ação", "Terror"], 10),
    obra(["Ação"], 6),
    obra(["Ação"], 0), // sem nota
    obra(["Romance"], 9),
  ];

  it("conta a obra em cada gênero dela", () => {
    const t = porGenero(estante);
    expect(t.find((g) => g.genero === "Ação").n).toBe(3);
    expect(t.find((g) => g.genero === "Terror").n).toBe(1);
  });

  // Um gênero com 12 obras e 2 avaliadas tem média de 2 notas, não de 12.
  // Um número só esconderia isso de quem ordena por média.
  it("separa quantas obras têm do quantas foram avaliadas", () => {
    const acao = porGenero(estante).find((g) => g.genero === "Ação");
    expect(acao.n).toBe(3);
    expect(acao.comNota).toBe(2);
    expect(acao.media).toBe(8);
  });

  it("gênero sem nota nenhuma tem média nula, não zero", () => {
    const t = porGenero([obra(["Ação"], 0)]);
    expect(t[0].media).toBe(null);
    expect(t[0].comNota).toBe(0);
  });

  it("estante vazia não quebra", () => {
    expect(porGenero([])).toEqual([]);
    expect(porGenero(null)).toEqual([]);
  });
});

// O gênero que você mais consome raramente é o que você mais gosta — os
// dois rankings existem para mostrar essa diferença.
describe("os dois rankings", () => {
  const estante = [
    ...Array.from({ length: 5 }, () => obra(["Ação"], 6)),
    ...Array.from({ length: 3 }, () => obra(["Terror"], 10)),
  ];

  it("mais lidos é por contagem", () => {
    expect(generosMaisLidos(estante).map((g) => g.genero)).toEqual(["Ação", "Terror"]);
  });

  it("melhor avaliados é por nota, e dá outra ordem", () => {
    expect(generosMelhorAvaliados(estante).map((g) => g.genero)).toEqual(["Terror", "Ação"]);
  });

  // Um gênero com uma obra nota 10 lideraria o ranking para sempre, e a
  // lista diria mais sobre o acaso do que sobre gosto.
  it("gênero com poucas notas fica fora do ranking de nota", () => {
    const com1 = [...estante, obra(["Romance"], 10)];
    expect(generosMelhorAvaliados(com1).map((g) => g.genero)).not.toContain("Romance");
    // mas continua contando no de mais lidos
    expect(generosMaisLidos(com1).map((g) => g.genero)).toContain("Romance");
  });

  it("no mínimo exato já entra", () => {
    const tres = [
      ...estante,
      ...Array.from({ length: MINIMO_POR_GENERO }, () => obra(["Romance"], 9)),
    ];
    expect(generosMelhorAvaliados(tres).map((g) => g.genero)).toContain("Romance");
  });

  it("respeita o limite pedido", () => {
    expect(generosMaisLidos(estante, 1)).toHaveLength(1);
  });

  // Sem desempate estável a ordem de dois empatados muda a cada
  // carregamento: a lista "pisca" e ninguém entende por quê.
  it("empate desempata pelo nome, sempre igual", () => {
    const empate = [obra(["Terror"], 8), obra(["Ação"], 8)];
    expect(generosMaisLidos(empate).map((g) => g.genero)).toEqual(["Ação", "Terror"]);
  });
});

// Nomear o buraco em vez de deixá-lo invisível: sem isso o gráfico
// pareceria cobrir a estante inteira.
describe("o que a contagem não enxerga", () => {
  it("conta as obras sem gênero nenhum", () => {
    expect(semGenero([obra(["Ação"], 8), obra([], 8), obra(["reler depois"], 8)])).toBe(2);
  });

  it("estante vazia não quebra", () => {
    expect(semGenero([])).toBe(0);
    expect(semGenero(null)).toBe(0);
  });
});
