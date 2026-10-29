import { describe, it, expect, beforeEach } from "vitest";
import {
  CONQUISTAS,
  calcularStats,
  contarDesbloqueadas,
  leuDeMadrugada,
  progressoDe,
} from "./conquistas";
import { limparDadosDaConta } from "./cache";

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

// ---------- as cinco do `totalCaps` foram RELABELADAS, não recalculadas ----------
// `totalCaps` soma `chapter` sem olhar `tipo`, e as unidades são quatro:
// capítulo (mangá), episódio (série, dorama, anime), página (livro) e
// MINUTO (filme). Um filme de duas horas vale 120 aqui — mais que a
// maioria dos mangás inteiros de uma estante. Os rótulos diziam "N
// capítulos lidos" sobre isso.
//
// A decisão foi trocar a frase e NÃO a conta, e é a decisão que este
// bloco guarda. Passar o `test` a contar por unidade trancaria de volta
// uma conquista que alguém já abriu — que é exatamente o estrago pelo
// qual a normalização por peso foi recusada. Uma conquista aberta não
// fecha.
//
// Onde o número é MOSTRADO sem ser um limiar, o certo foi feito: o
// quadro "Lidos" do painel passou a `somaPorUnidade` (ver
// `features/stats/__tests__/lidos-por-unidade.test.jsx`).
describe("as conquistas de progresso somado", () => {
  const doTotalCaps = CONQUISTAS.filter((c) => c.progressoCampo === "totalCaps");

  it("são cinco, e existem para conferir", () => {
    expect(doTotalCaps).toHaveLength(5);
  });

  // O teste que impede o "conserto" que tira conquista de alguém: quem
  // abriu com episódio continua com ela aberta.
  it("um acervo só de anime continua destravando as de 100 e 500", () => {
    const s = calcularStats([obra({ tipo: "anime", chapter: 600 })]);
    const abertas = doTotalCaps.filter((c) => c.test(s)).map((c) => c.progressoAlvo);
    expect(abertas).toContain(100);
    expect(abertas).toContain(500);
  });

  it("e um filme continua contando o que sempre contou", () => {
    const s = calcularStats([obra({ tipo: "filme", chapter: 120 })]);
    expect(s.totalCaps).toBe(120);
  });

  // A outra metade: a frase não pode voltar a AFIRMAR capítulo, que é a
  // única coisa que estava errada nas cinco.
  it("nenhuma delas diz que conta capítulo", () => {
    const mentem = doTotalCaps.filter((c) => /^\d+ capítulos/.test(c.desc)).map((c) => c.nome);
    expect(mentem, "voltou a afirmar uma unidade que a soma não respeita").toEqual([]);
  });

  it("e todas nomeiam as unidades que a soma mistura", () => {
    for (const c of doTotalCaps)
      expect(c.desc, c.nome).toMatch(/capítulo.*episódio.*página.*minuto/);
  });
});

// ---------- a Coruja é da CONTA, e não só do aparelho ----------
// Ela era só a marca `achv:coruja` do aparelho, e o "Sair" apaga as
// marcas `achv:`. Em 24/09 o dono tinha 47 leituras entre 0h e 5h e a
// Coruja sumia a cada saída. O histórico de leituras é da conta.
describe("a Coruja sai do histórico de leituras", () => {
  beforeEach(() => localStorage.clear());
  // hora LOCAL, a mesma que o aparelho usa para desenhar
  const as = (h, min = 0) => new Date(2026, 8, 24, h, min).toISOString();
  const coruja = CONQUISTAS.find((c) => c.id === "coruja");

  it("uma leitura entre 0h e 5h basta", () => {
    expect(leuDeMadrugada([{ delta: 1, created_at: as(1, 40) }])).toBe(true);
    expect(leuDeMadrugada([{ delta: 1, created_at: as(0, 0) }])).toBe(true);
    expect(leuDeMadrugada([{ delta: 2, created_at: as(4, 59) }])).toBe(true);
  });

  it("5h em ponto já não é madrugada, e desfazer um capítulo não conta", () => {
    expect(leuDeMadrugada([{ delta: 1, created_at: as(5, 0) }])).toBe(false);
    expect(leuDeMadrugada([{ delta: 1, created_at: as(23, 59) }])).toBe(false);
    expect(leuDeMadrugada([{ delta: -1, created_at: as(2) }])).toBe(false);
  });

  it("histórico vazio, nulo ou com data ilegível não estoura", () => {
    expect(leuDeMadrugada([])).toBe(false);
    expect(leuDeMadrugada(null)).toBe(false);
    expect(leuDeMadrugada([null, { delta: 1, created_at: "lixo" }, { delta: 1 }])).toBe(false);
  });

  it("sobrevive ao Sair: a marca do aparelho some, o histórico da conta não", () => {
    localStorage.setItem("achv:coruja", "1");
    limparDadosDaConta();
    expect(localStorage.getItem("achv:coruja")).toBeNull();
    const leituras = [{ obra_id: "o1", delta: 1, created_at: as(1, 40) }];
    expect(coruja.test(calcularStats([obra()], { leituras }))).toBe(true);
    // sem o histórico, e sem a marca, ela não aparece do nada
    expect(coruja.test(calcularStats([obra()]))).toBe(false);
  });

  it("a marca do aparelho continua valendo (leitura sem rede, ainda fora do banco)", () => {
    localStorage.setItem("achv:coruja", "1");
    expect(coruja.test(calcularStats([obra()], { leituras: [] }))).toBe(true);
  });
});

// ---------- as que estão quase saindo ----------
describe("quaseLa", () => {
  it("devolve até três trancadas, da mais adiantada para a menos, sem as zeradas", async () => {
    const { quaseLa, CONQUISTAS, progressoDe } = await import("./conquistas");
    const stats = { total: 0 };
    // monta stats a partir dos campos de progresso que existem
    for (const c of CONQUISTAS) if (c.progressoCampo) stats[c.progressoCampo] = 1;
    const lista = quaseLa(stats);
    expect(lista.length).toBeLessThanOrEqual(3);
    for (const { c, prog } of lista) {
      expect(c.test(stats)).toBe(false);
      expect(prog.pct).toBeGreaterThan(0);
      expect(prog).toEqual(progressoDe(c, stats));
    }
    const pcts = lista.map((x) => x.prog.pct);
    expect([...pcts].sort((a, b) => b - a)).toEqual(pcts);
  });

  it("estatística zerada não tem nada quase lá", async () => {
    const { quaseLa } = await import("./conquistas");
    expect(quaseLa({})).toEqual([]);
  });
});
