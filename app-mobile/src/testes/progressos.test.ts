import { rotuloDoDia, ultimosProgressos } from "@/nucleo/progressos";
import {
  aplicar,
  criarSessaoLeitura,
  criarTimer,
  maquinaVazia,
  pausarTimer,
  type Sessao,
} from "@/nucleo/sessaoLeitura";
import { resumoDaSessao } from "@/recursos/sessao/resumo";

// O fuso dos testes é America/Sao_Paulo (src/testes/fuso.ts): 23h de um dia
// local já é o dia seguinte no UTC — é o caso que mais erra.
const l = (obraId: string, delta: number, createdAt: string) => ({ obraId, delta, createdAt });

describe("os últimos progressos", () => {
  it("dez +1 na mesma noite são um progresso de +10", () => {
    const leituras = Array.from({ length: 10 }, (_, i) =>
      l("berserk", 1, `2026-10-01T22:${String(i).padStart(2, "0")}:00.000Z`)
    );
    expect(ultimosProgressos(leituras)).toEqual([
      { obraId: "berserk", dia: "2026-10-01", delta: 10, ultimo: "2026-10-01T22:09:00.000Z" },
    ]);
  });

  it("o dia é o LOCAL: 23h30 em São Paulo é o dia de antes do UTC", () => {
    // 02:30Z do dia 2 = 23:30 do dia 1 em São Paulo
    expect(ultimosProgressos([l("x", 1, "2026-10-02T02:30:00.000Z")])[0]?.dia).toBe("2026-10-01");
  });

  it("obras e dias diferentes são progressos diferentes, o mais recente primeiro", () => {
    const r = ultimosProgressos([
      l("a", 2, "2026-09-29T15:00:00.000Z"),
      l("b", 1, "2026-10-01T15:00:00.000Z"),
      l("a", 3, "2026-10-01T12:00:00.000Z"),
    ]);
    expect(r.map((p) => [p.obraId, p.dia, p.delta])).toEqual([
      ["b", "2026-10-01", 1],
      ["a", "2026-10-01", 3],
      ["a", "2026-09-29", 2],
    ]);
  });

  it("a correção entra na soma, e o que soma zero não é progresso", () => {
    const r = ultimosProgressos([
      l("a", 1, "2026-10-01T12:00:00.000Z"),
      l("a", -1, "2026-10-01T12:01:00.000Z"),
      l("b", 3, "2026-10-01T12:00:00.000Z"),
      l("b", -1, "2026-10-01T12:05:00.000Z"),
    ]);
    expect(r.map((p) => [p.obraId, p.delta])).toEqual([["b", 2]]);
  });

  it("o carimbo do servidor (+00:00) e o do aparelho (Z) contam igual", () => {
    const r = ultimosProgressos([
      l("a", 1, "2026-10-01T12:00:00+00:00"),
      l("a", 1, "2026-10-01T12:00:01.000Z"),
    ]);
    expect(r[0]?.delta).toBe(2);
  });

  it("linha estragada não derruba a lista", () => {
    expect(ultimosProgressos([l("a", NaN, "2026-10-01T12:00:00Z"), l("b", 1, "ontem")])).toEqual(
      []
    );
  });

  it("no máximo cinco", () => {
    const leituras = Array.from({ length: 9 }, (_, i) => l(`o${i}`, 1, `2026-10-01T1${i}:00:00Z`));
    expect(ultimosProgressos(leituras)).toHaveLength(5);
  });
});

describe("o rótulo do dia", () => {
  const AGORA = Date.parse("2026-10-01T15:00:00.000Z");
  it.each([
    ["2026-10-01", "hoje"],
    ["2026-09-30", "ontem"],
    ["2026-09-28", "28/09"],
  ])("%s é %s", (dia, rotulo) => {
    expect(rotuloDoDia(dia, AGORA)).toBe(rotulo);
  });
});

describe("o resumo da sessão para o card da Pilha", () => {
  const MIN = 60_000;
  const base = (extra: Partial<Sessao> = {}): Sessao => ({
    ...criarSessaoLeitura("obra-1", 0, "u1"),
    ...extra,
  });

  it("lendo com o limite correndo mostra o restante derivado", () => {
    expect(resumoDaSessao(base({ limiteLeitura: criarTimer(25, 0)! }), 10 * MIN)).toEqual({
      estado: "Lendo",
      cronometro: "Leitura",
      restante: "15:00",
      pausado: false,
      relogio: "10:00",
      lendo: true,
    });
  });

  it("no intervalo, quem aparece é a pausa", () => {
    let m = aplicar(maquinaVazia(), { tipo: "abrirFoco" }, 0, "u1").maquina;
    m = aplicar(m, { tipo: "iniciarLimiteLeitura", minutos: 25 }, 0, "u1").maquina;
    m = aplicar(m, { tipo: "iniciarCronometroPausa", minutos: 5 }, 10 * MIN, "u1").maquina;
    expect(resumoDaSessao(m.sessao!, 11 * MIN)).toMatchObject({
      estado: "Em pausa",
      cronometro: "Pausa",
      restante: "04:00",
    });
  });

  it("pausado, o número fica parado e o card diz que está pausado", () => {
    const limite = pausarTimer(criarTimer(25, 0)!, 5 * MIN);
    // a sessão gravada pausada sem o instante da pausa: o relógio para na
    // última gravação, e não anda com o dia
    expect(
      resumoDaSessao(
        base({ estado: "pausado", limiteLeitura: limite, pausadaSessaoEm: 5 * MIN }),
        300 * MIN
      )
    ).toEqual({
      estado: "Sessão pausada",
      cronometro: "Leitura",
      restante: "20:00",
      pausado: true,
      relogio: "05:00",
      lendo: false,
    });
  });

  it("o limite que venceu não aparece como correndo", () => {
    expect(resumoDaSessao(base({ limiteLeitura: criarTimer(1, 0)! }), 5 * MIN)).toEqual({
      estado: "Lendo",
      cronometro: null,
      restante: null,
      pausado: false,
      relogio: "05:00",
      lendo: true,
    });
  });

  it("sessão só aberta, sem cronômetro, ainda é uma sessão para onde voltar", () => {
    expect(resumoDaSessao(base(), 0).estado).toBe("Lendo");
    // e o relógio da sessão começa no zero, e não em 00:01
    expect(resumoDaSessao(base(), 400).relogio).toBe("00:00");
  });
});
