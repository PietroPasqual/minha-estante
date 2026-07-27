import { describe, it, expect } from "vitest";
import { porMes, sessoes, ritmoDe, previsaoDe } from "./historico";

const ler = (dia, delta = 1) => ({ delta, created_at: `${dia}T15:00:00.000Z` });

describe("histórico por obra", () => {
  it("agrupa leituras por mês", () => {
    const r = porMes([ler("2026-03-01", 5), ler("2026-03-20", 7), ler("2026-04-02", 3)]);
    expect(r).toHaveLength(2);
    expect(r[0].total).toBe(12);
    expect(r[0].label).toBe("mar/26");
  });

  it("ignora leituras negativas ou zero", () => {
    expect(porMes([ler("2026-03-01", 0), ler("2026-03-02", -3)])).toHaveLength(0);
  });

  it("junta dias seguidos numa sessão só", () => {
    const s = sessoes([ler("2026-03-01", 2), ler("2026-03-02", 3), ler("2026-03-03", 1)]);
    expect(s).toHaveLength(1);
    expect(s[0].total).toBe(6);
    expect(s[0].dias).toBe(3);
  });

  it("separa sessões distantes no tempo", () => {
    const s = sessoes([ler("2026-03-01", 2), ler("2026-06-01", 4)]);
    expect(s).toHaveLength(2);
    expect(s[0].inicio).toBe("2026-06-01");   // mais recente primeiro
  });

  it("sem leituras, não há sessão", () => {
    expect(sessoes([])).toHaveLength(0);
  });

  it("calcula o ritmo dos últimos 30 dias", () => {
    const hoje = new Date("2026-07-24T12:00:00Z").getTime();
    const r = ritmoDe([ler("2026-07-20", 10), ler("2026-07-22", 20)], 30, hoje);
    expect(r.total).toBe(30);
    expect(r.diasAtivos).toBe(2);
    expect(r.porDia).toBe(1);
    expect(r.porDiaAtivo).toBe(15);
  });

  it("leitura antiga não entra no ritmo atual", () => {
    const hoje = new Date("2026-07-24T12:00:00Z").getTime();
    expect(ritmoDe([ler("2026-01-01", 100)], 30, hoje)).toBeNull();
  });

  it("prevê quando termina com base no ritmo", () => {
    const hoje = Date.now();
    const dia = (n) => new Date(hoje - n * 86400000).toISOString().slice(0, 10);
    const leituras = [ler(dia(1), 15), ler(dia(3), 15)];   // 30 caps / 30 dias = 1/dia
    const p = previsaoDe({ chapter: 100, last_chapter: 110 }, leituras);
    expect(p.faltam).toBe(10);
    expect(p.dias).toBe(10);
    expect(p.texto).toContain("dias");
  });

  it("obra em dia não precisa de previsão", () => {
    expect(previsaoDe({ chapter: 50, last_chapter: 50 }, []).emDia).toBe(true);
  });

  it("obra sem capítulo final não tem previsão", () => {
    expect(previsaoDe({ chapter: 10, last_chapter: null }, [])).toBeNull();
  });
});

describe("texto da previsão soa natural", () => {
  const comRitmo = (porDia) => {
    const hoje = Date.now();
    const dia = (n) => new Date(hoje - n * 86400000).toISOString().slice(0, 10);
    return [{ delta: porDia * 30, created_at: `${dia(1)}T12:00:00.000Z` }];
  };
  const texto = (faltam, porDia) =>
    previsaoDe({ chapter: 0, last_chapter: faltam }, comRitmo(porDia)).texto;

  it("nunca diz 'em 1 semanas'", () => {
    for (let f = 1; f <= 400; f++) {
      const t = texto(f, 1);
      expect(t).not.toBe("em 1 semanas");
      expect(t).not.toBe("em 1 meses");
    }
  });

  it("usa dias para prazos curtos e meses para longos", () => {
    expect(texto(5, 1)).toContain("dias");
    expect(texto(300, 1)).toContain("meses");
  });
});
