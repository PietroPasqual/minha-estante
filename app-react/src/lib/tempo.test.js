import { describe, it, expect } from "vitest";
import {
  duracoesDe,
  medianaDeDias,
  duracaoDaEstante,
  faltamParaMediana,
  ritmoDe,
  fraseDeTempo,
  maratonas,
  MINIMO_DURACOES,
} from "./tempo";

const DIA = 86400000;
const em = (ms) => new Date(ms).toISOString();
const BASE = Date.parse("2025-03-01T12:00:00.000Z");

// `created_at` no BASE, e as datas contadas a partir dele.
const obra = (p = {}) => ({
  id: "o1",
  name: "Berserk",
  tipo: "manga",
  created_at: em(BASE),
  releituras: [],
  finalizacoes: [],
  ...p,
});

describe("duração de cada leitura", () => {
  it("a 1ª leitura vai do registro ao primeiro término", () => {
    const d = duracoesDe(obra({ finalizacoes: [em(BASE + 10 * DIA)] }));
    expect(d).toHaveLength(1);
    expect(d[0]).toMatchObject({ n: 1, dias: 10, peloMenos: false });
  });

  // Cada releitura fecha com o carimbo da vez seguinte. É o pareamento
  // que `linhasDeLeitura` já faz — este teste existe para garantir que a
  // duração NÃO inventa um segundo pareamento por conta própria.
  it("cada releitura tem a própria duração", () => {
    const d = duracoesDe(
      obra({
        releituras: [em(BASE + 30 * DIA)],
        finalizacoes: [em(BASE + 10 * DIA), em(BASE + 34 * DIA)],
      })
    );
    expect(d.map((x) => [x.n, x.dias])).toEqual([
      [1, 10],
      [2, 4],
    ]);
  });

  it("leitura em andamento não entra: não tem fim", () => {
    expect(duracoesDe(obra())).toEqual([]);
  });

  // Quem terminou a obra antes de rodar o finalizacoes.sql tem a lista
  // curta. A leitura sem carimbo fica de fora em vez de ganhar um fim
  // inventado — "hoje" transformaria "ainda estou lendo" em "levou 400
  // dias".
  it("leitura sem carimbo de fim fica de fora, e as outras ficam", () => {
    const d = duracoesDe(
      obra({ releituras: [em(BASE + 30 * DIA)], finalizacoes: [em(BASE + 10 * DIA)] })
    );
    expect(d.map((x) => x.n)).toEqual([1]);
  });

  // Backup restaurado devolve as duas listas mas carimba `created_at`
  // novo: dá para ter término em 2025 e registro hoje. `linhasDeLeitura`
  // resolve isso rebaixando o início a um TETO, e a duração daí é um
  // PISO — a leitura real durou pelo menos isso.
  it("início que é teto vira duração que é piso", () => {
    const d = duracoesDe(
      obra({ created_at: em(BASE + 100 * DIA), finalizacoes: [em(BASE + 20 * DIA)] })
    );
    expect(d[0].peloMenos).toBe(true);
    // o início caiu para o menor evento conhecido (o próprio término),
    // então o piso é 0 — e 0 aqui quer dizer "não sei, mas pelo menos"
    expect(d[0].dias).toBe(0);
  });

  it("terminar antes de começar é descartado, não vira número negativo", () => {
    const d = duracoesDe(
      obra({
        releituras: [em(BASE + 50 * DIA)],
        finalizacoes: [em(BASE + 10 * DIA), em(BASE + 40 * DIA)],
      })
    );
    expect(d.every((x) => x.dias >= 0)).toBe(true);
    expect(d.map((x) => x.n)).toEqual([1]);
  });

  // Ler numa tarde dá 0, e 0 é uma resposta: é a maratona. Arredondar
  // para 1 apagaria a diferença entre "li de uma vez" e "li em dois dias".
  it("obra lida no mesmo dia dá zero, e não um", () => {
    const d = duracoesDe(obra({ finalizacoes: [em(BASE + 5 * 3600000)] }));
    expect(d[0].dias).toBe(0);
  });

  it("data inválida não derruba nem vira NaN", () => {
    expect(duracoesDe(obra({ finalizacoes: ["nada disso"] }))).toEqual([]);
  });

  it("obra sem nada devolve lista vazia", () => {
    expect(duracoesDe(null)).toEqual([]);
    expect(duracoesDe({})).toEqual([]);
  });
});

describe("mediana", () => {
  it("ímpar pega o do meio", () => {
    expect(medianaDeDias([7, 1, 3])).toBe(3);
  });

  it("par tira a média dos dois centrais, em dia inteiro", () => {
    expect(medianaDeDias([1, 2, 3, 4])).toBe(3); // (2+3)/2 = 2.5 -> 3
  });

  it("sem valores, null", () => {
    expect(medianaDeDias([])).toBe(null);
    expect(medianaDeDias(null)).toBe(null);
  });

  // O motivo de a mediana existir aqui em vez da média.
  it("uma obra parada dois anos não move a mediana", () => {
    const dias = [5, 6, 7, 8, 700];
    expect(medianaDeDias(dias)).toBe(7);
    const media = dias.reduce((a, b) => a + b, 0) / dias.length;
    expect(Math.round(media)).toBe(145); // e a média diria isto
  });
});

describe("resumo da estante", () => {
  const terminada = (id, nome, dias) =>
    obra({ id, name: nome, finalizacoes: [em(BASE + dias * DIA)] });

  it("junta as durações de todas as obras", () => {
    const r = duracaoDaEstante([
      terminada("a", "Um", 3),
      terminada("b", "Dois", 9),
      terminada("c", "Três", 6),
    ]);
    expect(r.n).toBe(3);
    expect(r.mediana).toBe(6);
    expect(r.maisRapida.obra.name).toBe("Um");
    expect(r.maisLenta.obra.name).toBe("Dois");
    expect(r.suficiente).toBe(true);
  });

  it(`abaixo de ${MINIMO_DURACOES} leituras, não é suficiente`, () => {
    const r = duracaoDaEstante([terminada("a", "Um", 3), terminada("b", "Dois", 9)]);
    expect(r.suficiente).toBe(false);
    expect(faltamParaMediana(r.n)).toBe(1);
  });

  it("estante sem nada terminado não inventa números", () => {
    const r = duracaoDaEstante([obra()]);
    expect(r).toMatchObject({ n: 0, mediana: null, maisRapida: null, maisLenta: null });
  });

  // Sem desempate, duas obras de 3 dias trocam de lugar a cada
  // carregamento e a tela pisca sem ninguém entender por quê.
  it("empate é desempatado pelo nome, sempre igual", () => {
    const lista = [terminada("a", "Zebra", 3), terminada("b", "Abelha", 3)];
    expect(duracaoDaEstante(lista).maisRapida.obra.name).toBe("Abelha");
    expect(duracaoDaEstante([...lista].reverse()).maisRapida.obra.name).toBe("Abelha");
  });

  // ---------- este teste veio da TELA, não do código ----------
  // Uma obra restaurada de backup tem início desconhecido, vira piso de
  // 0 dias, e aparecia como "0 dias na mais rápida" — dizer "li num dia
  // só" sobre uma leitura de que não se sabe o começo. Só apareceu
  // olhando o painel renderizado com dados de verdade.
  //
  // A mediana continua contando os pisos (são dado, e o `pelaMetade`
  // avisa); o pódio, não. Extremo é diferente de tendência.
  it("o pódio ignora piso, e a mediana não", () => {
    const piso = obra({
      id: "p",
      name: "Restaurada",
      created_at: em(BASE + 90 * DIA),
      finalizacoes: [em(BASE)],
    });
    const r = duracaoDaEstante([piso, terminada("a", "Medida", 20), terminada("b", "Outra", 40)]);

    expect(r.maisRapida.obra.name).toBe("Medida"); // e não a de piso 0
    expect(r.n).toBe(3); // a de piso continua contando
    expect(r.pelaMetade).toBe(1);
  });

  it("só pisos: não há pódio, mas há mediana", () => {
    const piso = obra({ id: "p", created_at: em(BASE + 90 * DIA), finalizacoes: [em(BASE)] });
    const r = duracaoDaEstante([piso]);
    expect(r.maisRapida).toBe(null);
    expect(r.maisLenta).toBe(null);
    expect(r.mediana).toBe(0);
  });

  it("conta quantas durações são piso, para a tela poder avisar", () => {
    const r = duracaoDaEstante([
      terminada("a", "Um", 3),
      obra({ id: "b", name: "Dois", created_at: em(BASE + 90 * DIA), finalizacoes: [em(BASE)] }),
    ]);
    expect(r.pelaMetade).toBe(1);
  });

  // O parâmetro opcional existe para a 1ª leitura ficar mais precisa
  // quando as linhas da tabela `leituras` estiverem em mãos.
  it("as leituras da tabela puxam o início para trás", () => {
    const o = obra({ created_at: em(BASE + 50 * DIA), finalizacoes: [em(BASE + 60 * DIA)] });
    const semTabela = duracaoDaEstante([o]);
    const comTabela = duracaoDaEstante([o], { o1: [{ created_at: em(BASE), delta: 1 }] });
    expect(semTabela.mediana).toBe(10);
    expect(comTabela.mediana).toBe(60);
  });
});

describe("ritmo", () => {
  it("capítulos por dia, com uma casa", () => {
    expect(ritmoDe(4, 90)).toMatchObject({ porDia: 22.5, mesmoDia: false });
  });

  // Dividir por zero daria Infinity, e "infinitos capítulos por dia" é
  // pior do que não dizer nada. O caso é a maratona, e ganha um campo
  // próprio para a tela escolher outra frase.
  it("mesmo dia não vira divisão por zero", () => {
    expect(ritmoDe(0, 90)).toMatchObject({ porDia: null, mesmoDia: true, capitulos: 90 });
  });

  it("sem contagem de capítulos, não afirma nada", () => {
    expect(ritmoDe(10, null)).toBe(null);
    expect(ritmoDe(10, 0)).toBe(null);
  });

  it("duração ausente ou negativa não afirma nada", () => {
    expect(ritmoDe(null, 90)).toBe(null);
    expect(ritmoDe(-3, 90)).toBe(null);
  });
});

describe("maratonas", () => {
  const lida = (id, nome, dias, caps) =>
    obra({ id, name: nome, chapter: caps, finalizacoes: [em(BASE + dias * DIA)] });

  it("ordena pelas mais intensas", () => {
    const m = maratonas([
      lida("a", "Devagar", 100, 100), // 1/dia
      lida("b", "Rápida", 4, 200), // 50/dia
      lida("c", "Média", 10, 100), // 10/dia
    ]);
    expect(m.map((x) => x.obra.name)).toEqual(["Rápida", "Média", "Devagar"]);
    expect(m[0].porDia).toBe(50);
  });

  // ---------- a regra inteira está nesta ordem ----------
  // `ritmoDe` devolve `porDia: null` para duração zero — dividir por
  // zero daria Infinity. Esses casos não TÊM ritmo para comparar, e são
  // justamente as maiores maratonas: pô-los no fim por falta de número
  // seria deixar o pódio para quem leu menos.
  it("quem terminou no mesmo dia vem na frente de qualquer ritmo", () => {
    const m = maratonas([
      lida("a", "Num dia só", 0, 40),
      lida("b", "Muito rápida", 1, 300), // 300/dia, e ainda assim atrás
    ]);
    expect(m[0].obra.name).toBe("Num dia só");
    expect(m[0]).toMatchObject({ mesmoDia: true, porDia: null, capitulos: 40 });
  });

  it("entre as de mesmo dia, ganha quem leu mais", () => {
    const m = maratonas([lida("a", "Curta", 0, 12), lida("b", "Longa", 0, 90)]);
    expect(m.map((x) => x.obra.name)).toEqual(["Longa", "Curta"]);
  });

  // Sem desempate, duas leituras iguais trocam de lugar a cada
  // carregamento e o pódio "pisca".
  it("empate é desempatado pelo nome, sempre igual", () => {
    const lista = [lida("a", "Zebra", 2, 100), lida("b", "Abelha", 2, 100)];
    expect(maratonas(lista)[0].obra.name).toBe("Abelha");
    expect(maratonas([...lista].reverse())[0].obra.name).toBe("Abelha");
  });

  it("obra sem contagem de capítulo fica de fora", () => {
    const semCaps = obra({ id: "x", chapter: 0, finalizacoes: [em(BASE + DIA)] });
    expect(maratonas([semCaps])).toEqual([]);
  });

  // `last_chapter` é reserva: obra finalizada antes de o app conhecer o
  // total tem `chapter` preenchido e `last_chapter` nulo, e o contrário
  // também acontece.
  it("usa `last_chapter` quando não há `chapter`", () => {
    const o = obra({ id: "y", chapter: 0, last_chapter: 80, finalizacoes: [em(BASE + 2 * DIA)] });
    expect(maratonas([o])[0].capitulos).toBe(80);
  });

  it("leitura em andamento não entra: não tem duração", () => {
    expect(maratonas([obra({ chapter: 50 })])).toEqual([]);
  });

  // Mesma origem do teste do pódio: veio da tela. "100 capítulos no
  // mesmo dia" era a afirmação mais forte do painel tirada do dado mais
  // fraco que existe — um começo que não se sabe.
  it("duração que é piso não vira maratona", () => {
    const piso = obra({
      id: "p",
      name: "Restaurada",
      chapter: 100,
      created_at: em(BASE + 90 * DIA),
      finalizacoes: [em(BASE)],
    });
    expect(maratonas([piso])).toEqual([]);
    // e não atrapalha as legítimas
    const m = maratonas([piso, lida("v", "Verdadeira", 0, 40)]);
    expect(m.map((x) => x.obra.name)).toEqual(["Verdadeira"]);
  });

  it("respeita o limite pedido", () => {
    const lista = [1, 2, 3, 4, 5].map((i) => lida("o" + i, "Obra " + i, i, 100));
    expect(maratonas(lista, {}, 2)).toHaveLength(2);
  });
});

describe("a frase", () => {
  const resumo = (p) => ({ n: 10, mediana: 5, suficiente: true, pelaMetade: 0, ...p });

  it("cala quando não há leituras bastante", () => {
    expect(fraseDeTempo(resumo({ suficiente: false }))).toBe(null);
    expect(fraseDeTempo(resumo({ mediana: null }))).toBe(null);
  });

  it("mediana zero fala em mesmo dia", () => {
    expect(fraseDeTempo(resumo({ mediana: 0 }))).toMatch(/mesmo dia/);
  });

  it("um dia é singular", () => {
    expect(fraseDeTempo(resumo({ mediana: 1 }))).toMatch(/um dia/);
  });

  it("até uma semana fala em dias", () => {
    expect(fraseDeTempo(resumo({ mediana: 5 }))).toMatch(/5 dias/);
  });

  it("até um mês fala em semanas, no plural certo", () => {
    expect(fraseDeTempo(resumo({ mediana: 7.5 * 2 }))).toMatch(/2 semanas/);
    expect(fraseDeTempo(resumo({ mediana: 8 }))).toMatch(/1 semana[^s]/);
  });

  it("acima de um mês fala em meses, no plural certo", () => {
    expect(fraseDeTempo(resumo({ mediana: 90 }))).toMatch(/3 meses/);
    expect(fraseDeTempo(resumo({ mediana: 35 }))).toMatch(/1 mês/);
  });

  // Metade das medidas sendo piso muda a leitura do número, e esconder
  // isso seria vender precisão que não existe.
  it("avisa quando boa parte das durações é piso", () => {
    expect(fraseDeTempo(resumo({ n: 10, pelaMetade: 5 }))).toMatch(/piso/);
    expect(fraseDeTempo(resumo({ n: 10, pelaMetade: 1 }))).not.toMatch(/piso/);
  });
});
