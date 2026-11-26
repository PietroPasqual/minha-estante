import { diaLocal, segundaDaSemana, somarDias } from "@/nucleo/datas";
import { HORA_DA_VIRADA, diasParaVirar, semanaAtual } from "@/nucleo/meta";
import {
  calcularStreak,
  diasComLeitura,
  melhorStreak,
  porMesDeLeitura,
  type Leitura,
} from "@/nucleo/streak";
import vetores from "@/nucleo/vetores/tempo.json";

const leituras = vetores.leituras as Leitura[];

// ---------- o fuso faz parte do vetor ----------
// Todas estas funções respondem no relógio local. Um vetor gerado em UTC e
// conferido em UTC concordaria com uma implementação errada — é exatamente
// o defeito que a web registra ter tido. O `jest.config` fixa o TZ; se ele
// mudar, este teste cai primeiro e diz por quê.
describe("o fuso do teste é o do vetor", () => {
  it("roda no mesmo fuso em que o vetor foi gerado", () => {
    expect(process.env.TZ).toBe(vetores.fuso);
  });

  it("e o fuso não é UTC — senão nada aqui provaria coisa alguma", () => {
    expect(new Date("2026-03-09T02:00:00Z").getDate()).toBe(8);
  });
});

describe("datas", () => {
  it.each(vetores.diaLocal.map((c) => [c.entrada, c] as const))("diaLocal(%s)", (_r, caso) => {
    expect(diaLocal(new Date(caso.entrada))).toBe(caso.saida);
  });

  it.each(vetores.somarDias.map((c) => [`${c.dia} ${c.n >= 0 ? "+" : ""}${c.n}`, c] as const))(
    "somarDias(%s)",
    (_r, caso) => {
      expect(somarDias(caso.dia, caso.n)).toBe(caso.saida);
    }
  );

  it.each(vetores.segundaDaSemana.map((c) => [c.entrada, c] as const))(
    "segundaDaSemana(%s)",
    (_r, caso) => {
      expect(segundaDaSemana(new Date(caso.entrada))).toBe(caso.saida);
    }
  );

  it("data ilegível não vira NaN-aN-aN na tela", () => {
    expect(diaLocal("linha estranha")).toBe("linha estr");
    expect(somarDias("nao-e-data", 1)).toBe("nao-e-data");
  });
});

describe("a meta da semana", () => {
  it("a virada é à 1h, como a web", () => {
    expect(HORA_DA_VIRADA).toBe(vetores.horaDaVirada);
  });

  it.each(vetores.semanaAtual.map((c) => [c.entrada, c] as const))(
    "semanaAtual(%s)",
    (_r, caso) => {
      expect(semanaAtual(new Date(caso.entrada))).toBe(caso.saida);
    }
  );

  // ---------- o caso que a hora da virada existe para resolver ----------
  // 00:30 de segunda ainda é a semana que está acabando; 01:00 vira. Sem
  // isso a barra zerava na cara de quem estava lendo domingo à noite.
  it("00:30 de segunda ainda pertence à semana anterior, e 01:00 não", () => {
    expect(semanaAtual(new Date("2026-03-09T00:30:00"))).toBe("2026-03-02");
    expect(semanaAtual(new Date("2026-03-09T01:00:00"))).toBe("2026-03-09");
  });

  it.each(vetores.diasParaVirar.map((c) => [c.entrada, c] as const))(
    "diasParaVirar(%s)",
    (_r, caso) => {
      expect(diasParaVirar(new Date(caso.entrada))).toBe(caso.saida);
    }
  );

  it("nunca diz zero dia para quem ainda pode ler hoje", () => {
    const restos = vetores.diasParaVirar.map((c) => c.saida);
    expect(restos.filter((n) => n < 1)).toEqual([]);
  });
});

describe("a sequência", () => {
  it("os dias com leitura são os mesmos da web", () => {
    expect([...diasComLeitura(leituras)].sort()).toEqual(vetores.diasComLeitura);
  });

  it("delta zero e delta negativo não inventam dia", () => {
    expect([...diasComLeitura(leituras)]).not.toContain("2026-03-06");
  });

  it.each(vetores.calcularStreak.map((c) => [c.hoje, c] as const))(
    "calcularStreak em %s",
    (_r, caso) => {
      expect(calcularStreak(leituras, caso.hoje)).toEqual(caso.saida);
    }
  );

  it("ler ontem e ainda não hoje mantém a sequência viva", () => {
    const ontem = calcularStreak(leituras, "2026-03-10");
    expect(ontem.atual).toBeGreaterThan(0);
    expect(ontem.hojeLido).toBe(false);
  });

  it("dois dias sem ler zera", () => {
    expect(calcularStreak(leituras, "2026-03-11").atual).toBe(0);
  });

  it("a melhor sequência é a mesma da web", () => {
    expect(melhorStreak(leituras)).toBe(vetores.melhorStreak);
  });

  it("lista vazia ou nula não estoura", () => {
    expect(calcularStreak([], "2026-03-09")).toEqual({ atual: 0, hojeLido: false });
    expect(calcularStreak(null, "2026-03-09")).toEqual({ atual: 0, hojeLido: false });
    expect(melhorStreak(null)).toBe(0);
  });
});

describe("os meses de leitura", () => {
  it("saem iguais aos da web, com o mês vazio incluído", () => {
    expect(porMesDeLeitura(leituras, 4, "2026-03-09")).toEqual(vetores.porMesDeLeitura);
  });

  it("o mês sem leitura entra com zero, e não some", () => {
    const meses = porMesDeLeitura(leituras, 4, "2026-03-09");
    expect(meses.map((m) => m.mes)).toHaveLength(4);
    expect(meses.filter((m) => m.total === 0)).toHaveLength(1);
  });

  it("a janela atravessa a virada de ano sem repetir mês", () => {
    const meses = porMesDeLeitura([], 6, "2026-02-15");
    expect(meses.map((m) => m.mes)).toEqual([
      "2025-09",
      "2025-10",
      "2025-11",
      "2025-12",
      "2026-01",
      "2026-02",
    ]);
  });
});
