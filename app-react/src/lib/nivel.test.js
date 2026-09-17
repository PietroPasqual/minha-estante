// @vitest-environment node
import { describe, it, expect } from "vitest";
import {
  BALDE_DO_TIPO,
  BASE,
  EXPOENTE,
  MINUTOS_POR_XP,
  NIVEL_MAXIMO,
  PAGINAS_POR_XP,
  XP_POR_CAPITULO,
  XP_POR_EPISODIO,
  nivelDe,
  nivelDosTotais,
  totaisPorUnidade,
  xpDe,
  xpParaNivel,
} from "./nivel";
import { TIPOS } from "./helpers";

describe("os quatro baldes", () => {
  // O balde sai do `TIPOS`, e não de uma lista copiada. Este teste é o
  // que garante que continua saindo: uma sétima mídia que entrasse no
  // helpers.js sem unidade conhecida cairia fora dos quatro em silêncio,
  // e o XP dela seria zero para sempre.
  it("cobre as seis mídias do app", () => {
    expect(Object.keys(BALDE_DO_TIPO).sort()).toEqual(Object.keys(TIPOS).sort());
  });

  it("agrupa pela unidade, e não pelo nome da mídia", () => {
    expect(BALDE_DO_TIPO.manga).toBe("capitulos");
    expect(BALDE_DO_TIPO.livro).toBe("paginas");
    expect(BALDE_DO_TIPO.filme).toBe("minutos");
    // Os três que dividem "ep." caem juntos — é esse agrupamento que o
    // SQL escreve por extenso.
    expect(BALDE_DO_TIPO.anime).toBe("episodios");
    expect(BALDE_DO_TIPO.serie).toBe("episodios");
    expect(BALDE_DO_TIPO.dorama).toBe("episodios");
  });
});

describe("xpDe", () => {
  it("o capítulo de mangá é o 1 de referência", () => {
    expect(xpDe({ capitulos: 10 })).toBe(10 * XP_POR_CAPITULO);
  });

  it("um episódio vale dois capítulos", () => {
    expect(xpDe({ episodios: 10 })).toBe(10 * XP_POR_EPISODIO);
  });

  it("vinte páginas valem um capítulo", () => {
    expect(xpDe({ paginas: PAGINAS_POR_XP })).toBe(1);
    expect(xpDe({ paginas: 300 })).toBe(15);
  });

  it("doze minutos valem um capítulo", () => {
    expect(xpDe({ minutos: MINUTOS_POR_XP })).toBe(1);
    // Um filme de 120 minutos vale 10 — cinco episódios.
    expect(xpDe({ minutos: 120 })).toBe(10);
  });

  // ---------- a razão de o arredondamento ser um só, no fim ----------
  // Arredondando balde a balde, 19 páginas dariam 1 e 21 dariam 1
  // também. Somando primeiro, três restos de meia página viram um XP —
  // que é o que a pessoa esperaria de um acumulador.
  it("arredonda uma vez, no fim, e não balde a balde", () => {
    // 10 páginas = 0,5 XP; 6 minutos = 0,5 XP. Juntos dão 1, não 0.
    expect(xpDe({ paginas: 10, minutos: 6 })).toBe(1);
    expect(xpDe({ paginas: 10 })).toBe(1); // 0,5 arredonda para cima sozinho
    expect(xpDe({ paginas: 9 })).toBe(0); // 0,45 não
  });

  it("soma os quatro baldes juntos", () => {
    // 100 caps + 50 eps (100) + 200 págs (10) + 240 min (20) = 230
    expect(xpDe({ capitulos: 100, episodios: 50, paginas: 200, minutos: 240 })).toBe(230);
  });

  it("zero leituras dá zero, e não NaN", () => {
    expect(xpDe({})).toBe(0);
    expect(xpDe(null)).toBe(0);
    expect(xpDe(undefined)).toBe(0);
    expect(xpDe({ capitulos: 0, episodios: 0, paginas: 0, minutos: 0 })).toBe(0);
  });

  it("ignora o que não é número, em vez de virar NaN", () => {
    expect(xpDe({ capitulos: "abc", episodios: null, paginas: undefined, minutos: NaN })).toBe(0);
    // E o que é número continua contando ao lado do lixo.
    expect(xpDe({ capitulos: 7, episodios: "x" })).toBe(7);
  });

  // ---------- a correção de leitura ----------
  // "Eu tinha marcado até o 12, era até o 8" entra como delta -4, e o
  // total do balde desce. O XP tem de descer junto: um número que só
  // sobe transformaria um erro de digitação em nível permanente.
  it("um total negativo (correção de leitura) derruba o XP", () => {
    expect(xpDe({ capitulos: 100, episodios: -10 })).toBe(80);
  });

  it("mas o XP nunca fica negativo", () => {
    expect(xpDe({ capitulos: -500 })).toBe(0);
    expect(xpDe({ capitulos: 10, episodios: -50 })).toBe(0);
  });
});

describe("xpParaNivel", () => {
  it("o nível 1 custa zero — todo mundo nasce nele", () => {
    expect(xpParaNivel(1)).toBe(0);
  });

  it("segue a curva documentada", () => {
    for (const n of [2, 3, 5, 10, 20, 50]) {
      expect(xpParaNivel(n)).toBe(Math.round(BASE * Math.pow(n - 1, EXPOENTE)));
    }
  });

  it("bate com a tabela que o cabeçalho promete", () => {
    expect(xpParaNivel(2)).toBe(25);
    expect(xpParaNivel(5)).toBe(200);
    expect(xpParaNivel(10)).toBe(675);
    expect(xpParaNivel(20)).toBe(2070);
    expect(xpParaNivel(50)).toBe(8575);
  });

  it("cresce sempre — nível mais alto nunca custa menos", () => {
    let anterior = -1;
    for (let n = 1; n <= 200; n++) {
      const atual = xpParaNivel(n);
      expect(atual).toBeGreaterThan(anterior);
      anterior = atual;
    }
  });

  it("nível abaixo de 1 ou inválido custa zero, e não NaN", () => {
    expect(xpParaNivel(0)).toBe(0);
    expect(xpParaNivel(-5)).toBe(0);
    expect(xpParaNivel(NaN)).toBe(0);
  });
});

describe("nivelDe", () => {
  it("zero XP é nível 1 com a barra vazia", () => {
    expect(nivelDe(0)).toEqual({ nivel: 1, xp: 0, xpAtual: 0, xpProximo: 25, progresso: 0 });
  });

  // ---------- as fronteiras ----------
  // Um a menos ainda é o nível de baixo; o número exato já é o de cima.
  // É o caso que a inversa da curva erra por arredondamento, e por isso
  // `nivelDe` procura por laço.
  it("vira de nível no XP exato, e não um antes", () => {
    for (const n of [2, 3, 4, 5, 10, 20, 50, 100]) {
      const custo = xpParaNivel(n);
      expect(nivelDe(custo - 1).nivel).toBe(n - 1);
      expect(nivelDe(custo).nivel).toBe(n);
    }
  });

  it("a barra é do NÍVEL, e não da viagem desde o zero", () => {
    // Nível 10 começa em 675 e o 11 custa 790.
    const r = nivelDe(700);
    expect(r.nivel).toBe(10);
    expect(r.xpAtual).toBe(700 - xpParaNivel(10));
    expect(r.xpProximo).toBe(xpParaNivel(11) - xpParaNivel(10));
    expect(r.progresso).toBe(Math.round((r.xpAtual / r.xpProximo) * 100));
  });

  it("a barra enche no fim do nível e zera no começo do seguinte", () => {
    const quase = xpParaNivel(6) - 1;
    expect(nivelDe(quase).nivel).toBe(5);
    expect(nivelDe(quase).progresso).toBeGreaterThan(90);
    expect(nivelDe(xpParaNivel(6)).progresso).toBe(0);
  });

  it("o progresso fica sempre entre 0 e 100", () => {
    for (let xp = 0; xp < 3000; xp += 7) {
      const r = nivelDe(xp);
      expect(r.progresso).toBeGreaterThanOrEqual(0);
      expect(r.progresso).toBeLessThanOrEqual(100);
      expect(Number.isFinite(r.progresso)).toBe(true);
    }
  });

  it("XP negativo ou inválido cai no nível 1, e não trava", () => {
    expect(nivelDe(-100).nivel).toBe(1);
    expect(nivelDe(NaN).nivel).toBe(1);
    expect(nivelDe(undefined).nivel).toBe(1);
    expect(nivelDe(null).nivel).toBe(1);
  });

  // ---------- números grandes ----------
  // O laço é o risco desta função: sem teto, um XP corrompido rodaria
  // milhões de voltas e travaria a tela em vez de mostrar um número
  // esquisito.
  it("um XP absurdo para no teto em vez de travar", () => {
    const r = nivelDe(Number.MAX_SAFE_INTEGER);
    expect(r.nivel).toBe(NIVEL_MAXIMO);
    expect(r.progresso).toBe(100);
    expect(r.xpProximo).toBe(0);
  });

  it("o Infinity também para, e não vira NaN", () => {
    // `Infinity` não é finito, então cai no zero — o mesmo tratamento do
    // `NaN`. O que não pode é devolver um objeto com `NaN` dentro.
    const r = nivelDe(Infinity);
    expect(Number.isFinite(r.nivel)).toBe(true);
    expect(Number.isFinite(r.progresso)).toBe(true);
  });

  it("uma estante grande de verdade dá um número plausível", () => {
    // 5.000 capítulos é um acervo de anos.
    expect(nivelDe(xpDe({ capitulos: 5000 })).nivel).toBe(35);
  });
});

describe("nivelDosTotais", () => {
  it("é o caminho curto de totais a nível", () => {
    const totais = { capitulos: 300, episodios: 100, paginas: 400, minutos: 600 };
    expect(nivelDosTotais(totais)).toEqual(nivelDe(xpDe(totais)));
  });

  it("quem nunca marcou nada é nível 1", () => {
    expect(nivelDosTotais(null).nivel).toBe(1);
  });
});

// ---------- o gêmeo do SQL ----------
// Esta fixture é a MESMA do bloco 14 do `supabase/instalacao/provas.sql`,
// com os mesmos totais esperados dos dois lados. Se um dos dois mudar de
// regra sem o outro, é aqui que aparece.
describe("totaisPorUnidade — paridade com a estatisticas_publicas", () => {
  const OBRAS = [
    { id: "o1", tipo: "manga" },
    { id: "o2", tipo: "livro" },
    { id: "o3", tipo: "anime" },
    { id: "o4", tipo: "serie" },
    { id: "o5", tipo: "dorama" },
    { id: "o6", tipo: "filme" },
  ];

  const LEITURAS = [
    { obra_id: "o1", delta: 12 },
    { obra_id: "o1", delta: 8 }, // dois lançamentos na mesma obra somam
    { obra_id: "o2", delta: 150 },
    { obra_id: "o3", delta: 12 },
    { obra_id: "o4", delta: 10 },
    { obra_id: "o5", delta: 6 }, // os três de "ep." caem no mesmo balde
    { obra_id: "o6", delta: 120 },
  ];

  // Os mesmos números que o bloco 14 do provas.sql espera.
  const ESPERADO = { capitulos: 20, episodios: 28, paginas: 150, minutos: 120 };

  it("soma delta por balde, e não conta linhas", () => {
    expect(totaisPorUnidade(LEITURAS, OBRAS)).toEqual(ESPERADO);
  });

  it("e o XP desses totais é o que a barra mostra", () => {
    // 20 + 28×2 + 150/20 + 120/12 = 20 + 56 + 7,5 + 10 = 93,5 → 94
    expect(xpDe(ESPERADO)).toBe(94);
    expect(nivelDosTotais(ESPERADO).nivel).toBe(3);
  });

  // ---------- regra 3, dos dois lados ----------
  // O SQL não tem `else` nos `filter`: leitura sem obra e obra de tipo
  // desconhecido não caem em balde nenhum. Aqui é o `if (!balde) continue`.
  it("leitura sem obra fica de fora dos quatro totais", () => {
    const comOrfa = [...LEITURAS, { obra_id: null, delta: 999 }];
    expect(totaisPorUnidade(comOrfa, OBRAS)).toEqual(ESPERADO);
  });

  it("obra apagada (id que não está na estante) fica de fora", () => {
    const comSumida = [...LEITURAS, { obra_id: "nao-existe", delta: 999 }];
    expect(totaisPorUnidade(comSumida, OBRAS)).toEqual(ESPERADO);
  });

  it("tipo desconhecido fica de fora, em vez de virar capítulo", () => {
    const comNovo = [...LEITURAS, { obra_id: "o7", delta: 999 }];
    const obras = [...OBRAS, { id: "o7", tipo: "podcast" }];
    expect(totaisPorUnidade(comNovo, obras)).toEqual(ESPERADO);
  });

  it("tipo nulo fica de fora — em SQL `null in (…)` também não é verdade", () => {
    const comNulo = [...LEITURAS, { obra_id: "o8", delta: 999 }];
    const obras = [...OBRAS, { id: "o8", tipo: null }];
    expect(totaisPorUnidade(comNulo, obras)).toEqual(ESPERADO);
  });

  it("delta que não é número é ignorado", () => {
    const sujo = [...LEITURAS, { obra_id: "o1", delta: "muitos" }, { obra_id: "o1" }];
    expect(totaisPorUnidade(sujo, OBRAS)).toEqual(ESPERADO);
  });

  // O SQL soma `delta` sem filtrar sinal; um negativo desce o balde. Só
  // o `xpDe` é que não deixa o XP final ficar abaixo de zero.
  it("delta negativo subtrai do balde, como o sum() do SQL", () => {
    const comCorrecao = [...LEITURAS, { obra_id: "o1", delta: -5 }];
    expect(totaisPorUnidade(comCorrecao, OBRAS).capitulos).toBe(15);
  });

  it("sem leituras devolve os quatro zerados, e não um objeto vazio", () => {
    expect(totaisPorUnidade([], OBRAS)).toEqual({
      capitulos: 0,
      episodios: 0,
      paginas: 0,
      minutos: 0,
    });
    expect(totaisPorUnidade(null, null)).toEqual({
      capitulos: 0,
      episodios: 0,
      paginas: 0,
      minutos: 0,
    });
  });
});
