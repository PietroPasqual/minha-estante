import { describe, it, expect, beforeEach } from "vitest";
import { CONQUISTAS, calcularStats, contarDesbloqueadas, progressoDe } from "./conquistas";

const obra = (o = {}) => ({
  name: "X",
  chapter: 1,
  status: "lendo",
  favorite: false,
  tags: [],
  cover_url: null,
  link: "",
  rating: null,
  notes: null,
  tipo: "manga",
  serie: null,
  temporada: null,
  compartilhada_de: null,
  created_at: new Date().toISOString(),
  ...o,
});

describe("conquistas", () => {
  beforeEach(() => localStorage.clear());

  it("tem 43 conquistas, sem emoji repetido", () => {
    expect(CONQUISTAS).toHaveLength(43);
    const emos = CONQUISTAS.map((c) => c.emo);
    expect(new Set(emos).size).toBe(emos.length);
  });

  it("estante vazia não desbloqueia nada", () => {
    expect(contarDesbloqueadas(calcularStats([]))).toBe(0);
  });

  it("primeira obra desbloqueia 'Primeira página'", () => {
    const s = calcularStats([obra()]);
    expect(CONQUISTAS.find((c) => c.nome === "Primeira página").test(s)).toBe(true);
  });

  it("conta tipos de mídia distintos", () => {
    const s = calcularStats([
      obra({ tipo: "manga" }),
      obra({ tipo: "anime" }),
      obra({ tipo: "filme" }),
    ]);
    expect(s.tiposUsados).toBe(3);
    expect(CONQUISTAS.find((c) => c.nome === "Multimídia").test(s)).toBe(true);
  });

  it("'Escalada' exige capítulo 300", () => {
    const alvo = CONQUISTAS.find((c) => c.nome === "Escalada");
    expect(alvo.test(calcularStats([obra({ chapter: 299 })]))).toBe(false);
    expect(alvo.test(calcularStats([obra({ chapter: 300 })]))).toBe(true);
  });

  it("conquistas de ação leem os marcadores locais", () => {
    expect(calcularStats([]).fezBackup).toBe(false);
    localStorage.setItem("achv:backup", "1");
    expect(calcularStats([]).fezBackup).toBe(true);
  });

  it("conta amigos e grupos vindos de fora", () => {
    const s = calcularStats([], { amigos: 5, grupos: 3 });
    expect(CONQUISTAS.find((c) => c.nome === "Rede formada").test(s)).toBe(true);
    expect(CONQUISTAS.find((c) => c.nome === "Comunidade").test(s)).toBe(true);
  });
});

describe("Velocista (pico semanal)", () => {
  it("usa o pico vindo do gráfico, não zero fixo", () => {
    const alvo = CONQUISTAS.find((c) => c.nome === "Velocista");
    expect(alvo.test(calcularStats([], { maxSemana: 49 }))).toBe(false);
    expect(alvo.test(calcularStats([], { maxSemana: 50 }))).toBe(true);
  });
});

describe("progresso das conquistas", () => {
  it("lê o alvo de progressoCampo/progressoAlvo da conquista", () => {
    const c = CONQUISTAS.find((x) => x.nome === "Centenário"); // 100 capítulos
    const p = progressoDe(c, calcularStats([obra({ chapter: 40 })]));
    expect(p.alvo).toBe(100);
    expect(p.atual).toBe(40);
    expect(p.pct).toBe(40);
  });

  // A versão anterior lia o alvo do TEXTO da função `test` (via
  // `Function.prototype.toString()` + regex em cima do parâmetro `s`).
  // O build de produção minifica esse texto e renomeia o parâmetro — a
  // regex parava de bater e a barra sumia para as 44 conquistas, sem
  // nenhum teste pegar (Vitest roda sobre o código não minificado). Este
  // teste simula exatamente essa renomeação: se `progressoDe` voltasse a
  // depender do texto de `test`, ele quebraria aqui.
  it("não depende do texto do `test` — sobrevive a um parâmetro renomeado", () => {
    const minificada = {
      progressoCampo: "totalCaps",
      progressoAlvo: 100,
      test: (e) => e.totalCaps >= 100,
    };
    const p = progressoDe(minificada, calcularStats([obra({ chapter: 40 })]));
    expect(p).toEqual({ atual: 40, alvo: 100, pct: 40 });
  });

  it("não passa de 100%", () => {
    const c = CONQUISTAS.find((x) => x.nome === "Centenário");
    const p = progressoDe(c, calcularStats([obra({ chapter: 500 })]));
    expect(p.pct).toBe(100);
    expect(p.atual).toBe(100);
  });

  it("conquista de sim/não não tem progresso", () => {
    const c = CONQUISTAS.find((x) => x.nome === "Precavido");
    expect(progressoDe(c, calcularStats([]))).toBeNull();
  });

  it("todas as conquistas numéricas têm progresso legível", () => {
    const s = calcularStats([obra()]);
    const comProgresso = CONQUISTAS.filter((c) => progressoDe(c, s) !== null);
    expect(comProgresso.length).toBeGreaterThan(35);
  });
});
